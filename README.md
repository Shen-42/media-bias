# Media Bias & Framing Detector

This project measures how Toronto local news frames traffic crashes involving pedestrians and cyclists, and reports the results by outlet and over time. The first version asks one question: how often do Toronto outlets describe crashes in ways that hide the driver, and how much of that language comes from Toronto Police news releases rather than the newsroom? The tool measures framing. It does not start from a conclusion about any outlet or government.

Results and limitations are in [`docs/writeup.md`](docs/writeup.md). A plain-language summary with charts and the extension's install steps is in [`site/`](site/), built by `python site/build.py` and published to GitHub Pages by `.github/workflows/pages.yml`. Labels are defined in [`codebook.md`](codebook.md). Judgment calls are logged in [`DECISIONS.md`](DECISIONS.md).

## Important: how the test labels were made

The test and dev labels used to evaluate this pipeline were produced by an **LLM annotator** (a Claude Code subagent given only the codebook and the raw sentences), **not by a human**. A second, independent LLM annotator labeled 30 test sentences to estimate agreement. This limits what the evaluation can show:

- Accuracy figures measure agreement with an LLM reading of the codebook, not with expert human judgment.
- Two LLM annotators may share blind spots, so their agreement (Cohen's kappa) can overstate how clear the codebook is.
- An LLM annotator can be biased toward the same surface cues that the rules and the Qwen labeling function use.

The pipeline itself uses no LLM APIs. Its only LLM is Qwen3 4B, run locally through Ollama as one weak labeling function among several.

## What it does

1. Discovers crash articles in outlet sitemaps (CityNews Toronto, CTV News Toronto, Global News) and fetches them politely (robots.txt, ≥ 2 s per domain, CityNews 10 s). The Toronto Sun, blogTO, Toronto Today and CBC were excluded for terms, bot blocking, or an unreachable robots.txt (`docs/sources.md`).
2. Collects Toronto Police news releases from the Wayback Machine and links articles to them.
3. Labels each crash sentence with dependency rules: grammatical voice, how the driver is referred to, the grammatical subject, whether the pedestrian or cyclist is presented as an actor, and use of "accident". Each label carries its evidence.
4. Labels two fuzzier properties (pedestrian/cyclist conduct details, thematic framing) with a SetFit model trained on Snorkel labels from lexicons, zero-shot NLI and Qwen.
5. Marks each sentence as quoted, police-matched, or newsroom text, and reports rates for each separately.
6. Reports rates with bootstrap confidence intervals, never rankings or letter grades. The extension's per-article counts and their Toronto reference rates come from `analysis/score_reference.py`.

## Setup

```
python3.11 -m venv .venv && . .venv/bin/activate
pip install -e ".[dev]"
python -m spacy download en_core_web_trf && python -m spacy download en_core_web_sm
ollama pull qwen3:4b
```

Runs on CPU or Apple Silicon (MPS); CUDA is optional. Tested on an 8 GB M2.

## Run

```
python -m collect.discover citynews     # also: ctv, global
python -m collect.fetch citynews        # rate-limited; hours
python -m collect.police                # Wayback Machine; hours
./run_pipeline.sh --eval-sample         # first time: builds eval packets for annotation
./run_pipeline.sh                       # labels, tuning (dev only), scoring, analysis
streamlit run app/streamlit_app.py      # MEDIA_BIAS_MODE=local adds the full-text viewer
pytest && ruff check .
```

## Browser extension

The Crash Framing Labels extension labels the crash sentences on the page you are reading when you click its toolbar button. It shows:

- **Counts, not a score.** How many non-quoted crash sentences do not present a driver as the one who acted (no one named as acting, the vehicle named instead of the driver, or the pedestrian or cyclist as the actor), with the body and headline counted separately and "accident" on its own line. Each count sits next to the rate in Toronto initial reports. A rate and 95% interval appear only from three sentences up. The body count also goes on the toolbar badge (for example `3/4`, grey for every value). Why counts and not a 0–100 score: [`docs/scoring.md`](docs/scoring.md).
- **In-page highlights.** The phrase each rule matched is highlighted in the article, with a different underline for each pattern. Clicking one shows the rule evidence and a link to the rule. The article's text is not changed.
- **Evidence for every label**, shown in each sentence's expandable row, and a bundled rules page built from `codebook.md` with the labeler's measured accuracy.
- **Suggestions** after the Road Collision Reporting Guidelines for non-quoted sentences, marked as suggestions, not measured results.

The counts, badge, highlights and rules page are on `main` and not yet released; release v0.2.0 (and the store submission) has the earlier per-sentence popup.

The extension cannot tell police release wording from newsroom wording, so it counts them together; the study's tables report them separately. English pages only. The UI audit behind this design is in [`docs/extension-redesign.md`](docs/extension-redesign.md).

The labeler runs inside the extension: the project's rules and spaCy run in the browser through Pyodide (Python compiled to WebAssembly). Page text never leaves your computer, and the extension makes no network requests. See [`PRIVACY.md`](PRIVACY.md).

The extension parses with spaCy's small English model (`en_core_web_sm`) instead of the study's transformer model, which is too large for a browser. On the random rows of the crash test set, the small model gives the same crash-sentence precision (0.89) and recall (0.98) and the same accuracy on `voice`, `driver_reference`, `vru_as_actor` and `accident_term`; `focus` drops from 0.85 to 0.73. On the 30-row dev set, crash recall, `voice` and `accident_term` drop by 4 points and `driver_reference` and `focus` by 12. Output in the browser matched native Python with the same model on all 130 eval sentences. (`python -m eval.extension_parser`, `eval/reports/extension_parser.csv`.) The study's numbers all come from the transformer model. The French rules lost more accuracy with the small French model, so the extension leaves French out (D-105).

### Install from Chrome Web Store

[Crash Framing Labels on the Chrome Web Store](https://chromewebstore.google.com/) (link added once the listing is approved).

### Download from Releases

1. Download `media-bias-extension-vX.Y.Z.zip` from the [latest release](https://github.com/Shen-42/media-bias/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick the unzipped folder.
3. Open a news article and click the extension's toolbar button. The first label takes a few seconds while the model loads; the result is kept until you leave the page.

### For developers

The extension is React + TypeScript built with Vite and `@crxjs/vite-plugin`, in `extension/`. Pyodide and spaCy's compiled packages are not on PyPI as WebAssembly wheels, so `npm run wheels` cross-compiles them once (needs Python 3.14; downloads Emscripten, about 1 GB).

```
cd extension && npm install
npm run wheels                 # once: builds extension/pyodide/wheels/
npm run dev                    # hot reload; load extension/dist as an unpacked extension
npm test
npm run package                # builds and writes media-bias-extension-vX.Y.Z.zip
```

`E2E=1 npm run build` adds an `<all_urls>` host permission for automated browser tests only (Playwright cannot click the toolbar icon, so it cannot trigger `activeTab`). Never ship that build. The rules page is generated from `codebook.md` and `eval/reports/extension_parser.csv` by `scripts/build-rules.mjs` on every build.

Every other wheel is pinned by URL and sha256 in `extension/pyodide/packages.json`. Before each build, `scripts/prepare-pyodide.mjs` copies them, the Pyodide runtime and the labeler's Python files (`extension/pyodide/py-files.txt`) into `extension/public/`. The zip is about 32 MB.

To release, bump `version` in `extension/package.json`, then push a matching tag (`git tag v0.2.0 && git push origin v0.2.0`); `.github/workflows/release-extension.yml` builds the wheels, attaches the zip to a GitHub Release, and caches the wheels for later releases. Upload the same zip to the Chrome Web Store (listing text in [`docs/store-listing.md`](docs/store-listing.md)).

## Data and copyright

Article text and HTML stay in `data/` and are never committed. The repo publishes code, labels keyed by sentence ID, aggregate tables, and at most one short excerpt per article for examples. The public dashboard mode shows only those; the full-text viewer runs locally.

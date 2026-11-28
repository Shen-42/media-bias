# Toronto Crash Coverage Framing

An NLP pipeline and Chrome extension that measure how Toronto local news describes traffic crashes involving pedestrians and cyclists. It is for researchers, journalists and readers who want to check crash coverage sentence by sentence, with the rule behind each label.

The project measures framing. It does not start from a conclusion about any outlet or government.

**Key result.** Toronto crash coverage usually describes the impact so that it happens to the pedestrian or cyclist, with a vehicle rather than a person as the agent. In 1,684 newsroom-written crash sentences, 51% are passives with an agent ("a pedestrian was struck by a vehicle"). Where a driver or vehicle appears in the impact clause, 83% of the time it is the vehicle. The word "accident" appears in under 1% of crash sentences. Full results and limitations are in [`docs/writeup.md`](docs/writeup.md). A plain-language summary with charts is at [shen-42.github.io/media-bias](https://shen-42.github.io/media-bias/).

![The extension's popup on an example article: 2 of 2 body crash sentences do not present a driver as the one who acted, with counts for each pattern next to Toronto reference rates](docs/images/extension-popup.png)

![The same example article with the matched phrases highlighted ("was struck", "SUV", "vehicle") and a card explaining the rule for "vehicle"](docs/images/extension-highlights.png)

*Screenshots of the extension on an example article written for this README, not a real news report.*

## Features

- Collects crash articles from CityNews Toronto, CTV News Toronto and Global News (January 2023 to October 2026), and Toronto Police news releases from the [Wayback Machine](https://web.archive.org/).
- Labels each crash sentence with [spaCy](https://spacy.io/) dependency rules: grammatical voice, how the driver is referred to, the grammatical subject, whether the pedestrian or cyclist is presented as the actor, and use of "accident". Each label carries its evidence.
- Labels two fuzzier properties (pedestrian or cyclist conduct details, thematic framing) with a [SetFit](https://github.com/huggingface/setfit) model trained on [Snorkel](https://github.com/snorkel-team/snorkel) labels. No hand-labeled training data.
- Marks each sentence as quoted, police-matched or newsroom text, and reports rates for each separately.
- Reports rates with bootstrap confidence intervals, never rankings or letter grades.
- A Chrome extension that runs the same rules in the browser on the article you are reading, with counts, in-page highlights and the rule behind each label.

### Background

Studies in the US, UK and elsewhere found that crash reports often hide the driver: "a cyclist was hit by a car" instead of "a driver hit a cyclist" ([Ralph et al. 2019](https://doi.org/10.1177/0361198119825637); others in [`docs/related-work.md`](docs/related-work.md)). This project asks how often Toronto outlets do this, and how much of that wording comes from Toronto Police news releases rather than the newsroom. Labels are defined in [`codebook.md`](codebook.md), organized by the five dimensions those studies share, so the rates can be compared with theirs.

### How the test labels were made

The test and dev labels used to evaluate this pipeline were produced by an **LLM annotator** (a Claude Code subagent given only the codebook and the raw sentences), **not by a human**. A second, independent LLM annotator labeled 30 test sentences to estimate agreement. This limits what the evaluation can show:

- Accuracy figures measure agreement with an LLM reading of the codebook, not with expert human judgment.
- Two LLM annotators may share blind spots, so their agreement (Cohen's kappa) can overstate how clear the codebook is.
- An LLM annotator can be biased toward the same surface cues that the rules and the Qwen labeling function use.

The pipeline itself uses no LLM APIs. Its only LLM is [Qwen3 4B](https://ollama.com/library/qwen3), run locally through [Ollama](https://ollama.com/) as one weak labeling function among several.

## Installation

There are two parts. Most readers only need the extension.

### Extension: download from Releases

Release v0.2.0 has the earlier per-sentence popup. The counts, badge and highlights shown above are not yet in a release; build them from source (see [Contributing](#contributing)).

1. Download `media-bias-extension-vX.Y.Z.zip` from the [latest release](https://github.com/Shen-42/media-bias/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the unzipped folder.

### Pipeline: install from source

#### Requirements

- Python 3.11 (the package requires `>=3.11,<3.12`)
- [Ollama](https://ollama.com/download), for the Qwen labeling function
- About 8 GB of RAM. Runs on CPU or Apple Silicon (MPS); CUDA is optional. Tested on an 8 GB M2.

#### Steps

1. Clone the repo:
   ```bash
   git clone https://github.com/Shen-42/media-bias.git
   cd media-bias
   ```
2. Create a virtual environment and install the package:
   ```bash
   python3.11 -m venv .venv
   . .venv/bin/activate
   pip install -e ".[dev]"
   ```
3. Download the spaCy models (the transformer model for the study, the small models for tests):
   ```bash
   python -m spacy download en_core_web_trf
   python -m spacy download en_core_web_sm
   python -m spacy download fr_core_news_sm
   ```
4. Pull the local Qwen model:
   ```bash
   ollama pull qwen3:4b
   ```

## Usage

### Extension

Open a news article and click the extension's toolbar button. The first label takes a few seconds while the language model loads. The result is kept until you leave the page.

The popup shows:

- **Counts, not a score.** How many non-quoted crash sentences do not present a driver as the one who acted: no one named as acting, the vehicle named instead of the driver, or the pedestrian or cyclist as the actor. Body and headline are counted separately, and "accident" is on its own line. Each count sits next to the rate in Toronto initial reports. A rate with a 95% interval appears only from three sentences up. The body count also goes on the toolbar badge (for example `3/4`, grey for every value). Why counts and not a 0–100 score: [`docs/scoring.md`](docs/scoring.md).
- **In-page highlights.** The phrase each rule matched is highlighted in the article, with a different underline for each pattern. Clicking one shows the rule evidence and a link to the rule. The article's text is not changed.
- **Evidence for every label**, in each sentence's expandable row, and a bundled rules page built from `codebook.md` with the labeler's measured accuracy.
- **Suggestions** after the Road Collision Reporting Guidelines for non-quoted sentences, marked as suggestions, not measured results.

Limits:

- It cannot tell police release wording from newsroom wording, so it counts them together. The study's tables report them separately.
- English pages only.
- It uses spaCy's small English model (`en_core_web_sm`) instead of the study's transformer model, which is too large for a browser. On the random test rows, crash-sentence precision (0.89) and recall (0.98) are the same, and so is accuracy on `voice`, `driver_reference`, `vru_as_actor` and `accident_term`. `focus` drops from 0.85 to 0.73. Details are in [`eval/reports/extension_parser.csv`](eval/reports/extension_parser.csv).

Privacy: the labeler runs inside the extension through [Pyodide](https://pyodide.org/) (Python compiled to WebAssembly). Page text never leaves your computer, and the extension makes no network requests. See [`PRIVACY.md`](PRIVACY.md). The UI audit behind this design is in [`docs/extension-redesign.md`](docs/extension-redesign.md).

### Label one sentence

The smallest example runs the rules on one sentence:

```python
import spacy
from nlp import rules

nlp = spacy.load("en_core_web_sm")
sent = next(nlp("A cyclist was struck by a driver on Bloor Street.").sents)
print(rules.is_crash_sentence(sent))
for name, (value, evidence) in rules.label_crash_sentence(sent).items():
    print(f"{name}: {value}  ({evidence})")
```

Output:

```
(True, "cue 'struck'; road user 'cyclist'")
voice: passive_with_agent  (passive 'struck' + by-agent 'driver')
driver_reference: person  (driver noun 'driver' in impact clause)
focus: vru  (subject 'cyclist' is a VRU)
vru_as_actor: False  (VRU not presented as actor (voice passive_with_agent))
accident_term: False  (no 'accident')
```

### Run the full pipeline

Collection respects robots.txt and waits at least 2 seconds between requests to the same domain (10 seconds for CityNews), so the first two steps take hours.

1. Find and fetch articles (repeat for `ctv` and `global`):
   ```bash
   python -m collect.discover citynews
   python -m collect.fetch citynews
   ```
2. Collect Toronto Police releases from the Wayback Machine:
   ```bash
   python -m collect.police
   ```
3. The first time only, build the eval packets for annotation. Annotate `data/eval/packet_*.jsonl`, then go on:
   ```bash
   ./run_pipeline.sh --eval-sample
   ```
4. Label, tune (dev set only), score and write the analysis tables:
   ```bash
   ./run_pipeline.sh
   ```
   The last steps print lines like:
   ```
   analysis: 979 articles, 3123 crash sentences -> .../analysis/tables
   score reference: 3123 crash sentences -> .../analysis/tables
   ```
   After a rule change, `REDO=1 ./run_pipeline.sh` rebuilds every sentence and label.
5. Open the dashboard. `MEDIA_BIAS_MODE=local` adds the full-text article viewer, which runs on your machine only:
   ```bash
   streamlit run app/streamlit_app.py
   ```
6. Rebuild the summary site from the tables:
   ```bash
   python site/build.py
   ```

Tables land in `analysis/tables/`. Bike lane and transit labels (v1.5) run after this with `./run_v15.sh`.

### Data and copyright

Article text and HTML stay in `data/` and are never committed. The repo publishes code, labels keyed by sentence ID, aggregate tables, and at most one short excerpt per article for examples. The public dashboard mode shows only those.

## Support

Open an issue at [github.com/Shen-42/media-bias/issues](https://github.com/Shen-42/media-bias/issues).

## Roadmap

Open items and known gaps are tracked in [`PROGRESS.md`](PROGRESS.md). Current ones:

- Release the redesigned extension and redo the Chrome Web Store screenshot.
- Decide whether `driver_not_agent` should leave out sentences that name a person as the driver but use no-agent grammar (89 of 1,796 body sentences).
- Four planned outlets (Toronto Sun, blogTO, Toronto Today, CBC) could not be collected within their terms or robots.txt ([`docs/sources.md`](docs/sources.md)). CTV covers 2025 onward only.

## Contributing

Issues and pull requests are welcome. Open an issue before large changes. Before changing a label, read [`codebook.md`](codebook.md): it is the source of truth, and a label change starts there. Judgment calls are logged in [`DECISIONS.md`](DECISIONS.md).

### Python

Set up as in [Pipeline: install from source](#pipeline-install-from-source), then run lint, format and tests:

```bash
ruff check .
ruff format .
pytest
```

CI runs `pytest -m "not models"`, which skips tests that need the large models.

### Extension

The extension is React and TypeScript, built with [Vite](https://vite.dev/) and [`@crxjs/vite-plugin`](https://github.com/crxjs/chrome-extension-tools), in `extension/`. It needs Node.js 22. Pyodide builds of spaCy's compiled packages are not on PyPI, so `npm run wheels` cross-compiles them once. That step needs Python 3.14 and downloads Emscripten (about 1 GB).

```bash
cd extension
npm install
npm run wheels      # once: builds extension/pyodide/wheels/
npm run dev         # hot reload; load extension/dist as an unpacked extension
npm test
npm run package     # builds and writes media-bias-extension-vX.Y.Z.zip
```

How the build works:

- Every other wheel is pinned by URL and sha256 in `extension/pyodide/packages.json`. Before each build, `scripts/prepare-pyodide.mjs` copies them, the Pyodide runtime and the labeler's Python files (`extension/pyodide/py-files.txt`) into `extension/public/`. The zip is about 32 MB.
- The rules page is generated from `codebook.md` and `eval/reports/extension_parser.csv` by `scripts/build-rules.mjs` on every build.
- `E2E=1 npm run build` adds an `<all_urls>` host permission for automated browser tests only, because Playwright cannot click the toolbar icon to trigger `activeTab`. Never ship that build.

To release, bump `version` in `extension/package.json`, then push a matching tag:

```bash
git tag v0.2.0
git push origin v0.2.0
```

`.github/workflows/release-extension.yml` builds the wheels, attaches the zip to a GitHub Release, and caches the wheels for later releases. Upload the same zip to the Chrome Web Store; the listing text is in [`docs/store-listing.md`](docs/store-listing.md).

## Acknowledgments

- Prior studies whose coding schemes this project follows: Ralph, Iacobucci, Thigpen & Goddard (2019); Fevyer & Aldred (2022); Reymond & Rérat; and others listed in [`docs/related-work.md`](docs/related-work.md).
- Suggested rewrites follow the [Road Collision Reporting Guidelines](https://www.rc-rg.com/) (Laker & Active Travel Academy, 2021).
- Models: spaCy `en_core_web_trf` and `en_core_web_sm`; [fastcoref](https://github.com/shon-otmazgin/fastcoref); [`MoritzLaurer/deberta-v3-base-zeroshot-v2.0`](https://huggingface.co/MoritzLaurer/deberta-v3-base-zeroshot-v2.0); [`sentence-transformers/all-MiniLM-L6-v2`](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) and [`all-mpnet-base-v2`](https://huggingface.co/sentence-transformers/all-mpnet-base-v2); [`mediabiasgroup/da-roberta-babe-ft`](https://huggingface.co/mediabiasgroup/da-roberta-babe-ft); Qwen3 4B.
- Libraries: [trafilatura](https://trafilatura.readthedocs.io/), Snorkel, SetFit, Hugging Face [transformers](https://github.com/huggingface/transformers), [Streamlit](https://streamlit.io/), Pyodide, React and Vite.

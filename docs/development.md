# Development

This guide covers setup, the full pipeline, the tests, and building and releasing the extension.

## Requirements

- Python 3.11 (the package requires `>=3.11,<3.12`)
- [Ollama](https://ollama.com/download), for the Qwen labeling function
- Node.js 22, for the extension
- About 8 GB of RAM. Runs on CPU or Apple Silicon (MPS); CUDA is optional. Tested on an 8 GB M2.

## Install

```bash
git clone https://github.com/Shen-42/media-bias.git
cd media-bias
python3.11 -m venv .venv && . .venv/bin/activate
pip install -e ".[dev]"
python -m spacy download en_core_web_trf   # the study's parser
python -m spacy download en_core_web_sm    # tests and the extension
python -m spacy download fr_core_news_sm   # French tests
ollama pull qwen3:4b
```

## Run the full pipeline

Collection respects robots.txt and waits at least 2 seconds between requests to the same domain (10 seconds for CityNews), so the first two steps take hours.

```bash
python -m collect.discover citynews      # also: ctv, global
python -m collect.fetch citynews
python -m collect.police                 # Toronto Police releases from the Wayback Machine
./run_pipeline.sh --eval-sample          # first time only: builds eval packets to annotate
./run_pipeline.sh                        # labels, tuning (dev set only), scoring, analysis
```

The last steps print lines like:

```
analysis: 997 articles, 3197 crash sentences -> .../analysis/tables
score reference: 3197 crash sentences -> .../analysis/tables
```

- Tables land in `analysis/tables/`.
- After a rule change, `REDO=1 ./run_pipeline.sh` rebuilds every sentence and label.
- Bike lane and transit labels (v1.5) run after this with `./run_v15.sh`.
- `streamlit run app/streamlit_app.py` opens the dashboard. `MEDIA_BIAS_MODE=local` adds the full-text article viewer, which runs on your machine only.
- `python site/build.py` rebuilds the summary site from the tables.

## History corpus (2019 to 2022)

The "accident" trend (issue #8, `docs/designs/accident-decline.md`) uses older CityNews and Global articles kept in `data/history.sqlite`. The main corpus is not touched.

```bash
LIMIT=3 ./run_history.sh collect     # smoke run: discovery, then three URLs per outlet
nohup ./run_history.sh collect > data/logs/history_collect.log 2>&1 &
./run_history.sh status              # pages read, URLs by status, hours left, what is missing
./run_history.sh label               # after collect: sentences, rule labels, filters, wire groups
```

- `collect` takes about a day at the outlets' crawl delays. It resumes where it stopped: run the same command again. A second copy refuses to start while the first runs.
- It stops if a site refuses five requests in a row (D-143). Nothing is retried another way. Run it again later.
- `status` ends with `complete` or with the list of what is missing. No trend table is written until it says `complete`.

The slug filter never matched "accident" alone, so those URLs are not in the trend (D-142). A sensitivity check fetches them into a third database, `data/history_slugs.sqlite` (D-156):

```bash
nohup ./run_history.sh slugs > data/logs/history_slugs.log 2>&1 &   # after label
python -m analysis.accident_slugs    # accident_slug_sensitivity.csv, accident_slug_counts.csv
```

- `slugs` copies the accident-only slug URLs, fetches and labels them, then counts the same kind of slug for 2023 to 2026 from the sitemaps without fetching it. It shares the lock of `collect`, so it refuses to start while a crawl runs.
- `python -m collect.history slugs-status` ends with `complete` or with what is missing. The tables are written only when it and `./run_history.sh status` both say `complete`.

## Label one sentence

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

## Tests

```bash
ruff check . && ruff format .
pytest
```

CI runs `pytest -m "not models"`, which skips tests that need the large models.

Before changing a label, read `codebook.md`: it is the source of truth, and a label change starts there. Judgment calls go in [`decisions.md`](decisions.md), one line each with a D-number that code comments cite.

## Extension

React and TypeScript, built with [Vite](https://vite.dev/) and [`@crxjs/vite-plugin`](https://github.com/crxjs/chrome-extension-tools), in `extension/`. Pyodide builds of spaCy's compiled packages are not on PyPI, so `npm run wheels` cross-compiles them once. That step needs Python 3.14 and downloads Emscripten (about 1 GB).

```bash
cd extension
npm install
npm run wheels      # once: builds extension/pyodide/wheels/
npm run dev         # hot reload; load extension/dist as an unpacked extension
npm test            # unit tests, with the rows part of the release check
npm run e2e         # test build in dist-e2e/, then the Playwright tests; screenshots in e2e/screenshots/
npm run release-check   # also requires measured accuracy figures (below)
npm run package     # builds and writes media-bias-extension-vX.Y.Z.zip
```

- Every other wheel is pinned by URL and sha256 in `extension/pyodide/packages.json`. Before each build, `scripts/prepare-pyodide.mjs` copies them, the Pyodide runtime and the labeler's Python files (`extension/pyodide/py-files.txt`) into `extension/public/`. The zip is about 32 MB.
- All reader-facing text is in `extension/src/copy.ts`; the bundled About page is `extension/src/help/`. The Toronto figures on that page are read from `analysis/tables/score_reference.csv` at build time (`help/main.ts`). None is typed into the extension, and `copy.test.ts` fails if a percentage is.
- `npm run e2e` builds with `E2E=1` into `dist-e2e/`, never `dist/`. That build adds an `<all_urls>` host permission for automated browser tests only, because Playwright cannot click the toolbar icon to trigger `activeTab`. `scripts/check-manifest.mjs` refuses to package it.
- `.github/workflows/extension-build.yml` builds the extension and runs the browser tests when a build input changes.

### Accuracy figures on the About page

`eval/extension_rows.py` measures how often each tag the popup gives is false. The judgments come from an LLM annotator, not a human.

```bash
python -m eval.extension_rows sample   # scores the study's crash articles (about 7 minutes; cached in data/), draws 60 per group
# an LLM annotator labels data/eval/extension_rows/packet.jsonl into annot.jsonl
python -m eval.extension_rows merge    # writes eval/reports/extension_rows.csv (IDs and labels only)
python -m eval.extension_rows report   # per-group and weighted figures, and the stop rule
python -m eval.extension_rows sample-headlines   # 60 counted headlines at random, none checked before
# an LLM annotator labels data/eval/extension_rows/headlines/packet.jsonl into annot.jsonl
python -m eval.extension_rows merge-headlines    # writes eval/reports/extension_headlines.csv
UPDATE_FIXTURE=1 pytest tests/test_extension_accuracy.py   # writes extension/src/accuracy.json
```

The groups' figures cover article text only. Headlines have their own figure, from their own sample, and the About page shows the two apart.

`npm run release-check` fails if `accuracy.json` is the placeholder `{"pending": true}`.

### Parser accuracy

The extension uses spaCy's small English model instead of the study's transformer model, which is too large for a browser. On the random test rows, crash-sentence precision (0.89) and recall (0.98) are the same, and so is accuracy on `voice`, `driver_reference`, `vru_as_actor` and `accident_term`. `focus` drops from 0.85 to 0.73. Run `python -m eval.extension_parser` to regenerate `eval/reports/extension_parser.csv`.

### Minimum Chrome version

The manifest sets `minimum_chrome_version` to 113, the oldest Chrome the bundled labeler was seen to work on. To run the browser tests on that version:

1. Download Chrome for Testing 113.0.5672.63 from `https://storage.googleapis.com/chrome-for-testing-public/113.0.5672.63/mac-arm64/chrome-mac-arm64.zip` (replace `mac-arm64` twice for another platform) and unzip it outside the repository.
2. Build and run the tests with that binary. They run with a visible window when `CFL_CHROME` is set.

```bash
cd extension
CFL_CHROME="/path/to/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" npm run e2e
```

On 16 December 2026 the suite passed 49 of 49 tests on Chrome 113.0.5672.63 and on current Chromium, one run each, with nothing retried. Earlier runs that day failed inside the test helpers, not the extension: on Chrome 113 the background worker handle that Playwright holds loses `chrome.tabs` and `chrome.storage` part-way through a file. The helpers now ask from a tab of the extension instead (`e2e/ext.ts`).

Not checked on 113: a hand run of the release build (`dist/`) from the toolbar. The tests load the test build (`dist-e2e/`) and open the popup as a tab.

### Release

Bump `version` in `extension/package.json`, then push a matching tag:

```bash
git tag v0.4.1
git push origin v0.4.1
```

`.github/workflows/release-extension.yml` builds the wheels, attaches the zip to a GitHub Release, and caches the wheels for later releases. Upload the same zip to the Chrome Web Store; the listing text is in [`store-listing.md`](store-listing.md).

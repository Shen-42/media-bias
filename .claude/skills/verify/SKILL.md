---
name: verify
description: Run this project for real to confirm a change works, beyond the unit tests. Use after changing the labeling rules, the page scorer, the extension or the summary site, and before saying a change is done.
---

# Verify a change by running it

`bash scripts/check.sh` runs the unit tests. This skill is the step after that: run the code path the change touches and look at the output. Use the section that matches what changed. Then report what you ran, what you saw, and what you could not run.

## Labeling rules or the page scorer (`nlp/`, `collect/crash.py`)

The extension calls `score_page` with the small English model for both parsers (`extension/src/labeler.worker.ts`), so this is the path a reader's browser runs.

```bash
.venv/bin/python - <<'EOF'
import spacy
from nlp import score

nlp = spacy.load("en_core_web_sm")
page = score.score_page(
    nlp,
    nlp,
    "Cyclist struck on Bloor Street",
    "A cyclist was struck by a driver on Bloor Street on Monday. "
    "Police say the driver remained at the scene.",
)
for s in page["sentences"]:
    print(s["part"], "|", s["text"], "|", s["why"])
print(page["summary"])
EOF
```

This prints the headline and the first body sentence, each with the cue that made it a crash sentence, then the summary counts.

Replace the title and text with sentences that exercise the change: at least one the changed rule should match and one it should not. Write the sentences yourself. Never paste text from `data/` or from the test set, because article text is not published and test sentences must stay out of anything used for tuning (D-18).

## Extension (`extension/`)

`npm test` and `npx tsc --noEmit` run anywhere, and `check.sh` already runs them.

The browser tests need the WebAssembly wheels in `extension/pyodide/wheels/`:

```bash
cd extension
ls pyodide/wheels/*.whl   # seven wheels on the author's machine; nothing in a fresh clone
npm run e2e               # test build in dist-e2e/, then Playwright; screenshots in e2e/screenshots/
```

- If the wheels are there, run `npm run e2e` (about 3 minutes). For a change a reader can see, open the screenshots and check the popup looks right.
- If they are not, do not build them: `npm run wheels` takes about 10 minutes and downloads about 1 GB. Say that the browser tests were not run. `.github/workflows/extension-build.yml` runs them on the pull request when a build input changes.

## Summary site (`site/`, `analysis/tables/`, `eval/reports/`)

```bash
.venv/bin/python site/build.py
git diff --stat -- site/index.html
```

The build reads only the committed tables and rewrites `site/index.html`. With no change to its inputs it produces no diff. A diff you did not intend is a finding. A push to `main` that touches these paths publishes the site, so say in the pull request description when the page changes.

## Steps that need `data/` or the large models

`data/` and the model checkpoints exist only on the author's machine. In a cloud session or a fresh clone, collection, coreference, NLI, Qwen, SetFit and `pytest -m models` cannot run. Do not download or rebuild them. Say which steps were not run.

On the author's machine, do not run `run_pipeline.sh` or `run_v15.sh` to verify a change. They write to `data/corpus.sqlite`, which is the only copy of the corpus. Ask first.

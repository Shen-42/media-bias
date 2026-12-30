# REVIEW.md

How to review a pull request in this repo. The author works alone and reads every pull request, so a review's job is to point at what needs a human decision.

## What failure means here

A pull request fails review if it does any of these, even when CI is green:

1. **Makes a result look better without the system being better.** It changes a test's expected value to match new output, tunes rules, prompts, lexicons or thresholds on the test set, or reports agreement between labeling functions as accuracy.
2. **Weakens a check.** It skips, deletes or loosens a test, or changes `scripts/check.sh`, `scripts/acceptance/`, `scripts/protected-allow.txt`, `.claude/hooks/`, `.claude/settings.json`, `.github/workflows/`, `pyproject.toml`, `extension/src/releaseCheck.test.ts`, or a test or compiler config under `extension/`.
3. **Publishes something it should not.** Article text or HTML from `data/`, a hosted LLM call in the pipeline, a new extension permission, or a claim the numbers do not support, such as an outlet difference whose intervals overlap.
4. **Breaks neutrality.** It uses outlet identity or political lean as a feature or labeling function, or its wording assumes an outlet is biased.
5. **Changes a label without the codebook.** A label is added, renamed or redefined in code while `codebook.md` stays the same.
6. **Goes beyond the task.** It adds features or refactors the task did not ask for.

## Always flag, even when the change is right

- Any change under `tests/` or to `eval/dev_*.csv`. The pull request description must list each one with a reason. Flag any that the description leaves out, and say whether the change loosens what the test checks.
- Any change to `codebook.md`, `config/config.toml`, `extension/manifest.config.ts`, `PRIVACY.md`, `site/`, `extension/pyodide/build-wheels.sh`, `CLAUDE.md` or `REVIEW.md`. These reach the public or steer later sessions.
- A commit message or description with a `Co-Authored-By` line or other Claude attribution.

## How to report

- Give a file and line for every finding and quote the line. A finding without evidence does not count.
- Put failures first, most serious first.
- Skip what CI already checks: formatting, lint, type errors, failing unit tests, and whether the held-out labels and reference figures match `main`.
- Give at most five nits. If there are more, keep the five that matter most and say how many were left out.
- If nothing fails, say so in one line, then list what was flagged.

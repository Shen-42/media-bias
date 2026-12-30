# CLAUDE.md

Instructions for Claude when working in this repo. `docs/development.md` covers setup, the pipeline and the extension. `docs/decisions.md` lists the project's judgment calls, one line each with a D-number.

## Project

Media Bias & Framing Detector. An NLP pipeline that measures how Toronto local news frames traffic crashes (v1), and later bike lane and transit coverage (v1.5).

The project measures framing. It does not assume any outlet or government is biased. Code, labels, and write-ups must stay neutral so the results hold up for readers who disagree with the author.

## Checks

```
bash scripts/check.sh
```

Run it before every commit. CI runs the same script. It runs ruff, `pytest -m "not models"` (which skips the tests that need large models or Ollama), `tsc` and vitest.

It also fails if the held-out labels (`eval/test_*.csv`, `eval/*_annotator2.csv`), `eval/excluded_ids.txt`, the reference figures (`analysis/tables/score_reference.csv`, `eval/reports/extension_rows.csv`, `extension/src/accuracy.json`) or the `scripts` section of `extension/package.json` differ from `main`, because a change there can turn a failing result into a passing one. If a task needs one of them changed, stop and say so. The author adds the path to `scripts/protected-allow.txt` on `main` first.

A task can have an acceptance test in `scripts/acceptance/`. `check.sh` runs the copy on `main` on any branch whose name contains the file's name, so use the branch name the task gives.

## Constraints

- Keep one model in memory at a time and cache every output to disk, because the pipeline has to run in 8 GB of RAM.
- The trained end model is SetFit, run locally. No DeBERTa fine-tuning and no Colab, because training has to fit in 8 GB and need no account (D-60).
- Police releases come from Wayback Machine copies of Toronto Police news releases only. Do not reach any other blocked site through an archive, because that gets around its bot protection (D-20, D-46).
- URL discovery uses outlet sitemaps and RSS, because the GDELT DOC API only searches recent months (D-23); use GDELT only where it covers the window. No Media Cloud, because it needs an account.

## Codebook

`codebook.md` is the source of truth for labels. Do not add, rename, or redefine a label in code without updating the codebook first and noting the change.

The codebook is organized by the five dimensions shared across the crash-reporting literature: focus, agency, grammatical voice, language, and narrative framing. Keep that structure so results stay comparable with Ralph et al. 2019, Fevyer & Aldred 2022, and Reymond & Rérat.

- `voice`, `driver_reference`, `focus` and `vru_as_actor` are computed on the main impact clause only.
- Never merge `intransitive` or `nominal` into `agentless_passive`.
- Primary analysis uses initial reports; follow-ups are reported separately; roundups are excluded in v1.
- Always report `driver_ever_mentioned` split by `driver_exceptional`. Drivers who fled, were impaired, or were charged get mentioned more often (the "rogue driver" pattern in Fevyer & Aldred 2022), and pooling them hides the ordinary case. The primary count uses newsroom + police-matched text; report the count with quotes included separately.
- `docs/related-work.md` records each prior study's labels and reported rates. When adding or changing a label, note how it maps to those studies.

## Rules for NLP code

- Prefer dependency rules for grammatical labels. Every rule needs a unit test with at least one positive and one negative example sentence.
- Strip or tag quoted text before scoring reporter framing.
- Every crash sentence carries a deterministic `text_source`, with precedence `quoted` > `police_matched` > `newsroom`: `quoted` if the impact clause is inside quotation marks (indirect speech such as "Police say a car struck a cyclist" is not `quoted`; it is recorded separately as `attributed`, codebook 3.1); else `police_matched` if similarity to the linked Toronto Police release is above the dev-tuned threshold; else `newsroom`. Report framing rates for each separately. Never pool them in headline numbers.
- Police release matching uses `sentence-transformers/all-mpnet-base-v2` similarity plus character n-gram overlap. Thresholds live in config and are tuned on the dev set only.
- Score headlines and body separately.
- Run dedupe before any aggregation. Wire copy body sentences count once at corpus level. Per-outlet rates include the wire stories each outlet ran, reported with and without wire. Headlines are scored per outlet and not deduped.
- No LLM API calls (OpenAI, Anthropic, etc.) anywhere in the pipeline. Use only public, openly licensed models that run locally. Ask before adding any paid or hosted service.
- The one LLM allowed is Qwen running locally through Ollama (`http://localhost:11434`), used only as a Snorkel labeling function. Rules for every Qwen call:
  - non-thinking mode, temperature 0, fixed seed
  - JSON output constrained by a schema listing only codebook labels; invalid output counts as an abstain
  - prompts live in `nlp/labeling/prompts/` and are versioned; build examples from `codebook.md`, never from the test set
  - cache responses keyed by (model digest, prompt hash, sentence ID)
  - Qwen is never the sole source of a label
- Grammatical labels (`voice`, `driver_reference`, `focus`, `vru_as_actor`, `accident_term`): the rules are the reported system. They also act as labeling functions, but no model is trained for them.
- Snorkel and the trained end model (SetFit) are used only for `vru_conduct_detail` and `thematic_frame` (v1), and for the v1.5 stance and policy-frame labels (author's decision, 2026-11-20, D-60). No hand-labeled training data anywhere.
- Every labeling function lives in `nlp/labeling/`, returns a label or abstains, and has unit tests.
- Never use outlet identity, outlet political lean, or publication as a labeling function or feature. It would assume the answer to the research question.
- Pin Hugging Face model names and revision hashes in config. Cache predictions to disk so runs are reproducible.
- Code must run on CPU and Apple Silicon (MPS), with CUDA optional. Detect the device; don't hardcode `cuda`.

## Evaluation rules

- `eval/test_crash.csv` is the held-out test set (about 100 sentences), labeled by an annotator subagent (see Eval annotation by subagents). Committed eval CSVs hold sentence IDs and labels only; sentence text stays in `data/`. Never tune rules, prompts, lexicons, or thresholds on it, and never put its sentences in prompts. Use `eval/dev_crash.csv` (about 30 sentences, including `text_source` labels) for tuning.
- IDs used as codebook or prompt examples go in `eval/excluded_ids.txt`. The test/dev sampler must skip them, and a unit test enforces it.
- The test set has a `sample` column: `random` or `disagreement`. Headline metrics use `random` rows only. `disagreement` rows are for error analysis and are reported separately.
- Never edit test labels to make a metric go up. If a test label looks wrong, flag it and ask.
- Agreement between labeling functions is not accuracy. Don't report it as such.
- Evaluate each labeling function, the Snorkel label model, and the trained end model on the same test rows.
- The template suite (`eval/templates/`) runs in CI as unit tests for grammatical rules. Passing it does not count as an accuracy result.
- Component checks on public data: UD English treebanks for passive detection, PolNeAR for quote stripping. Report them separately from end-to-end metrics.
- Report per-label precision, recall, F1, and macro-F1. Outlet comparisons need bootstrap confidence intervals.
- Don't claim one outlet differs from another when the intervals overlap.
- Compare overall rates against the prior studies in `docs/related-work.md`. A large gap is a reason to recheck the rules before reporting it as a finding.

## Presentation rules

- Show per-sentence labels with the evidence (the matched rule or the highlighted span). Don't collapse an article into a letter grade or single score. Vision Zero Reporting uses grades and has been criticized for unexplained ones.
- Report rates with confidence intervals, not rankings.
- The full-text article viewer runs locally only. The deployed Streamlit app shows aggregate rates and at most one flagged sentence per article as an excerpt.
- Label anything from the Road Collision Reporting Guidelines or the Rutgers police press release guide as a suggestion, separate from measured results.

## Data and copyright

- Article text and HTML stay in `data/` and are never committed or published.
- The repo may publish code, labels with sentence IDs, short excerpts needed to show an example, and aggregate statistics.
- Respect robots.txt and outlet terms. Rate-limit fetches (at least 2 seconds between requests to the same domain).

## Git

- Do not add `Co-Authored-By` lines or any Claude attribution to commit messages or PR descriptions.
- Small commits with plain imperative messages ("Add passive voice rule for agent phrases").
- Never commit `data/`, `.env`, API keys, or model checkpoints.

## Writing style (docs, README, write-up)

- Short, plain sentences. Concrete over inflated.
- State the key result first. Don't build suspense.
- Active voice and past tense for what was done; present tense for what the document says.
- No puffery or vague words like "clearly" or "significant" (unless it is a statistical claim with a test).
- Avoid these words: delve, crucial, pivotal, underscore, tapestry, testament, robust, meticulous, foster, showcase, align with, landscape.
- Avoid overusing em dashes, rule-of-three lists, and "not just X but Y" constructions.
- Name concepts instead of numbering them ("rule-based labeler", not "Approach 1").
- Related work compares and contrasts with this project. It does not just summarize.
- No vague attributions ("critics say"). Name the source.

## Autonomous mode

The author does not review intermediate work.

- Decide instead of asking. Log every judgment call in `docs/decisions.md` as one line with the next D-number: decision, because reason. Stop and ask only if continuing would break a rule in this file (copyright, no LLM APIs in the pipeline, getting around a site's bot protection).
- Do only what the task asks. Don't add nice-to-have features or refactors; note them in the PR description instead.
- Commit after each completed task, with tests passing.
- No services that need an account or a human action.
- For labeling edge cases, check the Ralph et al. 2019 coding instrument and the Road Collision Reporting Guidelines first, then decide and log it.

## Eval annotation by subagents

- Test and dev labels come from Claude Code subagents acting as independent annotators. This is allowed for eval labels only. The pipeline itself still uses no LLM APIs.
- An annotator subagent gets only `codebook.md` and the raw sentences. Never give it rule outputs, Snorkel labels, Qwen labels, or code.
- A second independent annotator labels 30 test sentences; report Cohen's kappa.
- CSVs record `annotator = claude-subagent`. The README and write-up must say plainly that test labels came from an LLM annotator, not a human, and what that limits.

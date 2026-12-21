# Method

This document describes how the articles were collected, labeled and evaluated.

## Corpus

- **Outlets:** CityNews Toronto, CTV News Toronto, Global News. The Toronto Sun, blogTO, Toronto Today and CBC were excluded (terms of use, blocked scripted access, or an unreachable robots.txt). CTV's sitemaps start in 2025, so CTV covers a shorter window.
- **Window:** 2023-01-01 to 2026-10-31.
- **Discovery:** outlet sitemaps filtered by URL slug. Slugs naming a pedestrian, cyclist or strike construction were fetched first; slugs with only "crash" or "collision" second.
- **In scope:** a motor vehicle struck at least one pedestrian or cyclist in Toronto, fatal or non-fatal (codebook §0).
- **Wire copy:** near-duplicate bodies (MinHash, Jaccard ≥ 0.7) form wire groups. Body sentences count once at corpus level. Per-outlet rates are shown with and without wire stories.
- **Article type:** primary analysis uses each outlet's first report of a crash. Follow-ups are reported separately. Roundups are excluded.

## Police releases

Toronto Police news releases come from Wayback Machine copies only; the TPS site blocks scripted access. Releases are public government records, not commercial content, and the project publishes no release text beyond short excerpts. Wayback copies of blogTO and Toronto Today were not used: they are commercial outlets whose live sites block scripted access, and using archive copies would get around that choice (D-46). About 42% of release IDs in the window are archived, so the police comparison is a secondary analysis on the subset of articles linked to an archived release. A bias check compares linked and unlinked articles.

An article is linked to a release when the dates are close and they share street names. Each article sentence is compared with the release sentences by embedding similarity (all-mpnet-base-v2) and character 5-gram overlap. Thresholds were tuned on the dev set only.

## Labels

- **Grammatical labels** (voice, driver reference, grammatical subject, VRU as actor, "accident"): spaCy dependency rules on `en_core_web_trf` parses, computed on the main impact clause. These rules are the reported system. A template suite of 312 constructed sentences checks them in CI; that is a unit test, not an accuracy result.
- **Fuzzy labels** (VRU conduct detail, thematic cue): five labeling functions each (lexicon, two negative heuristics, zero-shot NLI, Qwen3 4B via local Ollama) → Snorkel label model → SetFit (all-MiniLM-L6-v2) trained on confident Snorkel labels.
- **Text source:** quoted (direct speech) > police-matched > newsroom. Framing rates are reported for each separately.
- **Article labels:** driver ever mentioned (coreference + role nouns), reported split by exceptional driver behaviour (fled, impaired, Criminal Code charge, racing); thematic frame; conduct details; police overlap.

## Evaluation

- Test set: 100 crash sentences (60 random, 40 picked where rules, NLI and Qwen disagree) and 100 body sentences for the fuzzy labels (same split), plus 40 sentences for text source. Headline metrics use random rows only.
- Dev set: 30 + 30 + 40 sentences, used only for tuning.
- **Labels came from an LLM annotator (a Claude Code subagent), not a human.** A second LLM annotator labeled 30 test sentences for Cohen's kappa.
- Every labeling function, the Snorkel label model and the SetFit model are scored on the same test rows.

## Reporting

Rates come with 95% bootstrap intervals, resampling articles. Outlets are not ranked, and no difference is claimed where intervals overlap.

Coverage is uneven (D-45). Outlet comparisons use only the window all three outlets cover, because CTV starts in 2025. Trends over time are shown within each outlet and never pooled. Before/after Bill 212 (royal assent 2024-11-25) is compared only for outlets with articles on both sides.

## "Accident" by year, 2019 to 2026

`analysis/accident_trend.py` reports `accident_term`, `voice` and `hitter` by year and quarter for CityNews and Global (D-140 to D-144, D-154; design in `docs/designs/accident-decline.md`).

- **Corpus:** 2019-01-01 to 2022-12-31 comes from a history corpus, `data/history.sqlite`, collected on 2026-12-20 and 2026-12-21 with the main corpus's fetcher and fetch rules. 2023 on comes from the main corpus, opened read-only. Global's sitemap index was gone, so its pages were read by number (D-141). CTV is left out because its sitemaps start about 2025.
- **Labels:** the crash filter and the rules ran unchanged. The history corpus has no police releases, so its text is `quoted` or `newsroom`.
- **Unit:** crash sentences in the body of initial reports, not quoted. The primary series leaves out wire stories. Wire groups are found again over both databases, among the two outlets' crash articles only. Body text with wire stories and headlines are second series. Two article-level measures bracket the label: the share of initial reports with "accident" anywhere in non-quoted body text, and the share with a sentence the label counts.
- **Intervals:** each cell has a 95% bootstrap interval over articles and a Wilson interval over sentences. Two cells differ only when both pairs of intervals are disjoint.
- **Reading:** each later year is compared with 2019. A cell with fewer than 10 articles is not read. Timing is read by year and is descriptive. The rule was fixed before any rate before 2023 was computed (D-144).
- **Completeness:** no table is written unless every sitemap page was read, no crash URL is left to fetch or was refused, at most 5% of an outlet's URLs failed, and every article is labelled.
- **Selection limit:** the slug filter never matched "accident" alone, so rates before 2023 are lower bounds (D-142). `analysis/accident_slugs.py` reports a sensitivity table with those URLs fetched into a separate database, `data/history_slugs.sqlite`, and counts the same kind of slug for 2023 to 2026 without fetching it (D-156).
- **Charge-name check:** `eval/history_accident_check.py` samples history-corpus sentences that contain "accident", by what the rules did with them. One LLM annotator, not a human, read the sample, given sections 1.1 and 2.5 of the codebook and the sentences only. No agreement was measured. The rules were not changed.
- **Figure:** one dot per quarter with its bootstrap interval. Each column's y axis is set by a rule fixed before the results (D-154).

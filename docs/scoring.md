# Why counts, not a score

This document explains why the project and the extension report a count of crash sentences instead of a 0–100 score for each article.

The extension shows a count such as "3 of 4 crash sentences don't show a driver doing the hitting", with the sentences and the rule behind each one. The choice was made on 2026-11-28 (D-106). It is implemented in `nlp.score.summarize` and `analysis/score_reference.py`, and defined in codebook §4.9.

The figures in "Feature mapping" and "Corpus check" are from November 2026 and use the count as it was then. Two [corrections](corrections.md) later changed the count: it now uses `hitter` (who is shown hitting) and stands at 92.3% (91.0–93.5) for Toronto body text and 94.2% (92.4–95.8) for headlines. The reasons for choosing a count did not change.

## Summary

Four findings argue against a single score:

1. No study gives a weight for any single feature. The two reader experiments (Goddard et al. 2019; von Schneidemesser & Caviola 2025) changed several features at once, so their effects cannot be split into per-feature weights. Any weights would be this project's choice, not a cited result.
2. A model has no target to learn. The project has no article-level outcome label and uses no hand-labeled training data, and the test set cannot be used for training.
3. On this corpus a 0–100 score barely varies. The median initial report has 2 non-quoted crash sentences in the body. Under the simplest scoring rule, 76% of initial reports score exactly 100 (see "Corpus check").
4. With 2 sentences the uncertainty covers most of the scale. 2 of 2 gives a 95% Wilson interval of 34–100.

A single grade also hides what drove it. Vision Zero Reporting grades articles and has been criticized for grades it does not explain.

## Sources

"Read" means the full text was read; "abstract" means only the abstract or a summary.

| Source | Checked | What it gives this project |
|---|---|---|
| Ralph, Iacobucci, Thigpen & Goddard (2019), "Editorial patterns in bicyclist and pedestrian crash reporting", *Transportation Research Record* 2673(2), 663–671, doi:10.1177/0361198119825637 | Read 2026-11-20 (rates in [related-work.md](related-work.md)) | The coding scheme this project follows: focus, agency, object-based language, counterfactuals, thematic framing, "accident". Reports a rate for each. Does not combine them. |
| Goddard, Ralph, Thigpen & Iacobucci (2019), "Does news coverage of traffic crashes affect perceived blame and preferred solutions? Evidence from an experiment", *Transportation Research Interdisciplinary Perspectives* 3, 100073, doi:10.1016/j.trip.2019.100073 | Read in full 2026-12-15 | 999 US adults recruited through Prolific (p. 3); 334, 332 and 333 per version (Table 3, p. 5). Each read one of three versions of a short story written for the experiment: pedestrian-focused ("a pedestrian struck by a car", "fatal accident", dark clothing), driver-focused ("a driver striking a pedestrian", "fatal crash", no dark clothing), and driver-focused with context (earlier deaths on the street, high speeds, no streetlights). Share of blame, mean out of 100 (Table 4, p. 5): driver 50.2 → 65.5 → 54.9; pedestrian 43.1 → 30.0 → 28.6; "other" 6.7 → 4.5 → 16.5. Version 1 vs. 2 differs at p < 0.01 for driver and pedestrian. "No punishment" 31.4% → 18.7% → 22.2%. Support for wider sidewalks, a crosswalk and a lower limit 85.3% → 85.2% → 93.4% (Table 5, p. 6). The step from version 1 to 2 changed several features at once, including removing a counterfactual, so the effect of any one feature cannot be separated. Authors' limitations (p. 7): online sample, one short exposure, possible social desirability bias. |
| von Schneidemesser & Caviola (2025), "Language matters: an experimental study of language patterns' effects on traffic safety perceptions in Germany", *Traffic Safety Research* 9, e000106, doi:10.55329/oyoz9269 | Read | Replicates Goddard et al. with 1,537 German readers. Status-quo wording to agent-focused wording: pedestrian blame 48.9% → 44.4%, driver blame 43.5% → 48.1%. Adding context and removing an exonerating cause ("overlooked"): driver 54.8%, pedestrian 33.2%. The context step moved driver blame 1.5 times and pedestrian blame 2.5 times as much as the wording step. Each step changed several features at once. |
| von Schneidemesser, Bettge, Caviola, Sedlaczek, Reisigl, Schindler & Wirz (2025), "How linguistic patterns obscure responsibility in newspaper coverage of traffic crashes in German-speaking countries", *Mobilities*, doi:10.1080/17450101.2025.2534634 | Read (methods) | Content analysis of 229 articles. Codes passive voice, reflexive verbs and metonymy (a vehicle named in place of a person) by sentence, and perspective, cause, crash statistics and infrastructure by article. No combined score. |
| te Brömmelstroet (2020), "Framing systemic traffic violence: Media coverage of Dutch traffic crashes", *Transportation Research Interdisciplinary Perspectives* 5, 100109, doi:10.1016/j.trip.2020.100109 | Read | 368 Dutch reports. Codes person vs. transport mode, active vs. passive, crash noun, incident vs. pattern, which party gets more detail, and stated cause. Reports rates only. |
| Scheffels, Bond & Monteagut (2019), "Framing the bicyclist: a qualitative study of media discourse about fatal bicycle crashes", *Transportation Research Record* 2673(6), 628–637, doi:10.1177/0361198119839348 | Reference checked in two citing papers; not read | A qualitative study of US news (189 reports of 94 cyclist deaths in Hillsborough County, Florida). Finds mostly episodic coverage centred on the cyclist. |
| Reymond & Rérat (2026), "Blaming cyclists, invisibilising drivers: how motonormativity shapes Swiss media collision reports", *Findings*, doi:10.32866/001c.157545 | Read (HTML text; tables are images) | 204 Swiss French-language articles. Sentence types after Ralph et al., plus explicit vs. undetermined causality. 27% of headlines and 59% of body sentences name an agent; 93% of articles are episodic. No combined score. |
| Card, Boydstun, Gross, Resnik & Smith (2015), "The Media Frames Corpus: annotations of frames across issues", ACL-IJCNLP, 438–444, doi:10.3115/v1/P15-2072 | Abstract and metadata only | 15 general framing dimensions for policy issues. It labels which frames are present, not how much an article frames. This project uses its frames for bike lane and transit coverage (`policy_frame`). |

What the literature agrees on:

- Every content analysis reports each dimension separately. None of the eight sources combines dimensions into an index or score.
- Both experiments find that wording changes blame, and that context (thematic framing) changes blame and policy support at least as much as wording.
- The experiments test bundles of changes. They show the bundle matters. They do not show how much each part matters.

## Feature mapping

How the coding schemes above map to this project's labels. "Extension" means the in-browser rule labeler (`nlp/score.py` with spaCy's small English model, D-105) can compute it.

| Coding in prior work | Project label | Extension | Rate in Toronto initial reports* |
|---|---|---|---|
| Agency / no agent (Ralph; Reymond & Rérat); passive voice (von Schneidemesser; te Brömmelstroet) | `voice` ∈ {`agentless_passive`, `intransitive`, `nominal`} | Yes | 39% of body crash sentences (16% without `nominal`) |
| Object-based language (Ralph); metonymy (von Schneidemesser); party as transport mode (te Brömmelstroet) | `driver_reference = vehicle` | Yes | 58% |
| Driver absent from the sentence | `driver_reference = absent` | Yes | 29% |
| Focus on the victim (Ralph; te Brömmelstroet) | `focus = vru` | Yes, but weaker: accuracy 0.73 vs. 0.85 for the study parser | not computed |
| Cyclist or pedestrian presented as the actor | `vru_as_actor` | Yes | 0.7% |
| "Accident" (Ralph; te Brömmelstroet; von Schneidemesser) | `accident_term` | Yes | 0.7% |
| Counterfactuals (Ralph); victim behaviour as cause (te Brömmelstroet) | `vru_conduct_detail` (both directions, D-10) | No (SetFit model) | |
| Thematic vs. episodic (all) | `thematic_frame` | No (SetFit model) | |
| Driver mentioned anywhere | `driver_ever_mentioned` | No (needs coreference) | |
| Exonerating cause ("overlooked"); stated cause | none | No | |
| Police release wording | `text_source = police_matched` | No (needs the linked release) | |

\* November 2026 figures: initial reports, non-quoted body crash sentences (newsroom plus police-matched), 1,805 sentences in 839 articles, from a one-off query on the study's labels. They are not in `analysis/tables/`.

Two gaps matter for any score:

- The features with the largest reader effects (thematic context, counterfactuals and conduct details) are the ones the extension cannot compute.
- The extension cannot separate police-matched text from newsroom text, which the study reports separately. Its numbers pool them, and the popup says so.

## Corpus check

A simple article score was tried on the November 2026 labels. A non-quoted crash sentence was "flagged" if it had no agent, named the driver as a vehicle, presented the cyclist or pedestrian as the actor, or used "accident". Article score = flagged sentences ÷ crash sentences × 100.

| Measure (initial reports) | Body | Headline |
|---|---|---|
| Crash sentences per article, median | 2 | 1 |
| Articles with ≤ 2 crash sentences | 71% | 100% |
| Sentences flagged | 87% | 94% |
| Articles scoring exactly 100 | 76% | 94% |
| Articles scoring 100 if `nominal` is not counted as "no agent" | 56% | 78% |

A score that gives three quarters of articles the same value tells readers little about the article in front of them. The cause is not the formula. Most Toronto crash sentences use at least one of these patterns, and most articles have only one or two crash sentences.

## Approaches compared

**Weighted rubric (0–100).** Each pattern gets a weight, and the article score is the weighted share of flagged sentences. No source supports specific weights. Weights below 1 spread the scores out, but only by choice: with the mean of the four indicators per sentence, 65% of articles score exactly 25 and the scores take 23 distinct values. The number varies, but it no longer has a plain meaning.

**Logistic model.** Fit the probability that an article is "driver-obscuring" and report it × 100. No target exists: the project's labels are sentence features, not an article verdict. An annotator asked for a verdict would mostly react to the same features, so the model would learn the annotator's private weights. A valid target would be reader response, as in the two experiments. That is a new study with human participants.

**Sentence count with a breakdown (chosen).** No weights. The result is "k of n crash sentences", body only, outside quotation marks, with the breakdown underneath.

- The counted patterns all concern who did what. The experiments changed them together, so treating them as one group follows the evidence without claiming weights.
- `nominal` sentences ("the collision happened at…") count as naming no agent, because they name no driver. They are also shown on their own line.
- `accident_term` has its own line. It is rare here, and it is about word choice, not agency.
- The headline has its own line. Quoted sentences are listed and marked, never counted.
- Every count expands to the sentences and the rule evidence.
- The badge shows `k/n` with no colour scale, because a red-to-green scale would be a grade.

The count still saturates: most articles show 2 of 2. It does not hide that. "2 of 2" says how little text there was, where "100" does not.

## Uncertainty

Two sources of uncertainty are shown separately.

1. **Few sentences.** With 3 or more sentences, the count comes with a 95% Wilson interval: 3 of 4 is 30–95%, 5 of 8 is 31–86%. With 2 or fewer, only the count is shown, with no percentage.
2. **Labeler error.** The extension's parser was scored on the random test rows: crash-sentence precision 0.89 and recall 0.98; `voice` 0.98, `driver_reference` 0.90, `vru_as_actor` 0.98, `accident_term` 0.98 (`eval/reports/extension_parser.csv`). Those test labels came from an LLM annotator, not a human.

The two are not merged into one interval. Combining them needs assumptions about how errors relate across sentences in one article, which this project has not measured.

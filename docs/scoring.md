# Article framing score: research and design options

Status: approved 2026-11-28 (D-106). The author chose the sentence count, with `nominal` counted as "no agent" and `accident_term` on its own line. Implemented as `nlp.score.summarize`, `analysis/score_reference.py` and codebook §4.9; the group is named `driver_not_agent`.

Superseded in part by codebook v1.8 (D-109, 2026-12-15): the count now uses `hitter`, who is shown hitting. Toronto body 93.9% (92.7–95.1), headlines 94.7% (92.8–96.1). The figures below are the record of the November 2026 decision and use the old count. See `docs/correction-2026-12-15.md`.

## Summary

I recommend against a single 0–100 score for each article. I recommend a sentence count with a pattern breakdown instead: "3 of 4 crash sentences hide or depersonalize the driver", shown with its interval and the Toronto reference rate. Four findings support this:

1. No study gives a weight for any single feature. The two reader experiments (Goddard et al. 2019; von Schneidemesser & Caviola 2025) changed several features at once, so their effects cannot be split into per-feature weights. Any weights would be my choice, not a cited result.
2. A logistic model has no target to learn. The project has no article-level outcome label, the rules ban hand-labeled training data, and the test set cannot be used for training.
3. On this corpus a 0–100 score barely varies. The median initial report has 2 non-quoted crash sentences in the body. Under the simplest scoring rule, 76% of initial reports score exactly 100 (see "Corpus check").
4. With 2 sentences the uncertainty covers most of the scale. 2 of 2 gives a 95% Wilson interval of 34–100.

A single score also breaks a project rule. CLAUDE.md says: "Don't collapse an article into a letter grade or single score." The README says the extension has "no article score or grade", and PLAN.md cites the Vision Zero Reporting grades as the thing to avoid. If you still want the 0–100 score, CLAUDE.md, the README and PLAN.md need to change first, and I would log it in DECISIONS.md. That is your decision, not mine.

The recommended design still gives the extension what Task 2 asks for: a number in the badge, a short explanation in the popup, and in-page highlights tied to rules.

## Sources

Each source was checked to exist. "Read" means I read the full text in this session; "abstract" means only the abstract or a summary.

| Source | Checked | What it gives this project |
|---|---|---|
| Ralph, Iacobucci, Thigpen & Goddard (2019), "Editorial patterns in bicyclist and pedestrian crash reporting", *Transportation Research Record* 2673(2), 663–671, doi:10.1177/0361198119825637 | Read 2026-11-20 (rates in `docs/related-work.md`) | The coding scheme this project follows: focus, agency, object-based language, counterfactuals, thematic framing, "accident". Reports rates for each. Does not combine them. |
| Goddard, Ralph, Thigpen & Iacobucci (2019), "Does news coverage of traffic crashes affect perceived blame and preferred solutions? Evidence from an experiment", *Transportation Research Interdisciplinary Perspectives* 3, 100073, doi:10.1016/j.trip.2019.100073 | Read in full 2026-12-15 (publisher PDF, 7 pages) | 999 US adults recruited through Prolific, paid $1.25, representative of the US on age, sex and race (p. 3); 334, 332 and 333 per version (Table 3, p. 5). No fieldwork dates given. Each reader saw one of three versions of a short story written for the experiment (Table 2, p. 3). Version 1 (pedestrian-focused): headline "Pedestrian struck and killed on east side", "fatal accident", "a pedestrian struck by a car", and "a 46-year-old man wearing dark clothing was attempting to cross Main Street when he was struck". Version 2 (driver-focused): headline "Driver hits, kills pedestrian on east side", "fatal crash", "a driver striking a pedestrian", "the driver struck him with his car", and no dark clothing. Version 3: version 2 plus a thematic headline ending ("as pedestrian deaths continue to increase city-wide"), the location "between a bus stop and the Walgreens", and a paragraph of context (eighth pedestrian death this year, up 20%, three deaths on this stretch, high speeds, no streetlights). All three say the driver was not impaired and stayed at the scene. Share of blame, mean out of 100 (Table 4, p. 5): driver 50.2 → 65.5 → 54.9; pedestrian 43.1 → 30.0 → 28.6; "other" 6.7 → 4.5 → 16.5. Version 1 vs. 2 differs at p < 0.01 for driver and pedestrian (models control for age and driving). "No punishment" 31.4% → 18.7% → 22.2% (Table 4). Support for wider sidewalks, a crosswalk and a lower limit 85.3% → 85.2% → 93.4% (Table 5, p. 6); preferred solutions did not differ between versions 1 and 2 (p. 5). The step from version 1 to 2 changed several features at once, including removing a counterfactual, so the effect of any one feature cannot be separated. Authors' limitations (p. 7): online sample, one short exposure, possible social desirability bias. |
| von Schneidemesser & Caviola (2025), "Language matters: an experimental study of language patterns' effects on traffic safety perceptions in Germany", *Traffic Safety Research* 9, e000106, doi:10.55329/oyoz9269 | Read | Replicates Goddard et al. with 1,537 German readers. Status-quo wording to agent-focused wording (active verbs, "collision" for "accident", a person instead of the vehicle, no "es kam zu"): pedestrian blame 48.9% → 44.4%, driver blame 43.5% → 48.1%. Adding context and removing an exonerating cause ("overlooked"): driver 54.8%, pedestrian 33.2%. The context step moved driver blame 1.5 times and pedestrian blame 2.5 times as much as the wording step. Again, each step changed several features at once. |
| von Schneidemesser, Bettge, Caviola, Sedlaczek, Reisigl, Schindler & Wirz (2025), "How linguistic patterns obscure responsibility in newspaper coverage of traffic crashes in German-speaking countries", *Mobilities*, doi:10.1080/17450101.2025.2534634 | Read (methods) | Content analysis of 229 articles. Codes passive voice, reflexive verbs and metonymy (vehicle named in place of a person) at sentence level; perspective, causal attribution, crash statistics and infrastructure at article level. No combined score. |
| te Brömmelstroet (2020), "Framing systemic traffic violence: Media coverage of Dutch traffic crashes", *Transportation Research Interdisciplinary Perspectives* 5, 100109, doi:10.1016/j.trip.2020.100109 | Read | 368 Dutch reports. Codes person vs. transport mode for victim and other party, active vs. passive in headline and body, crash noun, incident vs. pattern (episodic vs. thematic), which party gets more detail, and stated cause (victim behaviour, other party's behaviour, road design, none, unclear). Reports rates only. Argues current coding schemes are too narrow to capture systemic causes. |
| Scheffels, Bond & Monteagut (2019), "Framing the bicyclist: a qualitative study of media discourse about fatal bicycle crashes", *Transportation Research Record* 2673(6), 628–637, doi:10.1177/0361198119839348 | Reference checked in two citing papers; not read | **Correction to the task brief:** this is a study of US news (189 reports of 94 cyclist deaths in Hillsborough County, Florida, from the 2018 CUTR report by Bond, Scheffels & Monteagut), not German police reports. It is qualitative (critical discourse analysis) and finds mostly episodic coverage centred on the cyclist. I found no Scheffels paper on German police reports. |
| Reymond & Rérat (2026), "Blaming cyclists, invisibilising drivers: how motonormativity shapes Swiss media collision reports", *Findings*, doi:10.32866/001c.157545 | Read (HTML text; tables are images) | 204 Swiss French-language articles. Sentence types after Ralph et al., plus explicit vs. undetermined causality. 27% of headlines and 59% of body sentences name an agent; 93% of articles are episodic. No combined score. |
| Card, Boydstun, Gross, Resnik & Smith (2015), "The Media Frames Corpus: annotations of frames across issues", ACL-IJCNLP, 438–444, doi:10.3115/v1/P15-2072 | Abstract and metadata only | Annotates articles on three policy issues with 15 general framing dimensions meant to apply across issues. It is a method for labeling which frames are present, not for scoring how much an article frames. This project already uses its frames in v1.5 (`policy_frame`). |

What the literature agrees on:

- Every content analysis reports each dimension separately. None of the eight sources combines dimensions into an index or score.
- Both experiments find that wording changes blame, and that context (thematic framing) changes blame and policy support at least as much as wording.
- The experiments test bundles of changes. They show the bundle matters. They do not show how much each part matters.

## Feature mapping

How the coding schemes above map to labels this project already computes. "Extension" means the in-browser rule labeler (`nlp/score.py` with `en_core_web_sm`, D-105) can compute it today.

| Coding in prior work | Project label | Extension | Rate in Toronto initial reports* |
|---|---|---|---|
| Agency / no agent (Ralph; Reymond & Rérat "explicit agent"); passive voice (von Schneidemesser; te Brömmelstroet) | `voice` ∈ {`agentless_passive`, `intransitive`, `nominal`} | Yes | 39% of body crash sentences (16% without `nominal`) |
| Object-based language (Ralph); metonymy (von Schneidemesser); party as transport mode (te Brömmelstroet) | `driver_reference = vehicle` | Yes | 58% |
| Driver absent from the sentence | `driver_reference = absent` | Yes | 29% |
| Focus on the victim (Ralph; te Brömmelstroet "more details on a victim") | `focus = vru` | Yes, but weaker: accuracy 0.73 vs. 0.85 for the study parser | not computed here |
| Cyclist or pedestrian presented as the actor | `vru_as_actor` | Yes | 0.7% |
| "Accident" (Ralph; te Brömmelstroet; von Schneidemesser) | `accident_term` | Yes | 0.7% |
| Counterfactuals (Ralph); victim behaviour as cause (te Brömmelstroet) | `vru_conduct_detail` (both directions, D-10) | No (SetFit model) | |
| Thematic vs. episodic (all) | `thematic_frame` | No (SetFit model) | |
| Driver mentioned anywhere | `driver_ever_mentioned` | No (needs coreference) | |
| Exonerating cause ("overlooked"); stated cause | none | No | |
| Police release wording | `text_source = police_matched` | No (needs the linked release) | |

\* Initial reports, non-quoted body crash sentences (newsroom plus police-matched), 1,805 sentences in 839 articles, study parser labels from `data/corpus.sqlite`. Computed for this draft with a one-off query, not yet in `analysis/tables/`.

Two gaps matter for any score:

- The features with the largest reader effects (thematic context, counterfactuals and conduct details) are the ones the extension cannot compute. An extension score would leave them out.
- The extension cannot separate police-matched text from newsroom text. CLAUDE.md requires reporting them separately. An extension score would pool them, so it must say so.

## Corpus check

Before comparing approaches, I tested how a simple article score would behave on the existing labels. Rule: a non-quoted crash sentence is "flagged" if it has no agent, names the driver as a vehicle, presents the cyclist or pedestrian as the actor, or uses "accident". Article score = flagged sentences ÷ crash sentences × 100.

| Measure (initial reports) | Body | Headline |
|---|---|---|
| Crash sentences per article, median | 2 | 1 |
| Articles with ≤ 2 crash sentences | 71% | 100% |
| Sentences flagged | 87% | 94% |
| Articles scoring exactly 100 | 76% | 94% |
| Articles scoring 100 if `nominal` is not counted as "no agent" | 56% | 78% |

A score that gives three quarters of articles the same value tells readers little about the article in front of them. The cause is not the formula: most Toronto crash sentences use at least one of these patterns, and most articles have only one or two crash sentences.

## Approaches compared

### Weighted rubric (0–100)

Each pattern gets a weight; the article score is the weighted share of flagged sentences, scaled to 0–100.

- Weights: no source supports specific numbers (see "Sources"). I could rank features by how directly the experiments manipulated them, but the ranking would still be my judgment. Example: the context step in von Schneidemesser & Caviola moved blame 1.5 to 2.5 times as much as the wording step, which would argue for weighting thematic framing highest. The extension cannot compute thematic framing.
- Saturation: weights below 1 spread the scores out, but only by choice of weights. With the mean of the four indicators per sentence, 65% of articles score exactly 25 and the scores take 23 distinct values. The number varies, but it no longer has a plain meaning.
- Uncertainty: a Wilson interval on the flagged share, plus the per-label accuracy from `eval/reports/extension_parser.csv`.
- Rules: breaks the CLAUDE.md "no single score" rule. Arbitrary weights are what PLAN.md criticizes in Vision Zero Reporting ("Single grades hide what drove the score and invite disputes").

### Logistic model trained on labeled data

Fit P(article is "driver-obscuring") from the features, and report it × 100.

- Target: none exists. The project's labels are sentence features, not an article-level verdict. Making a verdict label would need a new annotation task. CLAUDE.md bans hand-labeled training data, and subagent labels are allowed for eval only. The test set cannot be used for training.
- Circularity: an annotator asked for an overall "driver-obscuring" verdict would mostly react to the same features, so the model would learn the annotator's private weights. That is the weighted rubric with the weights hidden.
- A valid target would be reader response, as in the two experiments: show readers articles and measure blame. That is a new study with human participants. It is outside this project.
- Verdict: not feasible under the project rules. The comparison is still worth stating in the write-up, because it explains why the weights cannot be learned.

### Sentence count with pattern breakdown (recommended)

No weights. The article result is a count, with the breakdown underneath.

- Headline number: "k of n crash sentences hide or depersonalize the driver", body only, non-quoted. k counts sentences with no agent, the driver named as a vehicle, or the cyclist or pedestrian as the actor. These three all concern who did what; the experiments manipulated them together, so treating them as one group follows the evidence instead of claiming weights.
- `accident_term` is shown as its own line, not folded in. It is rare here (0.7%), and it is about word choice, not agency.
- The headline gets its own line, scored separately (CLAUDE.md).
- Quoted sentences are listed and marked, never counted (CLAUDE.md).
- Each line shows the Toronto reference rate from the table above, so readers can see whether an article is typical.
- Every count expands to the sentences and the rule evidence (CLAUDE.md presentation rules).
- Rules: a count with its breakdown is a per-sentence label summary, not a single score. I believe it fits the existing rule, but you should confirm.

This approach still saturates (most articles will show 2 of 2). It does not hide that: "2 of 2" says how little text there was, where "100" does not.

## Uncertainty

Two sources, shown separately:

1. Few sentences. Show k of n and a 95% Wilson interval when n ≥ 3: 3 of 4 is 30–95%, 5 of 8 is 31–86%. When n ≤ 2, show only the count and the line "Too few crash sentences for a rate". Do not show a percentage.
2. Labeler error. Show a fixed note with the measured accuracy of the extension's parser on the random test rows: crash-sentence precision 0.89 and recall 0.98; `voice` 0.98, `driver_reference` 0.90, `vru_as_actor` 0.98, `accident_term` 0.98 (`eval/reports/extension_parser.csv`). These labels came from an LLM annotator, which the note must say (CLAUDE.md).

I would not merge the two into one interval. Combining them needs assumptions about how errors relate across sentences in one article, which this project has not measured.

## Pipeline and extension

- Pipeline: add the same count to `nlp/score.py` output (`summary` field), so the extension and the Python scorer share one definition. In `analysis/aggregate.py`, report the article-level distribution of k/n by `text_source` (newsroom and police-matched separately, as CLAUDE.md requires), with cluster-bootstrap intervals like the existing tables. This lets the write-up state how often articles are fully flagged.
- Extension: badge shows `k/n` for body sentences (fits Chrome's four-character badge up to 9/99). No colour scale: a red-to-green scale would be a grade. Popup shows the breakdown and reference rates; in-page highlights link each flagged phrase to the matching rule (Task 2).
- The extension's numbers pool newsroom and police text. The popup says so.

## Tests

Example sentences come from `codebook.md` and the template suite, never from the test set. Any corpus sentence used as an example goes in `eval/excluded_ids.txt`.

- Unit tests for the summary function on small hand-written articles: all sentences flagged; none flagged; quoted sentence excluded; headline counted separately; n ≤ 2 gives no rate; Wilson bounds for 3 of 4.
- One positive and one negative sentence for each counted pattern, reusing the rule tests.
- A vitest test that the popup and badge render the same numbers as the Python output for one fixture.

## Decisions for the author

1. Score form. (a) Sentence count with breakdown, as recommended; or (b) a 0–100 weighted rubric, which needs CLAUDE.md, README and PLAN.md changed first and weights logged as a judgment call, not a cited result.
2. Whether `nominal` ("the collision happened at…") counts as "no agent" in the headline group. The codebook keeps it separate from `agentless_passive`, and counting it raises flagged body sentences from 72% to 87%. I lean towards counting it, because a nominal sentence names no driver, and showing it as its own line in the breakdown.
3. Whether to keep `accident_term` outside the group, as proposed.

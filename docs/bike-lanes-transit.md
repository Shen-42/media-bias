# Bike lane and transit coverage in Toronto news

This is the report on how Toronto news covers bike lanes and transit: whose positions are reported, and how the coverage is framed. It is the second part of the study; the crash results are in the [write-up](writeup.md).

Positions on bike lanes and transit in Toronto news almost always belong to sources, not to the outlets. Of 511 annotated sentences that state a position, 7 state it as the outlet's own claim (1.4%). Among all 955 body sentences that name bike infrastructure, 0.5% carry the outlet's own position (CityNews 5 of 450, CTV 0 of 212, Global 0 of 293). Positions from sources are common: 68% (61–76) of quoted sentences that name bike infrastructure take one, 52% (46–58) of attributed sentences and 28% (23–33) of other newsroom sentences, split between support and oppose about 3 to 2. Transit positions are rarer and almost all support: 26% (17–35) of quoted transit sentences, 6% (3–10) of attributed and 4% (2–7) of other newsroom sentences. All of these rates come from annotated sentences (D-85), not from a model. No model stance passed validation (D-88).

**What counts as a stance.** A position attributed to a named or described source counts as stance (codebook 9.2, D-81). Under the first definition, which counted only the sentence's own claim, stance was almost absent (1 of 69 transit sentences) and could not be compared across anything. A stance still needs an evaluation or an explicit position. Plans, actions, votes and facts are `none`. Opposing the removal of bike lanes is support for them (D-83). Attributed newsroom sentences are reported as their own text source, so a source's view is never counted as the outlet's.

**Corpus.** 1,149 Toronto articles are tagged bike lane or transit, with 26,208 sentences, from the same three outlets and window as the crash study. Topic tags come from keyword rules on the headline and first two paragraphs (D-65). A headline about a crash, crime or police incident keeps an article out (D-76, D-92).

## Annotated rates

The measurement sample (D-85) holds every body sentence that names bike infrastructure or cyclists (1,014 sentences in scope) and about 200 random transit-mention body sentences per outlet (588 in scope). An LLM annotator labeled all of them blind to every model. A second run on 100 rows agreed with kappa 0.94 for infrastructure stance, 1.0 for transit stance and 0.76 for policy frame. A second pass labeled who holds each stated position (`stance_holder`, D-87): a second run agreed on 60 of 60.

The `stance_holder` label was added because the attributed-sentence detector misses reported positions. Extending the detector to verbs of position (argue, warn, urge and others, D-91) raised test recall from 0.66 to 0.73 at precision 0.93. The remaining "newsroom" sentences with a stance still mostly report what a named group or person did or said. Newsroom text with a stance is therefore not the outlet's voice. Only `stance_holder` = `outlet` is.

Shares of body sentences that name the target, with article-cluster bootstrap 95% CIs. Transit rates weight each outlet by its share of transit sentences.

| Target | Text source | n | Any position | Support | Oppose |
|---|---|---|---|---|---|
| Bike infrastructure | quoted | 221 | 68% (61–76) | 41% | 27% |
| Bike infrastructure | attributed | 326 | 52% (46–58) | 29% | 23% |
| Bike infrastructure | other newsroom | 408 | 28% (23–33) | 19% | 9% |
| Transit | quoted | 114 | 26% (17–35) | 26% | 0% |
| Transit | attributed | 238 | 6% (3–10) | 5% | 1% |
| Transit | other newsroom | 236 | 4% (2–7) | 4% | 0% |
| Cyclists | all three | 127 | 5 sentences | 4 | 1 |
Outlet's own position (`stance_holder` = `outlet`): bike infrastructure CityNews 1.1% (0.2–2.2, n = 450), CTV 0 of 212, Global 0 of 293; transit CityNews 1 of 199, Global 1 of 189, CTV 0 of 200. With counts this small, no outlet differs from another.

**Outlets.** CityNews bike-lane sentences carry a source's position more often than at least one other outlet in every text type: quoted 80% (71–88) against 54% (38–68) at CTV; attributed 64% (55–74) against 39% (33–47) at Global; other newsroom 34% (26–42) against 18% (10–25) at CTV. Four of 27 outlet comparisons have non-overlapping intervals, all in this direction. For transit, every outlet interval overlaps. These are differences in which positions get reported, not in the outlets' own views.

**Bill 212 periods.** Reported opposition to bike lanes in attributed and newsroom sentences was lowest when the plan was announced (attributed 7%, newsroom 3%) and higher before the plan (28% and 19%). Only 10 of 135 period comparisons have non-overlapping intervals, close to chance, so this is not a finding.

**Policy frames.** Frames come from the same annotated sample (D-90), so they describe sentences that name the target. Annotator agreement on frames is kappa 0.83 (n = 184); the models are the weak point, so no model frame rate is reported.

| Frame | Bike lanes: quoted | attributed | newsroom | Transit: quoted | attributed | newsroom |
|---|---|---|---|---|---|---|
| Legality | 7% | 24% | 39% (33–45) | 1% | 1% | 4% |
| Political | 18% | 24% | 26% | 6% | 4% | 1% |
| Quality of life | 21% | 16% | 4% | 17% | 10% | 12% |
| Safety | 20% (15–26) | 9% | 4% | 13% | 14% | 9% |
| Economic | 4% | 8% | 4% | 16% | 12% | 16% |
| Other | 24% | 12% | 7% | 21% | 18% | 14% |
| No policy content | 6% | 6% | 17% | 26% | 41% | 43% |
Bike-lane sentences in the outlets' own text are framed mostly as law and politics. Quoted sources frame them by safety and daily life. Transit sentences are more often plain service news. Legal framing in bike-lane newsroom text moved with Bill 212: 19% (10–28) before the plan and 33% at its announcement, 55% (43–67) while the law was in force, 64% (42–85) under the injunction and 47% after it was struck down, then 31% after the appeal was allowed. Economic framing peaked at the announcement (17%, against 0–3% in other periods). Of 315 period comparisons, 44 have non-overlapping intervals, well above chance. Outlet frame comparisons are near chance (9 of 126), so no outlet differs in framing. A rate of zero gets a 0–0 bootstrap interval, which understates uncertainty in small cells.

Across all sentences in this corpus, policy frames in 75 random annotated test sentences: no policy content 49% (38–60), `other` 15% (8–24), quality of life 13% (7–23), economic 12% (6–21), safety 5% (2–13), political 3% (1–9), legality 3% (1–9). `other` here is mostly transit service reliability, maintenance and project delivery, which the codebook places under capacity and policy evaluation.

## Components

| Measure | Result (test) | Before the quality checks of 2026-11-22 |
|---|---|---|
| Topic precision, bike lane | 0.97 (n = 29) | 0.97 (n = 29) |
| Topic precision, transit | 0.82 (n = 45) | 0.80 (n = 46) |
| Attribution (`attributed`), precision / recall | 0.93 / 0.73 (n = 150) | 0.92 / 0.66 |
| Source-role accuracy | 0.60 (n = 53) | 0.62 (n = 53) |
| Attribution on PolNeAR (public, human-labeled), precision / recall | 0.90 (0.88–0.92) / 0.49 (0.47–0.52), n = 2,275 sentences | not run (D-42) |
Each check used a new dev sample, because the earlier dev rows had been used up by tuning (D-75 to D-77): 80 transit-tagged articles (D-92), 150 sentences for attribution (D-91) and 80 quote units for roles (D-93). Test errors were not used. On the new dev sample the role extractor scored 0.66, against 0.81 on the old dev rows, so the old figure was overfit. The extractor labels 30% of test quote units `unknown`; the annotator, who read the full article, never did. Most remaining errors need the whole article to identify the speaker. Topic recall was not measured.

The PolNeAR check (D-94) is the only component check on human labels in this part of the study. PolNeAR (84 test articles from 2016 US election news) marks every attribution, including polls that "show", questions, colons, refusals, endorsements and beliefs. The codebook's `attributed` is narrower, so PolNeAR recall is a lower bound. Precision on human labels (0.90) matches the precision against the LLM annotator (0.93), which supports those labels for this rule. The rule was not changed after the check.

## Model results

Gold labels came from an LLM annotator. Kappa against a second annotator run (n = 24) is 0.75 for policy frame, 0.78 for transit stance and 1.0 for infrastructure stance (one positive).

| System | Frame accuracy (random, n = 74) | Frame macro-F1 | Transit stance precision / recall (test) |
|---|---|---|---|
| Lexicon | 0.17 (29% coverage) | 0.39 | n/a |
| NLI zero-shot | 0.55 | 0.51 | n/a |
| Qwen | 0.58 | 0.35 | 1/6, 1/5 |
| Snorkel label model | 0.64 | 0.47 | 3/8, 3/5 |
| SetFit | 0.49 | 0.36 | 3/47, 3/5 |
No model is used for any reported rate.

- **Snorkel** labels only the 3,000-sentence pool and overstates stance: on measurement rows in the pool its transit stance precision was 4/15. Its stance tables were dropped (D-88).
- **SetFit for transit stance** was retrained on Snorkel's label for every pool transit sentence, with the real class mix (D-86). On 490 held-out measurement rows its precision was 21/37 and recall 21/46. A pass rule fixed before scoring required its stance rate to fall inside the annotated interval overall, per outlet and per text source. It passed everywhere except newsroom text (1.6% against 4.2%, 2.1–8.0), so transit is reported from annotations only.
- **Frames.** SetFit frame tables were dropped too; frames are reported from annotations (D-90).
- **Removal wording.** The support/oppose cue words fire on "oppose the removal", which is support, so they were taken out of Snorkel (D-83). Qwen made the same error: it read 8 of 11 "against the removal" infrastructure sentences as `oppose`, and a removal rule in the prompt cut that only to 6 of 11. Its infrastructure vote was removed (D-89). On test, infrastructure accuracy stayed at 0.94 and macro-F1 moved from 0.71 to 0.66 on few positives.

## Limitations

- Transit rates rest on 600 annotated sentences (200 per outlet) out of 9,210. Period comparisons for transit were not attempted.
- The attributed-sentence detector still misses about a quarter of reported positions (test recall 0.73, D-91), so `newsroom` text with a stance mostly carries sources' views (D-87).
- Every gold label came from LLM annotators reading the codebook, with two runs of the same model as the agreement check.
- The incident-headline rule removed one true bike lane article in the dev sample ("arrested as … bike lane removal protests continue").
- Bike lane coverage is small (105 articles, 955 sentences that name bike infrastructure), so some Bill 212 periods have under 30 sentences per text source.
- The BABE loaded-language score (`mediabiasgroup/da-roberta-babe-ft`) was computed for every sentence but is not reported. On BABE's own test split it scored macro-F1 0.82 and AUC 0.94 and under-predicted bias (41% against 56%), but the model may have been trained on those sentences, and it has not been checked on local transport news (D-96).

Three limitations of the crash study apply here too, because both use the same outlets, window and kind of annotator:

- **Dropped outlets.** Four planned outlets are not in the corpus:
  - Toronto Sun: Postmedia's terms ban scraping (D-19).
  - blogTO and Toronto Today: both block scripted access; their Wayback copies were not used (D-20, D-46).
  - CBC: its robots.txt could not be reached from the collection network, which is treated as no permission (D-33).

  Dropping the Toronto Sun removes the main right-leaning outlet in the planned set. The remaining outlets (CityNews, CTV, Global) are mainstream broadcasters' news sites, so outlet comparisons cover a narrower range of editorial positions than planned and cannot speak to differences across the political spectrum.
- **Uneven coverage.** CTV's sitemaps start in 2025, so CTV covers 2025 onward only.
- **LLM annotators.** Every label used for a rate or an accuracy figure came from an LLM annotator, not a human. Agreement between two runs of the same model shows the codebook gives that model consistent answers. It does not show agreement between independent people.

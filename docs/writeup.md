# How Toronto news frames crashes involving pedestrians and cyclists

This is the full report of the study: results, methods, evaluation and limitations.

**92.3% (91.0–93.5) of crash sentences in Toronto article text don't show a driver doing the hitting.** That covers 1,838 body sentences outside quotation marks, in 848 initial reports. Counting any person shown hitting as a driver, it is 90.4% (88.9–91.8). In headlines it is 94.2% (92.4–95.8).

Toronto crash coverage usually describes the impact so that it happens to the pedestrian or cyclist, with a vehicle rather than a person as the agent. In 1,726 newsroom-written crash sentences, 52% are passives with an agent ("a pedestrian was struck by a vehicle"). Where a driver or vehicle appears in the impact clause, 83% of the time it is the vehicle. The word "accident" is almost absent (under 1% of crash sentences). These patterns are close to those Ralph et al. (2019) found in US local news, except for "accident", which they found in 47% of body sentences.

All rates come from rule-based labels (codebook v1.10) on 997 in-scope articles (3,197 crash sentences) from CityNews Toronto, CTV News Toronto and Global News, January 2023 to October 2026. Intervals are 95% bootstrap intervals over articles. "Newsroom" text is text that is neither inside quotation marks nor a close restatement of a police release. The test labels behind every accuracy figure came from an LLM annotator, not a human (see Evaluation).

**Corrected twice.** The main figure was first published as 87.1%. The first correction (15 December 2026) put it at 93.9% (92.7–95.1), and the second (16 December 2026) at 92.3% (91.0–93.5).

- The first correction fixed an error: the old count treated some sentences as showing a driver when "it", a car's make or an object was shown hitting. It also made the definition stricter: "a man struck her" no longer counts as showing a driver.
- The second fixed three rule errors. Verbs joined by "and" ("struck and killed") were misread, the article filter had left out some pedestrian crashes worded "struck by the driver of…", and some people described as driving were not counted as drivers. Counting any person shown hitting as a driver, the figure is 90.4%, not 90.9%.
- On the current tables the old count gives 86.5%, counting any person shown hitting as a driver gives 90.4%, and the stricter definition gives 92.3%. So about four points fix an error and two come from the stricter definition.
- The CityNews and CTV comparison on naming a vehicle in body text has changed with each correction, so this report does not treat it as a finding (see Outlets).

The [correction notes](corrections.md) give every changed figure. Version 0.4.0 and later of the browser extension use the corrected rules.

## Coverage

In-scope crash articles per outlet per quarter (`analysis/tables/coverage_by_quarter.csv`):

| Quarter | CityNews | CTV | Global |
|---|---|---|---|
| 2023Q1 | 29 | 0 | 31 |
| 2023Q2 | 22 | 0 | 42 |
| 2023Q3 | 35 | 0 | 37 |
| 2023Q4 | 35 | 0 | 31 |
| 2024Q1 | 24 | 0 | 17 |
| 2024Q2 | 26 | 0 | 20 |
| 2024Q3 | 23 | 0 | 5 |
| 2024Q4 | 37 | 0 | 3 |
| 2025Q1 | 23 | 26 | 4 |
| 2025Q2 | 33 | 40 | 3 |
| 2025Q3 | 49 | 54 | 4 |
| 2025Q4 | 38 | 38 | 9 |
| 2026Q1 | 27 | 38 | 2 |
| 2026Q2 | 32 | 40 | 9 |
| 2026Q3 | 34 | 47 | 6 |
| 2026Q4 | 8 | 14 | 2 |
Coverage is uneven. CTV's sitemaps start in 2025. Global's in-scope count falls from about 30 a quarter to under 10 after mid-2024, because Global stopped running routine Toronto crash briefs (see Limitations). Outlet comparisons use only the window all three outlets cover (2025-01-14 to 2026-10-29), which holds only 31 Global articles. Trends are reported within each outlet. The before/after Bill 212 comparison uses only outlets with articles on both sides of 2024-11-25.

### Coverage against police records

About a quarter of pedestrian and cyclist crashes that police record as killing or seriously injuring someone got an initial report in the corpus: 175 of 661 (26%, 23–30) from 2023 to October 2026. Fatal crashes were covered more often than serious-injury crashes (54%, 45–64, against 21%, 18–25), and pedestrian crashes more often than cyclist crashes (30%, 26–34, against 15%, 10–21). Police records come from the City of Toronto KSI (killed or seriously injured) open dataset (D-95).

An initial report links to a collision when it was published 0–2 days after it and names both streets of the collision's location. All 25 links in a random sample were the same crash. These are lower bounds: a report that names only one street, or a crash the corpus filter missed, does not link, and collection gaps (CTV before 2025, Global after mid-2024) lower the rate in those years. Year-to-year changes therefore say more about collection than about newsrooms.

The 260 linked reports also check two article labels against police records. `road_users` agreed on pedestrian and on cyclist involvement for 256 of 260 (98%). `severity` agreed on fatal or not for 234 of 260 (90%, 86–93). In 22 of the 26 disagreements the report described an injury and police recorded a death, which fits a victim who died after the first report. Police records are a check, not ground truth: a York University study found that they undercount pedestrian and cyclist injuries.

## Key results

Crash-sentence rates by text source (`overall_by_text_source.csv`). Quoted text is scored separately and left out here. In newsroom text, 37% of crash sentences name no agent at all (agentless passive, intransitive or nominal).

| Measure | Newsroom (n = 1,726) | Police-matched (n = 114) |
|---|---|---|
| Passive with agent | 52% (49–55) | 30% (22–39) |
| Agentless passive | 11% (9–12) | 12% (6–19) |
| Active | 11% (9–12) | 31% (23–39) |
| Nominal ("the crash") | 23% (21–25) | 19% (11–27) |
| Intransitive | 3% (2–4) | 8% (3–14) |
| Driver as vehicle | 61% (58–63) | 35% (26–44) |
| Driver as person | 13% (11–15) | 18% (12–26) |
| Driver absent | 26% (24–28) | 46% (38–56) |
| Vehicle word shown hitting | 49% (47–52) | 28% (20–37) |
| Vehicle word, "it" or car make shown hitting | 52% (49–54) | 45% (36–54) |
| Driver shown hitting | 7% (6–9) | 12% (7–19) |
| Focus on pedestrian or cyclist | 63% (61–66) | 48% (40–57) |
| Pedestrian or cyclist as actor | 0.5% (0.2–0.9) | 1.8% (0–4.6) |
| "Accident" | 0.6% (0.2–1.2) | 0% |
- **Newsroom text vs police-matched text.** Sentences that closely restate a Toronto Police release use the active voice about three times as often as newsroom sentences (31% against 11%; the intervals do not overlap). They use a vehicle word as the hitter less often (28% against 49%). But they call the vehicle "it" or give its make more often, and counting those the intervals overlap (45% against 52%). So the gap may reflect how often police text gives the make. This sample doesn't show a difference in how often a driver is shown doing the hitting (12% against 7%, intervals overlap, 114 police sentences). Police-matched sentences come from 83 of the articles linked to a release, and those articles differ from unlinked ones (more fatal, more hit-and-run, more 2023; `matched_vs_unmatched.csv`), so this is a comparison within that subset.
- **Headlines vs body.** Headlines lean further toward the pedestrian or cyclist: 66% are passives with an agent (body 51%), 81% focus on the pedestrian or cyclist (body 62%), and 3% are active (body 12%). The intervals do not overlap (`headline_vs_body.csv`).
- **Initial reports vs follow-ups.** Follow-ups are more often active (26% vs 12%) and show a vehicle doing the hitting less often: 35% (30–40) against 51% (48–54) counting a vehicle word, "it" or a car's make, and 29% (24–34) against 48% (46–51) counting vehicle words only (`initial_vs_follow_up.csv`, `hitter_measures.csv`).
- **Fatal vs non-fatal.** Fatal crash sentences show a vehicle doing the hitting somewhat less often: 41% (37–46) against 51% (48–55) counting vehicle words only, and 45% (41–50.2) against 54% (50.8–57) counting "it" and car makes too. The intervals are separate on both measures, but by only 0.6 points on the broad one. Fatal crash sentences also focus on the victim less often (56% vs 65%) (`fatal_vs_nonfatal.csv`, `hitter_measures.csv`).
- **Driver mentioned anywhere in the article.** 81% of articles (78–83) mention a driver in newsroom or police-matched text. Split by `driver_exceptional`: 86% (81–91) when the driver fled, was impaired or was charged, and 79% (76–82) otherwise. The intervals overlap, so this corpus does not show the "rogue driver" gap that Fevyer & Aldred (2022) describe. Counting quoted text adds 0.6 points to the first and 1.3 to the second.
- **Outlets.** In the common window, 6 of 72 outlet comparisons have intervals that do not overlap (12 grammatical measures, three outlet pairs, body and headlines; `outlet_without_wire.csv`, `outlet_headlines.csv`). All six are CityNews against CTV. With 72 comparisons, a few gaps can arise by chance.
  - Four had separate intervals in all three versions of the tables (the original and both corrections). In body text, CityNews used nominal sentences less often (20%, 15–25, against 30%, 26–34). In headlines, CityNews named the vehicle more often (76%, 70–82, against 58%, 51–65), named the driver as a person less often (5%, 2–8, against 17%, 11–22), and left the driver unnamed more often (95%, 92–98, against 83%, 78–89). The last two largely mirror each other.
  - One changed between versions: the vehicle named in the impact clause of body text. It separated in the original tables (63%, 58–68, against 52%, 47–57), overlapped after the first correction (63%, 58–68, against 53%, 49–58), and separates again (63%, 58–67, against 52%, 47–56). This report does not treat it as a finding.
  - The sixth, "accident" in body text (CityNews 0 of 419 sentences, CTV 4 of 477), separates only because a bootstrap interval around zero is 0–0. A Wilson interval for 0 of 419 (0–0.9%) overlaps CTV's, so it is not read as a difference (D-108).
  - A comparison by who is shown hitting was added after the first correction's result was known, and is not one of the 72. CityNews showed a vehicle hitting more often: 55% (50–61) against 39% (35–44) counting a vehicle word, "it" or a car's make, and 52% (46–58) against 38% (33–43) counting vehicle words only (`hitter_measures.csv`).
  - Global overlaps both on every measure; it has only 31 articles in the window.
  - An earlier version of this report said every outlet interval overlapped, which was wrong (D-103).
- **Bill 212.** Within CityNews and within Global, pre- and post-cutoff intervals overlap on every grammatical measure (`bill212_pre_post_by_outlet.csv`). The comparison is descriptive.

**Pooled tables lean toward CityNews.** In every pooled table (text source, headline vs body, fatal vs non-fatal, initial vs follow-up, exceptional vs ordinary driver, article-level rates), CityNews supplies the most units: 48–49% of sentences and 48–49% of articles (`pooled_sample_shares.csv`). CTV supplies 26–30% and Global 22–25%. Each pooled table has a per-outlet breakdown of the same sample (`*_by_outlet.csv`). These breakdowns decompose the pooled figure; they are not outlet comparisons.

**Two article labels are not reported as findings.** The model behind `thematic_frame` (91% of articles) and `vru_conduct_any` (49%) scored poorly on the test set (see Evaluation), and both rates are far above the prior study. They are in the tables for completeness only. Neither rate can currently be reproduced: the model behind them was not saved, and one retraining did not match its labels (see the [second correction](corrections.md#second-correction-16-december-2026)). The 19 Toronto articles added by that correction have no label, so both rates are computed on 845 articles.

### "Accident" by year, 2019 to 2026

The corpus does not show a fall in "accident" for CityNews or for Global between 2019 and 2026 (`accident_by_year.csv`). In the body text of initial reports, with wire stories left out, no later year differs from 2019 for either outlet. The rule for reading the series was fixed before any rate before 2023 was computed (D-144).

Crash sentences in which "accident" names the crash:

| Year | CityNews | Global |
|---|---|---|
| 2019 | 1 of 224 (0.4%, 0.0–1.4) | 1 of 219 (0.5%, 0.0–1.4) |
| 2020 | 1 of 138 (0.7%, 0.0–2.3) | 0 of 117 (0%, Wilson 0–3.2) |
| 2021 | 2 of 170 (1.2%, 0.0–3.1) | 0 of 152 (0%, Wilson 0–2.5) |
| 2022 | 1 of 204 (0.5%, 0.0–1.5) | 2 of 288 (0.7%, 0.0–1.8) |
| 2023 | 1 of 258 (0.4%, 0.0–1.2) | 4 of 283 (1.4%, 0.0–4.0) |
| 2024 | 0 of 224 (0%, Wilson 0–1.7) | 1 of 100 (1.0%, 0.0–3.1) |
| 2025 | 0 of 242 (0%, Wilson 0–1.6) | 0 of 40 (0%, Wilson 0–8.8) |
| 2026 | 0 of 182 (0%, Wilson 0–2.1) | 1 of 28 (3.6%, 0.0–10.7) |

Intervals are 95% bootstrap intervals over articles. A bootstrap interval around zero has no width, so a zero cell shows its Wilson interval over sentences instead. Two cells differ only when both kinds of interval are disjoint. 2026 runs to October.

Quoted text is left out throughout. The history corpus has no police releases to match, so from 2023 on the cells pool newsroom and police-matched sentences to keep one unit across the years. In the main corpus as a whole, police-matched text never uses the word for the crash (0 of 114 crash sentences, `overall_by_text_source.csv`).

- **Sample.** 2019 to 2022 comes from a history corpus collected for this question with the main corpus's fetch rules (D-140). Every sitemap page was read, and every URL the fetch tiers select was fetched: 5,276 for CityNews and 9,689 for Global, with none failed or refused. The tiers skip crash-candidate URLs whose slug names no pedestrian, cyclist, crash or collision (1,220 and 368), as they do in the main corpus (D-32, D-38). Another 752 Global URLs were already in the main corpus, and 93 fell outside the window. Of the stored articles, 728 are in scope and 618 are initial reports (336 CityNews, 282 Global). 2023 on is the main corpus. `history_coverage.csv` gives the sample's make-up by year.
- **This is not evidence that there was no fall.** The slug filter that selects crash stories never matched "accident" alone, in either period (D-142). A story whose URL says "accident" and no crash word is missing from the series, so the series can only understate early use of the word. The pages were fetched in December 2026, so the text is each story's current version, and stories removed since publication are missing, unevenly by year.
- **Accident-only slugs.** A sensitivity check fetched those URLs for 2019 to 2022 into a separate database (D-156; `accident_slug_sensitivity.csv`, `accident_slug_counts.csv`). Of 821 URLs, 793 were fetched and stored, 28 Global URLs fell outside the window, and none failed. The crash and Toronto filters kept 5 of the 793 articles, 3 of them initial reports, all from 2021. Adding them changes two cells of the primary series: CityNews in 2021 goes from 2 of 170 sentences to 3 of 174 (1.7%, 0.0–4.0), and Global in 2021 from 0 of 152 to 1 of 154 (0.6%, 0.0–2.1). The 2019 cells do not change, and the reading is the same for both outlets: no later year differs from 2019. This sample is selected on the word being measured, in the early years only, so it is a sensitivity result and not a second series. The same kind of slug was counted, not fetched, for 2023 to 2026: 205 for CityNews, by the date in the URL, and 153 for Global, by sitemap position and last-modified date. For 2019 to 2022 the counts in the window are 448 and 345. These slugs are about accidents of every kind, so the counts are not rates of the word in crash coverage.
- **Other series.** Body text with wire stories, headlines and the two article-level measures give the same answer: no year differs from 2019 and is lower, for either outlet. With wire stories, CityNews has 5 of 237 sentences in 2019 (2.1%, 0.0–4.5); four of the five are in wire stories. Headlines use the word for the crash twice in eight years (CityNews in 2022, Global in 2023). The share of initial reports with the word anywhere in non-quoted body text is 3 of 109 for CityNews in 2019 (2.8%, 0.0–6.4) and 5 of 123 in 2025 (4.1%, 0.8–8.1); for Global it is 1 of 72 (1.4%, 0.0–4.2) and 3 of 18 (16.7%, 0.0–33.3).
- **Voice and who is shown hitting.** The same tables hold the five voice categories and the two hitter measures. None of the 14 comparisons of 2019 with 2025 differs on the primary series. Agentless passives: CityNews 16% (11–21) in 2019 and 9% (5–13) in 2025; Global 14% (10–19) and 18% (8–29). A vehicle shown hitting: CityNews 58% (51–65) and 52% (45–60); Global 38% (32–45) and 33% (18–48). Global's 2025 cell has 40 sentences from 17 articles.
- **Charge names.** The history corpus has 21 non-quoted sentences of in-scope initial reports that contain "accident". With a wire story counted once, the rules counted 11, excluded 6 as charge names (D-69, D-108), and did not treat the other 4 as crash sentences. An LLM annotator, not a human, read all 17 of the first two groups, given sections 1.1 and 2.5 of the codebook and the sentences only. One annotator read them and no agreement was measured. It agreed with all 6 exclusions (0 of 6 wrongly excluded, Wilson 0–39%). It called 1 of the 11 counted sentences a charge name (9%, Wilson 2–38%): a 2021 CityNews sentence naming a breath-sample charge that ends "after an accident resulting in bodily harm", a wording the charge-name patterns do not cover. Removing it lowers CityNews's 2021 count from 2 to 1 and does not change the reading. The rules were not changed (`eval/reports/history_accident_check.csv`).
- **Timing.** The rule names no year, so there is no date to set next to the Canadian Press entry against "accident". Parachute's report dates that entry to 2021, and it could not be confirmed from a Canadian Press source (D-145). The quarterly figure below is descriptive. Its dashed line marks 2021, the year Parachute's report gives for the entry, and plays no part in the reading rule. Its hollow dots are quarters with fewer than 10 articles: 1 of 32 for CityNews and 14 of 32 for Global. Nothing here is a claim about cause.

![Share of crash sentences by quarter for CityNews and Global: "accident" names the crash, agentless passive, and a vehicle shown hitting](../analysis/figures/accident_by_quarter.svg)

## Methods

See [method.md](method.md) for the full method. Points that affect how to read the results:

- **Test labels came from an LLM annotator** (a Claude Code subagent given only the codebook and the raw sentences), not a human. A second LLM annotator labeled 30 test sentences for Cohen's kappa, a measure of agreement. Accuracy figures therefore measure agreement with an LLM reading of the codebook.
- **Scope.** An article is in scope if a crash sentence names a pedestrian or cyclist (or a person who was struck), a motor vehicle appears, and the crash is in Toronto. During evaluation the annotators found US wire stories, car-only crashes, regional Global stories and wrong police-release links in the sample. The scope and linking rules were tightened (D-54, D-56, D-58), which cut the corpus from 1,671 to 942 articles. It grew to 979 after the 2026-11-21 collection added crash stories found under bike lane and transit URLs, and to 997 after the second correction. Eval rows that left scope were replaced by new random draws (D-55).
- **Police releases from the Wayback Machine.** The Toronto Police site blocks scripted access, so releases come from Wayback Machine copies, which hold about 42% of releases in the window. Archive copies were used for these public records but not for commercial outlets that block scripted access ([method.md](method.md)). A release links to an article only when both name the same two streets within the date window (D-56); 222 articles are linked.
- **Labels.** Grammatical labels come from dependency rules under codebook v1.10 (D-69, D-109, D-130), checked in CI by a suite of 312 constructed sentences. Two fuzzy labels come from a SetFit model trained on Snorkel labels, with thresholds tuned on the dev set (D-71).

## Evaluation

Test set: 240 sentences (100 crash, 100 context, 40 text-source), labeled by an LLM annotator. Crash rows were relabeled blind under codebook v1.1 (8 of 100 labels changed); v1.0 figures are in `metrics_summary_v10.csv`. Headline figures use the 160 random rows; the 80 disagreement rows (chosen where labeling functions disagreed) are reported separately. Crash-set figures cover the 52 random rows the annotator judged crash-describing. Full tables are in `eval/reports/metrics_summary.csv` and `metrics_per_class.csv`. "LF" means labeling function, one of the weak signals that feed the Snorkel label model.

| Label | System | Accuracy (random) | Macro-F1 (random) | Macro-F1 (disagreement) |
|---|---|---|---|---|
| voice | rules | 0.98 | 0.96 (0.75–1.00) | 0.99 |
| driver_reference | rules | 0.90 | 0.85 (0.71–0.96) | 0.52 |
| focus | rules | 0.85 | 0.57 (0.32–0.82) | 0.55 |
| text_source | rules + dev-tuned thresholds | 0.90 | 0.85 (0.66–0.97) | n/a |
| thematic_cue | lexicon LF | 0.93 | 0.78 | 0.56 |
| thematic_cue | Qwen LF | 0.93 | 0.81 | 0.80 |
| thematic_cue | Snorkel | 0.93 | 0.81 | 0.83 |
| thematic_cue | SetFit | 0.72 | 0.57 | 0.52 |
| vru_conduct_detail | Qwen LF | 0.98 | 0.83 | 0.39 |
| vru_conduct_detail | Snorkel | 0.98 | 0.83 | 0.32 |
| vru_conduct_detail | SetFit | 0.90 | 0.60 | 0.49 |
- **The grammatical rules hold up.** Voice is near the ceiling. Driver reference is good on random rows but weak on the disagreement rows, which are the hard cases by construction.
- **`vru_as_actor` and `accident_term` scored 0.99, which tells us little.** The random rows contain almost no positive cases of either label, so the score mostly shows the rules do not fire falsely.
- **The trained end model still trails for the two fuzzy labels.** The first SetFit model marked most rows positive for `vru_conduct_detail` (accuracy 0.27). A rework tuned on the dev set only (D-70, D-71) lifted SetFit for conduct detail to 0.60 macro-F1 on test and the Snorkel label model for `thematic_cue` from 0.57 to 0.81, level with Qwen alone. SetFit for `thematic_cue` fell from 0.70 to 0.57. Snorkel needs Qwen and NLI votes, which exist only for a pool of sentences, so SetFit is the only model that labels the whole corpus, and it is not good enough. The article-level `thematic_frame` and `vru_conduct_any` rates remain unreliable. Nothing was tuned on the test set.
- **NLI was a weak labeling function** for every grammatical label (voice macro-F1 0.15).
- **Second annotator.** Kappa was 1.0 on all five crash labels, over the 26 of 30 rows both annotators judged crash-describing (`agreement_kappa.csv`). Both annotators are instances of the same model reading the same codebook, so this shows the codebook gives consistent answers to that model. It does not show agreement between independent people.
- **Component check.** UD English EWT passive detection (clausal participles): P 0.92, R 0.80, F1 0.85 (`component_ud_passive.csv`). The PolNeAR quote check was skipped (no license, D-42).

## Comparison with prior studies

Ralph, Iacobucci, Thigpen & Goddard (2019) coded 200 US local news articles from February–March 2018 (100 pedestrian, 100 cyclist crashes) by hand. Their rates against this project's (newsroom text, 2023–2026, Toronto):

| Pattern | Ralph et al. 2019 | This project | Note |
|---|---|---|---|
| Crash sentences with no agent | one-third (p. 667) | 37% (agentless passive + intransitive + nominal) | Similar. This project splits the no-agent cases into three classes. |
| Object-based reference when driver or vehicle is mentioned | 81% (p. 667) | 83% (80–85) (vehicle ÷ vehicle + person; `vehicle_when_named.csv`) | Similar. |
| Driver not mentioned anywhere in the article | 27% (p. 667) | 19% | Lower here; this project counts police-matched text and any driver mention. |
| "A VRU was hit by a car" (passive, vehicle agent) | 40% of body sentences, 29% of titles (p. 667) | 52% passive with agent in body, 66% in headlines | Not the same unit: this project's figure includes passives with a person as agent. |
| "Accident" | 47% of body sentences, 11% of titles (p. 669) | 0.6% of crash sentences, 0.1% of headlines | Large gap, checked below. |
| Thematic elements | 16% of articles (p. 668) | 91% (not reliable) | See Evaluation. |
| Counterfactuals (victim conduct) | one-third of articles (p. 668) | 49% (not reliable) | See Evaluation. |
The thematic and conduct rates in the last two rows cannot currently be reproduced, and are computed on 845 articles (see "Two article labels are not reported as findings" above).

The "accident" gap was checked against the raw text before reporting it. Only 36 of 3,197 crash sentences contain the word at all, and only 72 of 997 articles use it anywhere. Most of those uses are charge names ("failing to remain at the scene of an accident", or "leaving the scene of an accident" after "charged with" or "wanted for"; excluded under D-69 and D-108) or "accident benefits". The low rate is in the text, not a rule failure. Ralph et al. measured the share of crash references that used "accident", so their denominator differs from this project's. The gap is too large for the denominator to explain. The sample years also differ: theirs is 2018, this one 2023–2026.

Fevyer & Aldred (2022) studied fatal-crash reporting in the London *Evening Standard*, 2012–2019. This project could not read the paper's text (the open copy returned HTTP 403), so no rate from it is compared here. Its "rogue driver" framing is the source of the `driver_exceptional` split above.

## Limitations

- **Dropped outlets.** Four planned outlets are not in the corpus:
  - Toronto Sun: Postmedia's terms ban scraping (D-19).
  - blogTO and Toronto Today: both block scripted access; their Wayback copies were not used (D-20, D-46).
  - CBC: its robots.txt could not be reached from the collection network, which is treated as no permission (D-33).

  Dropping the Toronto Sun removes the main right-leaning outlet in the planned set. The remaining outlets (CityNews, CTV, Global) are mainstream broadcasters' news sites, so outlet comparisons cover a narrower range of editorial positions than planned and cannot speak to differences across the political spectrum.
- **Uneven coverage.** CTV covers 2025 onward only. Global is national (a Toronto filter selects local crashes), and its in-scope count drops sharply after mid-2024. The drop comes from what Global published, not from collection (D-68): short routine items such as "Pedestrian seriously injured after being hit by vehicle in Toronto" almost stop after June 2024, while the share of Toronto URLs in each sitemap did not change. Only 31 Global articles fall in the common window, so Global's outlet intervals are wide.
- **LLM-annotated test set.** See Methods. The kappa of 1.0 is between two runs of the same model.
- **Fuzzy labels are not reliable corpus-wide.** Snorkel matches the Qwen labeling function, but SetFit, the only model that covers every sentence, still trails it, so the article-level thematic and conduct rates are not results.
- **Small test cells.** Several labels have few or no positive test cases (`vru_as_actor`, `accident_term`, random-row `vru_conduct_detail`), so their scores say little about recall.
- **Codebook gaps settled after the first scoring.** Codebook v1.1 (D-69) settles five cases the first annotators had to resolve by their own reading: charge names containing "accident", a bare "man" or "woman" who was struck, general statements about crashes, emergency vehicles at the scene, and separate car-only collisions. The rules were changed to match and the test and dev crash rows were relabeled blind. The revision came after the first test scores were seen. It changed 8 test labels and moved no headline rate by more than a point, but readers should know the order.
- **Release linking.** Linking requires two shared street names, which misses some correct links. Some linked releases are update or arrest notices rather than the first release about the crash. Release text stored from Wayback includes page navigation, which may dilute character-overlap scores.
- **Police-matched subset.** Linked articles are more often fatal and hit-and-run than unlinked ones, so police-vs-newsroom differences apply to that subset.

## Suggested rewrites

The local article viewer and `python -m nlp.rewrite --article <id>` offer suggestions for crash sentences, after the Road Collision Reporting Guidelines (Laker & Active Travel Academy, 2021). They are suggestions, not measured results, and quoted sentences get none. Where the parse allows a safe mechanical change, the suggestion includes a rewrite: "a pedestrian was struck by a vehicle" becomes "the driver of a vehicle struck a pedestrian". No language model is used (D-98).

On a sample of 40 rewrites from unseen non-quoted corpus sentences, 38 read as grammatical and kept the meaning; the two failures left a "before coming to rest" clause attached to the driver. That judgment came from Claude Code, not a human reader. Rewrites assume a driver, which fits nearly every pedestrian or cyclist crash in this corpus but should be checked against the facts before use.

## Comparison corpora

Three comparisons sit outside the main results, in their own databases (codebook §10, D-99 to D-101). All rates are rule labels on non-quoted body sentences of initial reports whose headline is a crash sentence, with 95% article-cluster bootstrap intervals. Police matching exists only for Toronto, so this measure pools newsroom and police-matched text and is not the newsroom rate above. The rules were tuned on Toronto English text and not retuned for the other corpora.

Share of crash sentences with no driver named (`driver_reference` is `vehicle` or `absent`):

| Group | Driver not named | Vehicle named instead | Nominal voice | Articles |
|---|---|---|---|---|
| Toronto mainstream (CityNews, CTV, Global) | 87% (85–89) | 61% (59–63) | 22% (20–24) | 765 |
| Canadian Cycling Magazine (Toronto) | 59% (44–72) | 18% (0–32) | 44% (29–57) | 13 |
| Vancouver (English) | 74% (68–79) | 37% (31–43) | 35% (29–41) | 105 |
| Montreal (English) | 85% (81–88) | 58% (53–63) | 32% (27–37) | 190 |
| Montreal (French, Radio-Canada) | 78% (68–86) | 51% (38–63) | 38% (25–53) | 31 |
**Cycling and urbanist outlets.** Canadian Cycling Magazine's Toronto crash reports named the driver more often than the mainstream outlets did: the driver was absent from 59% of its crash sentences against 87%. That rests on 13 articles. Spacing and The Local ran no crash reports in the window; their crash mentions were in opinion and policy pieces. On bike lanes, the urbanist outlets stated positions in their own voice where the mainstream outlets did not. Among annotated sentences naming bike infrastructure, 46% (30–63) of Spacing's and 6% (4–10) of Cycling Magazine's carry the outlet's own position, against 1% (0–1) for the Toronto mainstream outlets (D-85, D-87). Opposition to bike lanes appeared at a similar rate in Cycling Magazine (19%, 14–25) and the mainstream outlets (18%, 15–22). The urbanist sentences were labeled by LLM annotators with no second annotator; Cycling Magazine's 1,156 sentences were sampled down to 300.

**Comparison cities.** Vancouver coverage named the driver more often than Toronto coverage (driver absent in 74% against 87%; intervals do not overlap) and showed a vehicle doing the hitting less often (31%, 25–38, against 54%, 51–57, counting a vehicle word, "it" or a car's make). Montreal English coverage was close to Toronto's on the measures in the table above. By who is shown hitting (`hitter_measures.csv`; vehicle words only, then with "it" and car makes): Toronto 51% (48–53) and 54% (51–57); Montreal (English) 41% (35–46) and 43% (38–48); Vancouver 27% (21–33) and 31% (25–38). The French rules have no hitter yet. The rules were tuned on Toronto text, so differences between the other cities are not reported as findings. In all three other groups, more crash sentences were nominal ("a collision involving a pedestrian") than in Toronto. These are differences in what the rules measure; they were not checked by hand in the other cities.

**French.** Radio-Canada was the only French outlet that could be collected (La Presse blocks scripted access; see [sources.md](sources.md)). The French rules were scored on 80 annotated test sentences: crash detection precision 0.72 (0.60–0.82) and recall 0.95 (0.85–0.99); on sentences both the rules and the annotator call crash sentences, voice agreed on 0.95, driver reference 0.90 and focus 0.74 (n = 42). A second annotator agreed on all 30 shared sentences, but both are LLM annotators working from one codebook, which is a weak check. "Accident" is the standard Quebec French word for a road crash, so its rate is not compared across languages.

## Bike lane and transit coverage

Positions on bike lanes and transit in Toronto news almost always belong to sources, not to the outlets: of 511 annotated sentences that state a position, 7 state it as the outlet's own claim (1.4%). These rates come from sentences labeled by an LLM annotator, not a human, and the full results and limitations are in [bike-lanes-transit.md](bike-lanes-transit.md).

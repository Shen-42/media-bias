# Corrections

This file records the two corrections made to the study's published figures, with the old figures, the new ones and the reasons.

## Summary

The main figure is the share of crash sentences that don't show a driver doing the hitting, in Toronto body text of initial reports, outside quotation marks.

| Version | Main figure |
|---|---|
| Published | 87.1% (85.6–88.8) |
| First correction | 93.9% (92.7–95.1) |
| Second correction | 92.3% (91.0–93.5) |

- **First correction.** The count used a label that records whether a driver word appears, not who is shown hitting. Fixing that gave 90.9%. A stricter definition, under which "a man struck her" does not show a driver, gave 93.9%.
- **Second correction.** Three rule errors were fixed: joined verbs ("struck and killed"), an article filter that dropped crashes worded "struck by the driver of…", and people described as driving who were not counted as drivers. Toronto articles went from 979 to 997.
- The thematic and conduct rates cannot currently be reproduced.
- Version 0.4.0 and later of the browser extension use the corrected rules.

Every annotator mentioned below is an LLM annotator, not a human.

## First correction, 15 December 2026

**Superseded in part.** The second correction of 16 December 2026 changed several figures given below, including the main figure (now 92.3%) and the CityNews and CTV comparison on naming a vehicle in body text. Apart from the sentence about the browser extension, this note is as it was first published. See the [second correction](#second-correction-16-december-2026).

This is the full correction to `docs/writeup.md` (codebook v1.8, D-109). Intervals are 95% bootstrap intervals over articles. Every annotator mentioned here is an LLM annotator, not a human.

**The main count.** The share of crash sentences that do not show a driver doing the hitting (Toronto body text, initial reports, outside quotation marks) was published as 87.1%. It changes in two steps, and they are different kinds of change.

| Step | Rate | Sentences |
|---|---|---|
| Published | 87.1% (85.6–88.8) | 1,796 |
| After the correction, with any person shown hitting still counted as a driver | 90.9% (89.6–92.4) | 1,794 |
| After the change of definition: only drivers count | 93.9% (92.7–95.1) | 1,794 |

*The correction (87.1% to 90.9%).* The count was meant to find sentences where no driver is shown as the one who hit. It was computed from `driver_reference`, which records whether a driver or vehicle word appears in the impact clause, not who is shown hitting. The count now uses a new attribute, `hitter` (codebook §3.2). The fixes, with the number of sentences each moved in this set:

1. "It", a car named by its make ("the Volvo struck him"), a train or an object shown hitting was counted as a driver, because the rules found no vehicle word: 65 sentences.
2. A vehicle word shown hitting, but outside the words the old label checked: 13 sentences.
3. A driver or person shown hitting was counted as *not* showing a driver, because a vehicle word was also in the clause: 10 sentences (8 drivers, 2 persons).
4. "Struck and killed by a bus": the rules missed the agent after the second verb and labeled the sentence as having no agent. 20 sentences moved from agentless passive to passive with agent. They were counted before and after.
5. "Semi" and "U-Haul" were not vehicle words.

   Fixes 4 and 5 are the only ones that change the published labels (`voice` and `driver_reference`). On their own, with the old count, they leave the rate at 87.1% (`v17_count` in `analysis/tables/hitter_measures.csv`). The move to 90.9% comes from fixes 1 to 3, 6 and 7: counting by who is shown hitting. That is a correction and not a new definition, because the old count contradicted its own definition ("no human driver is presented as the one who acted").
6. "He", "she" or "they" after a driver noun in the same sentence now counts as that driver. A relative pronoun ("the vehicle that struck") now counts as the noun it refers to.
7. Two sentences where the rules cannot tell who is shown hitting are left out of the total.

*The change of definition (90.9% to 93.9%).* A sentence now counts as showing a driver only when the hitter is called a driver or is described as driving. "A man struck her" no longer counts: 53 sentences. The change was made so that the count says only what the sentence says. A reader of "a man struck her" is not told that the man was driving. An LLM annotator, not a human, read 80 sentences with a person shown hitting and judged 59 of them to be drivers, so 93.9% is the strict reading. Those 80 came from all 3,123 in-scope crash sentences, not only from the 53 sentences here, and the check was done before the final rules for pronouns and for bike and scooter riders. The 90.9% figure is reported beside it, and comparisons with earlier studies use 90.9%, because those studies contrast people with objects.

**Police-matched text.** The count for sentences that restate a police release went from 65.2% to 85.7% (78.6–91.9) after the correction and to 91.1% (85.5–96.0) after the change of definition. 43 of the 112 police-matched sentences changed row. An LLM annotator, not a human, read all 43 and agreed with the rules on 39. It disputed 4. Only one of the 4 disputes is about whether the sentence is counted; with the annotator's readings the rate is 90.2%. If all four were wrong and none were counted, it would be 87.5%.

**Findings that change.** Several statements said "the vehicle is the agent" or "named as the striker" but were measured with `driver_reference`. They are now measured two ways: a vehicle word shown hitting (narrow), and a vehicle word, "it" or a car's make shown hitting (broad).

The broad measure uses a fixed list of makes and models (`analysis/hitter_measures.py`). The list was written by hand: makes and models commonly sold in Canada, plus those seen in the hitter phrases of the Toronto and comparison-city sentences. A make that is not on the list is missed. The phrases the list did not match in the sets below were read, and none was a make. A few name a vehicle some other way ("a vehile", "one of two vehicles", "a snowplow") and are not counted. The list is used only for this measure, not in the labeling rules or the extension. All figures in the table are in `analysis/tables/hitter_measures.csv`.

| Comparison | Published | Narrow | Broad | Reading |
|---|---|---|---|---|
| Police-matched against newsroom | 35% against 60%, separate | 29% (19–38) against 50% (47–53), separate | 46% (36–55) against 52% (49–55), overlap | Holds only on the narrow measure. It may reflect how often police text gives the make or says "it". |
| CityNews against CTV, body text | 63% (58–68) against 52% (47–57), separate | 51% (46–57) against 39% (34–45), separate | 55% (49–60) against 41% (36–46), separate | On the published measure the intervals now overlap: 63% (58–68) against 53% (49–58). The hitter comparison was added after that result was known. |
| Follow-ups against initial reports | 33% against 58% | 28% (23–34) against 48% (45–51), separate | 34% (28–40) against 51% (49–54), separate | Holds on both. |
| Fatal against non-fatal | 52% against 61% | 42% (37–46) against 51% (48–54), separate | 46% (41–50.5) against 54% (50.6–57) | Separate on both measures, but by only 0.1 points on the broad one. |
| Vancouver against Toronto | 38% against 60% | 29% (22–35) against 51% (48–54), separate | 32% (25–39) against 54% (51–57), separate | Holds on both. |
| Montreal (English) against Toronto | 58% against 60%, overlap | 40% (35–46) against 51% (48–54), separate | 43% (38–48) against 54% (51–57), separate | Separate on both hitter measures, not on the published one. Added after the results were known. The rules were tuned on Toronto text. |

Of the 72 outlet comparisons in the original set, 5 now have intervals that do not overlap; it was 6. The hitter comparisons are not part of that set.

Police-matched sentences still use the active voice about three times as often as newsroom sentences (30% against 11%).

**Other rates** moved by about one point. Newsroom passives with an agent: 51% to 52%. No agent: 39% to 38%. Driver as vehicle: 60% to 61%. Headline passives with an agent: 65% to 66%. Random test rows scored the same as before on every label. On the disagreement rows, voice went from 0.906 to 0.938 and driver reference from 0.531 to 0.562. All test labels came from an LLM annotator.

**The browser extension.** Version 0.4.0 and later use the corrected rules. Earlier versions used the old rules and the old Toronto rate (87%).

Tables and figures in this report use the corrected labels. The previous version is in the repository history (commit `18ffff3`).

## Second correction, 16 December 2026

Applied on 16 December 2026 (codebook v1.10; D-116 to D-119, D-125, D-130, D-132, D-134). It follows the [first correction](#first-correction-15-december-2026) and replaces the figures given there where the two differ. The databases were backed up and rerun. Every annotator mentioned here is an LLM annotator, not a human.

**In short.** The main figure is 92.3% (91.0–93.5), not 93.9%. Counting any person shown hitting as a driver, it is 90.4%, not 90.9%. The CityNews and CTV comparison on naming a vehicle in body text separates again. It has changed with each correction, so this report does not treat it as a finding. The same comparison in headlines held in all three versions. The rates for thematic framing and for pedestrian or cyclist conduct cannot currently be reproduced (see "The conduct and thematic labels").

**What was wrong.** Three errors, all found while checking the browser extension against the study's articles.

1. *Joined verbs.* In "A driver struck and killed a pedestrian" the parser attaches "a pedestrian" to "killed". The rules looked for the struck party on "struck" only, so the sentence was labeled `intransitive` with no hitter, or `agentless_passive` when the subject was a person. The rules now read the struck party and the by-phrase from a verb joined to the impact verb when it says what the collision did (kill, injure, hurt, wound, drag, pin, knock, throw, crush, trap, or another impact verb). The struck party read this way gives the hitter and the voice only. It never decides whether a sentence is a crash sentence, so this fix adds and removes no sentence (D-118).
2. *The article filter.* An article whose crash sentences name no pedestrian or cyclist, only a person who was struck, was kept unless a crash sentence had a cue that the person was in a vehicle ("driver of", "his car", "passenger" and others). The cue was matched anywhere in the sentence. So "A man was struck by the driver of a pickup truck" excluded its article, because of the words that name the driver as the one hitting. The filter excluded articles for the wording the study measures. Two smaller errors sat in the same rule: "another car" matched "her car", and "his vehicle was struck" had no cue.

3. *Who is shown hitting.* `hitter` read only the phrase that does the hitting. "A man was driving an SUV when he struck a woman" was labeled `person`, although the sentence says he was driving. The rules now read what the same sentence says the one hitting was doing: driving makes a `driver`, riding a bicycle, e-bike or e-scooter makes the pedestrian or cyclist the one acting, and a motorcycle rider stays a `person` and is no longer read as a cyclist. "The driver's side of the truck" is the truck. "Someone" is a `person`, not `unclear`. Ten general vehicle words were added (robotaxi, tractor, ATV, UTV, snowmobile, moped, motorbike, minibus, side-by-side, dirt bike). The causes came from a check of the extension's rows on sentences that are not study dev or test rows (D-130).

**The main count.** The share of crash sentences that do not show a driver doing the hitting (Toronto body text, initial reports, outside quotation marks):

| Step | Rate | Sentences |
|---|---|---|
| After the first correction | 93.9% (92.7–95.1) | 1,794 |
| Joined verbs only | 93.9% (92.7–95.1) | 1,794 |
| Article filter only | 93.3% (92.0–94.5) | 1,838 |
| Joined verbs and article filter | 93.3% (92.0–94.5) | 1,838 |
| All three | 92.3% (91.0–93.5) | 1,838 |

The third fix moves 19 sentences of the main count from `person` to `driver`: each says in its own words that the person hitting was driving. The corrected rate, 92.3%, is below the interval published after the first correction (92.7–95.1). A blind annotator read the 19 sentences, mixed with 19 other sentences in which a person is shown hitting, and judged all 19 to say that the person hitting was driving. It judged 2 of the 19 others the same way, so the rule still misses some.

With any person shown hitting counted as a driver, the rate goes from 90.9% (89.6–92.4) to 90.4% (88.9–91.8); the third fix barely moves this measure, because it already counted those people as drivers. Headlines go from 94.7% (92.8–96.1) to 94.2% (92.4–95.8) on the main definition. Newsroom text goes from 94.0% (92.9–95.3) to 92.6% (91.3–93.9).

**Articles and sentences.** In the main corpus the filter change adds 35 crash articles (19 in Toronto) and removes 7 (1 in Toronto). The new vehicle words add 76 crash sentences across the corpus, none of them in the main count, and move one more article in and one out of the crash set outside Toronto. Toronto crash articles go from 979 to 997. The 19 new Toronto articles hold 78 crash sentences, 46 of them in the main count. A fresh annotator who saw only each article's title and opening text judged 18 of the 19 to be pedestrian or cyclist crashes (33 of the 35). The one that is not: a man struck by a gas hose that a car tore off. The 7 removed articles all describe a person whose own vehicle was struck.

Joined verbs change `voice` on 18 Toronto sentences in scope: 16 from `intransitive` to `active` and 2 from `agentless_passive` to `active`. Their hitters are a vehicle (10), a driver (3), a person (2), something else (2) and unclear (1).

**Police-matched text.** 87.7% (81.2–93.3) of 114 sentences, from 91.1% (85.5–96.0) of 112. Police matching and coreference were run on the new articles. Four new Toronto articles are linked to a police release.

**The conduct and thematic labels.** `vru_conduct_detail` and `thematic_cue`, and the article rates built on them (`vru_conduct_any`, `thematic_frame`), come from a trained model.

- The model was never saved. The first labeling run trained it in memory and kept only its labels.
- It was retrained once, from the stored training scores and with the recorded training sets. The retrained model agreed with the stored conduct labels on only 59.8% of 9,718 sentences (it said yes on 62.7%, against 22.6% stored), and with the stored thematic labels on 94.7% (32.0% against 26.7%).
- The cause is not known. So the two published rates cannot currently be reproduced. Finding the cause is separate work (D-134).
- The stored labels are kept and the retrained model is not used. The 19 Toronto articles this correction adds have neither label, and the 5 added in the comparison cities have neither.

On the articles that have the labels, thematic frame is 90.7% (88.5–92.5) of 845 and pedestrian or cyclist conduct 48.8% (45.3–52.0) of 845, against 90.7% and 48.7% of 846 before. The driver is mentioned in 80.7% (77.9–83.4) of 861 articles, from 80.4% (77.7–83.1) of 846.

**Comparisons that change.** Across all tables, 21 pairs of intervals change between overlapping and separate. Of the 72 outlet comparisons, 6 now have intervals that do not overlap, up from 5.

| Comparison | After the first correction | After all three fixes |
|---|---|---|
| CityNews vs CTV, vehicle named in the impact clause, body text | 63% (58–68) vs 53% (49–58), overlap | 63% (58–67) vs 52% (47–56), separate |
| CityNews vs CTV, no driver named (`driver_reference`), body text, initial reports | 88.4% (85.8–90.9) vs 82.5% (78.7–86.5), overlap | 88.0% (85.5–90.3) vs 80.7% (77.0–84.3), separate |
| CityNews vs CTV, a driver or person shown hitting | 8.7% (6.1–11.5) vs 13.4% (10.0–16.8), overlap | 8.8% (6.0–11.6) vs 15.1% (11.8–18.8), separate |
| CTV vs Global, no driver named, 2025 | 79.6% (74.1–85.3) vs 92.7% (83.3–100), overlap | 76.9% (70.9–83.0) vs 92.7% (83.3–100), separate |
| CTV vs Global, articles with pedestrian or cyclist conduct | 40.8% (34.5–47.5) vs 54.1% (46.9–60.8), overlap | 40.9% (34.6–46.4) vs 54.1% (46.9–60.8), separate |
| Follow-ups vs initial reports, a driver shown hitting | 10.7% (7.0–14.0) vs 6.1% (4.9–7.3), overlap | 14.2% (10.4–18.2) vs 7.7% (6.5–9.0), separate |
| Toronto vs Vancouver, intransitive voice | 3.1% (2.2–4.0) vs 7.9% (4.9–11.5), separate | 2.9% (2.0–3.8) vs 4.0% (1.8–6.6), overlap |
| Toronto vs Vancouver, a driver or person shown hitting | 8.5% (7.0–9.9) vs 12.9% (8.8–17.3), overlap | 9.0% (7.7–10.5) vs 17.0% (12.3–21.9), separate |
| Toronto vs Vancouver, the v1.7 count | 87.5% (85.9–89.3) vs 82.5% (78.0–87.1), overlap | 86.8% (85.2–88.4) vs 78.1% (73.3–82.9), separate |
| Montreal (English) vs Vancouver, the word "accident" | 3.8% (1.8–6.2) vs 0.8% (0.0–1.9), overlap | 3.8% (1.9–6.0) vs 0.7% (0.0–1.8), separate |
| Toronto vs Montreal (French), no driver named | 88.0% (86.2–89.6) vs 77.9% (68.4–86.1), separate | 87.2% (85.5–88.8) vs 77.9% (68.4–86.1), overlap |
| Toronto mainstream vs Canadian Cycling Magazine, intransitive voice | 3.1% (2.2–4.0) vs 13.1% (4.1–23.4), separate | 2.9% (2.0–3.8) vs 11.5% (2.0–20.9), overlap |
| CityNews vs Global before Bill 212, pedestrian or cyclist as actor | 1.1% (0.2–2.2) vs 0.0%, separate | 0.9% (0.0–2.1) vs 0.0%, overlap |

The CTV vs Global conduct row moves only because one CTV article left scope; the label itself was not recomputed. The table covers 16 of the 21. The other 5 are the same CityNews vs CTV and CTV vs Global differences in other cuts of the same sentences (non-fatal crashes, and the share naming a person, which mirrors "no driver named").

Of the 72 outlet comparisons, the vehicle named in body text is the only one whose result changed between versions. It separated in the original tables (63% (58–68) against 52% (47–57)), overlapped after the first correction, and separates again now by about one point (58–67 against 47–56). This report does not treat it as a finding. The same caution applies to the rows above that are not among the 72 and separate only now (no driver named in initial reports, and a driver or person shown hitting). Four of the 72 had separate intervals in all three versions, all CityNews against CTV: nominal sentences in body text (now 20% (15–25) against 30% (26–34)) and, in headlines, the vehicle named (76% (70–82) against 58% (51–65)), the driver named as a person (5% (2–8) against 17% (11–22)) and the driver left unnamed (95% (92–98) against 83% (78–89)). A fifth, "accident" in body text, also separated in all three, but only because a bootstrap interval around zero uses is 0–0. With 72 comparisons, a few gaps can arise by chance.

**Police records.** The set of initial reports changed, so the match with police collision records was rebuilt: 175 of 661 recorded collisions have a linked article (26.5%), from 173 (26.2%).

**Not changed.** `voice` changes on the same 18 Toronto sentences as with the first two fixes; the third fix changes no `voice` label in scope and one `vru_as_actor` label (a motorcycle rider). Test-set metrics on the random rows and all dev-set metrics are the same before and after. On the test set's disagreement rows, `voice` accuracy goes from 0.938 to 0.969.

**Still excluded.** A cue in a sentence with no impact verb still counts ("The driver of the vehicle remained at the scene of the collision"), because the grammar of that sentence does not say whose vehicle it is. 97 articles in the main corpus are still excluded by a cue. The annotator judged 49 of them pedestrian or cyclist crashes, 9 of them in Toronto. This is a known limit (D-119). The 9 Toronto articles hold 28 body crash sentences outside quotation marks, and 27 of them do not show a driver hitting. With them included the main count would be 92.3% (1,723 of 1,866 sentences), the same as without them (1,696 of 1,838). That figure treats all 9 as initial reports and has no interval.

**Known limit of the joined-verb rule.** "A car struck and knocked down a pole" and "A truck struck and killed a deer" stay crash sentences, because the rule that drops a collision with an object reads only the impact verb's own object (D-118). "A car struck a pole" is dropped.

**Known limits of the hitter rule.** "He", "she" or "they" is taken to be the earlier person in the sentence who was driving or riding; with two people in one sentence that can be wrong. "The SUV was heading south when it struck a cyclist" stays `other`, because "it" is not resolved (codebook 3.2). The study has 15 crash sentences in which a bare person is shown hitting during an arrest, an assault or a fight with no vehicle in the sentence (4 in Toronto crash articles, 2 in the main count). The extension now drops such sentences; the study's scope is unchanged (D-131).

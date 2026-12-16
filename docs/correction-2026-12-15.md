# Correction, 15 December 2026

**Superseded in part.** The second correction of 16 December 2026 changed several figures given below, including the main figure (now 92.3%) and the CityNews and CTV comparison on naming a vehicle in body text. This note is kept as it was written. See `docs/correction-2026-12-16.md`.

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

*The change of definition (90.9% to 93.9%).* A sentence now counts as showing a driver only when the hitter is called a driver or is described as driving. "A man struck her" no longer counts: 53 sentences. The author made this change so that the count says only what the sentence says. A reader of "a man struck her" is not told that the man was driving. An LLM annotator, not a human, read 80 sentences with a person shown hitting and judged 59 of them to be drivers, so 93.9% is the strict reading. Those 80 came from all 3,123 in-scope crash sentences, not only from the 53 sentences here, and the check was done before the final rules for pronouns and for bike and scooter riders. The 90.9% figure is reported beside it, and comparisons with earlier studies use 90.9%, because those studies contrast people with objects.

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

**The browser extension.** The version now on the Chrome Web Store still uses the old rules and the old Toronto rate (87%) until its next update.

Tables and figures in this report use the corrected labels. The previous version is in the repository history (commit `18ffff3`).

# Second correction, 16 December 2026

Applied on 16 December 2026 (codebook v1.10; D-116 to D-119, D-125, D-130, D-132, D-134). It follows the first correction (`docs/correction-2026-12-15.md`) and replaces the figures given there where the two differ. The databases were backed up, rerun, and matched the dry run with no differences. Every annotator mentioned here is an LLM annotator, not a human.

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

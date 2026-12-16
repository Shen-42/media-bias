# DRAFT, not applied: second correction, to be added to `docs/correction-2026-12-15.md`

Status: dry run on database copies, 16 December 2026 (codebook v1.9, D-116 to D-119, D-125). The published tables are unchanged. Figures marked † are incomplete until police matching, coreference and the model labels have been run on the newly included articles. That run is stopped: the trained model for `thematic_frame` and `vru_conduct_detail` was never saved to disk, so it cannot be applied to the new articles as it was (D-125). Every annotator mentioned here is an LLM annotator, not a human.

**What was wrong.** Two errors, both found while checking the browser extension against the study's articles.

1. *Joined verbs.* In "A driver struck and killed a pedestrian" the parser attaches "a pedestrian" to "killed". The rules looked for the struck party on "struck" only, so the sentence was labeled `intransitive` with no hitter, or `agentless_passive` when the subject was a person. The rules now read the struck party and the by-phrase from a verb joined to the impact verb when it says what the collision did (kill, injure, hurt, wound, drag, pin, knock, throw, crush, trap, or another impact verb). The struck party read this way gives the hitter and the voice only. It never decides whether a sentence is a crash sentence, so this fix adds and removes no sentence (D-118).
2. *The article filter.* An article whose crash sentences name no pedestrian or cyclist, only a person who was struck, was kept unless a crash sentence had a cue that the person was in a vehicle ("driver of", "his car", "passenger" and others). The cue was matched anywhere in the sentence. So "A man was struck by the driver of a pickup truck" excluded its article, because of the words that name the driver as the one hitting. The filter excluded articles for the wording the study measures. Two smaller errors sat in the same rule: "another car" matched "her car", and "his vehicle was struck" had no cue.

**The main count.** The share of crash sentences that do not show a driver doing the hitting (Toronto body text, initial reports, outside quotation marks):

| Step | Rate | Sentences |
|---|---|---|
| After the first correction | 93.9% (92.7–95.1) | 1,794 |
| Joined verbs only | 93.9% (92.7–95.1) | 1,794 |
| Article filter only | 93.3% (92.0–94.5) | 1,838 |
| Both | 93.3% (92.0–94.5) | 1,838 |

With any person shown hitting counted as a driver, the rate goes from 90.9% (89.6–92.4) to 90.3% (88.8–91.6). Headlines go from 94.7% (92.8–96.1) to 94.2% (92.4–95.8) on the main definition.

**Articles and sentences.** In the main corpus the filter change adds 35 crash articles (19 in Toronto) and removes 7 (1 in Toronto). Toronto crash articles go from 979 to 997. The 19 new Toronto articles hold 78 crash sentences, 46 of them in the main count. A fresh annotator who saw only each article's title and opening text judged 18 of the 19 to be pedestrian or cyclist crashes (33 of the 35). The one that is not: a man struck by a gas hose that a car tore off. The 7 removed articles all describe a person whose own vehicle was struck.

Joined verbs change `voice` on 18 Toronto sentences in scope: 16 from `intransitive` to `active` and 2 from `agentless_passive` to `active`. Their hitters are a vehicle (10), a driver (3), a person (2), something else (2) and unclear (1).

**Police-matched text.** † Unchanged at 91.1% (85.5–96.0) of 112 sentences, because the new articles have no similarity scores yet. Four new Toronto articles are linked to a police release. They hold 7 sentences that could become police-matched; 3 of the 7 show a driver hitting. If all 7 matched, the rate would be 89.1%.

**Comparisons that change.** Of the 72 outlet comparisons, 6 now have intervals that do not overlap, up from 5.

| Comparison | After the first correction | After both fixes |
|---|---|---|
| CityNews vs CTV, vehicle named in the impact clause, body text | 63% (58–68) vs 53% (49–58), overlap | 63% (58–67) vs 52% (47–56), separate |
| CityNews vs CTV, a driver shown hitting, body text | 6.0% (3.8–8.2) vs 10.6% (7.7–13.5), overlap | 6.5% (4.3–8.6) vs 12.0% (9.0–15.2), separate |
| Follow-ups vs initial reports, a driver shown hitting | 10.7% (7.0–14.0) vs 6.1% (4.9–7.3), overlap | 12.2% (8.6–16.0) vs 6.7% (5.5–8.0), separate |
| Toronto vs Vancouver, intransitive voice | 3.1% (2.2–4.0) vs 7.9% (4.9–11.5), separate | 2.9% (2.0–3.8) vs 4.0% (1.8–6.6), overlap |
| Toronto vs Vancouver, a driver or person shown hitting | 8.5% (7.0–9.9) vs 12.9% (8.8–17.3), overlap | 9.2% (7.8–10.7) vs 17.0% (12.3–21.9), separate |
| Montreal (English) vs Vancouver, a driver shown hitting | 8.6% (6.1–11.5) vs 12.2% (8.3–16.1), overlap | 8.5% (6.0–11.2) vs 16.3% (11.7–21.0), separate |
| Toronto vs Montreal (French), no driver named (`driver_reference`) | 88.0% (86.2–89.6) vs 77.9% (68.4–86.1), separate | 87.2% (85.4–88.8) vs 77.9% (68.4–86.1), overlap |
| Toronto mainstream vs Canadian Cycling Magazine, intransitive voice | 3.1% (2.2–4.0) vs 13.1% (4.1–23.4), separate | 2.9% (2.0–3.8) vs 11.5% (2.0–20.9), overlap |

CityNews against CTV is not a firm finding. Whether their intervals overlap depends on small rule changes: the first correction said the vehicle difference no longer held on `driver_reference`, and after these two fixes the intervals separate again, by about one point (58–67 against 47–56). The same holds for the share showing a driver hitting. The write-up will describe both as differences that come and go with the rules.

**Not changed.** Newsroom voice shares move by less than half a point (passive with agent 51.8% to 52.0%, active 10.7% to 11.1%, intransitive 3.5% to 3.2%). Test-set metrics on the random rows and all dev-set metrics are the same before and after. On the test set's disagreement rows, `voice` accuracy goes from 0.938 to 0.969.

**Still excluded.** A cue in a sentence with no impact verb still counts ("The driver of the vehicle remained at the scene of the collision"), because the grammar of that sentence does not say whose vehicle it is. 97 articles in the main corpus are still excluded by a cue. The annotator judged 49 of them pedestrian or cyclist crashes, 9 of them in Toronto. This is a known limit (D-119). The 9 Toronto articles hold 28 body crash sentences outside quotation marks, and 27 of them do not show a driver hitting. With them included the main count would be 93.4% (1,742 of 1,866 sentences). That figure treats all 9 as initial reports and has no interval.

**Known limit of the joined-verb rule.** "A car struck and knocked down a pole" and "A truck struck and killed a deer" stay crash sentences, because the rule that drops a collision with an object reads only the impact verb's own object (D-118). "A car struck a pole" is dropped.

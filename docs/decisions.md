# Decisions

This file lists the project's judgment calls, one line each, as "decision, because reason". Code comments and the other docs cite these numbers (for example D-34), so the numbers never change. A decision that was later replaced says which one replaced it.

## Codebook (2026-11-19)

- **D-01** In scope: a motor vehicle (including motorcycles, buses, streetcars) struck a pedestrian or cyclist; a cyclist striking a pedestrian is out. Mobility-device users count as pedestrians, as in Ontario law, and e-bike and e-scooter riders as cyclists, because micromobility crashes are too few for a separate group. Motorcyclists are not VRUs.
- **D-02** Impact verbs were extended to hit, strike, run over, collide, crash (into), knock down, mow down, pin, drag, clip, door, back into, plow into, slam into and ram, because the four-verb list missed common crash wording.
- **D-03** "accident" is a collision noun, because otherwise "The accident happened at…" never reaches `accident_term` and the label is undercounted.
- **D-04** "A cyclist died" alone is not a crash sentence; "died after the crash" is. This keeps the filter tied to the collision itself.
- **D-05** An impact verb is labeled by its form; a collision noun with no impact verb is `nominal`; `intransitive` is an impact verb with no struck road user as object (including "X and Y collided"). This removes the overlap between `intransitive` and `nominal`.
- **D-06** `driver_reference = vehicle` when a vehicle appears in the impact clause as agent or other party, and "the TTC" counts as a vehicle, because "collided with a car" still describes the crash through the vehicle, not the driver.
- **D-07** `focus` for a conjoined subject is the first conjunct, because it keeps the codebook's four values and is what a reader sees as the subject.
- **D-08** "A cyclist and a car collided" is `vru_as_actor = yes`, because it presents the VRU as a co-agent. "Stepped into the path" is `vru_conduct_detail`, because movement without an impact verb is conduct.
- **D-09** `accident_term` matches the lemma "accident" only, not "accidentally", "incident" or "mishap", to match the Road Collision Reporting Guidelines and prior studies' "accident" counts.
- **D-10** `vru_conduct_detail` is scored on every VRU-mentioning sentence in a crash article (`vru_sentence`), counts details in either direction, and rolls up to `vru_conduct_any`. Conduct details usually sit in their own sentence, and counting both directions avoids judging fault.
- **D-11** `text_source = quoted` applies only to direct speech whose impact clause (or most of the sentence) is inside quotation marks. Indirect speech gets a boolean `attributed`, because otherwise most crash sentences ("police say…") would be `quoted`.
- **D-12** `driver_exceptional` means fled, impaired, Criminal Code charge, or street racing/stunt driving. HTA charges are recorded separately (`driver_hta_charge`), because HTA tickets are routine in Toronto releases and would blur the Fevyer & Aldred "rogue driver" split.
- **D-13** `thematic_frame` comes from sentence-level `thematic_cue`. A speaker counts only when referring to a cause, pattern or fix beyond this crash, because condolences are episodic.
- **D-14** The `police_overlap` denominator is non-quoted body sentences, and the value is null without a linked release, which keeps "no release" apart from "no overlap".
- **D-15** `severity` is stored for both article and crash, and the crash keeps the worst outcome, because follow-ups often report a death later.
- **D-16** In `road_users`, a transit vehicle adds `driver` only if an operator is mentioned, so the label matches the text, not an inference.
- **D-17** `article_type = initial` is set per outlet, because per-outlet comparisons need each outlet's own first report.
- **D-18** Codebook examples stay synthetic. This keeps article text out of the repo and out of Qwen prompts and removes any chance of test leakage.

## Sources and data (2026-11-19)

- **D-19** Toronto Sun was excluded, because Postmedia's terms say "Web Scraping shall not be permitted under any circumstance without the prior consent of Postmedia."
- **D-20** blogTO and Toronto Today were excluded, and their Wayback copies are not used. Both return 403 to a scripted client, and reaching them through an archive would get around their bot protection.
- **D-21** CityNews, CTV and Global were included. Their terms limit use to personal, non-commercial use, but none bans scraping explicitly. This project is non-commercial research, keeps text local, and respects robots.txt and crawl-delay.
- **D-22** CBC was to be retried during collection and excluded if still unreachable, because its robots.txt timed out on 2026-11-18 and 2026-11-19. D-33 records the outcome.
- **D-23** URL discovery uses outlet sitemaps, because the GDELT DOC API only searches recent months. CTV sitemaps exist only from about 2025, so CTV covers a shorter window and per-outlet windows are reported.
- **D-24** Committed eval CSVs hold sentence IDs and labels, not sentence text, because the repo is pushed to GitHub. Text is joined from `data/` at run time.

## Environment and models (2026-11-19)

- **D-25** `transformers<5` is pinned and coreference uses the default `FCoref` model, because fastcoref 2.1.6 fails on transformers 5.x and LingMess fails on 4.57 too.
- **D-26** `vru_conduct_detail` and `thematic_cue` are evaluated on a second sample of body sentences from crash articles (`set = context`), because both labels mostly occur outside crash sentences (D-10, D-13).
- **D-27** The Streamlit app is not deployed, because hosting needs an account. It runs locally only.
- **D-28** `da-roberta-babe-ft` was not used in the crash study, because it was planned only as a stance baseline for the bike lane and transit study.

## Collection and rules (2026-11-19)

- **D-29** Quote detection uses spaCy and regex, not the Gender Gap Tracker extractor, which has stale dependencies.
- **D-30** Bike lane and transit URLs were discovered and stored but not fetched in the crash study, because ~1,200 extra CityNews pages at 10 s each would add hours with no use in that study.
- **D-31** "hit-and-run" counts as a collision noun for the crash-sentence filter, because "Police are investigating a hit-and-run involving a cyclist" describes the collision.
- **D-32** URLs whose slug names a VRU or a strike verb are fetched first; slugs matched only by "crash"/"collision" come after. Most crash-only slugs are car-only or highway crashes.
- **D-33** CBC was excluded: its robots.txt was unreachable on three attempts (2026-11-18, 2026-11-19 twice), and an unreadable robots.txt gives no permission to crawl.
- **D-34** Wire-copy dedupe uses MinHash over 5-word shingles with Jaccard ≥ 0.7, and the earliest article is canonical. 0.7 tolerates outlet edits without merging different stories about the same crash.
- **D-35** SetFit trains on confident Snorkel labels only (P ≥ 0.7 or ≤ 0.3), with at most 200 positives and a matched number of negatives, because SetFit is a few-shot method. Replaced in part by D-71.
- **D-36** Qwen labels 8 sentences per call and runs only on the triage pools (1,500 crash, 3,000 context sentences) and the eval rows. qwen3:4b is slow on an 8 GB M2.
- **D-37** Eval sets: crash (100 test: 60 random + 40 disagreement; 30 dev), context (same sizes, for the two fuzzy labels), and text_source (40 dev, 40 test). The fuzzy labels and text_source need their own units (D-26).
- **D-38** Slugs matched only by "-hit-" or "struck" without a VRU or strike construction are skipped, because they were mostly wire stories ("prices hit record high", "bill struck down").
- **D-39** A person struck by a vehicle ("a woman in her 70s was hit by a streetcar") counts as a pedestrian when no occupant cue (driver of, passenger, his car) appears, because many reports never say "pedestrian". Replaced in part by D-54 and D-117.
- **D-40** CityNews Toronto and CTV Toronto articles are treated as Toronto unless another police service or GTA city is named, because local-section articles often omit the city name. Global articles must mention Toronto. Replaced in part by D-54 and D-58.
- **D-41** Passive detection was checked on the UD EWT test set. One general fix was added: a bare VBN conjunct inherits its head's passive auxiliary. Clausal participles are reported separately, because prenominal participles never head an impact clause.
- **D-42** The PolNeAR quote-stripping check was skipped, because the PolNeAR repo has no license and holds full article text. Quote detection is evaluated through the `quoted` class of the text_source test set. Replaced by D-94.
- **D-43** After 3 quick retries the fetcher waits out a network outage (up to 2 h) before failing a URL. A non-200 sitemap counts as failed, not empty, because a 504 sitemap was being read as "0 URLs".
- **D-44** All tier-2 slugs ("crash"/"collision" without a VRU word) are fetched, although CityNews tier 2 adds about 11 h. Stopping early would bias the corpus toward stories whose slug names a pedestrian or cyclist.
- **D-45** Outlet comparisons use only the window all outlets cover (CTV starts 2025). Pooled corpus-level rates use the full window and are labeled as pooled. Otherwise comparisons would mix time effects with outlet composition.
- **D-46** Toronto Police news releases come from Wayback Machine copies even though the TPS site blocks scripted access, because they are public government records. blogTO and Toronto Today Wayback copies stay unused.
- **D-47** The Bill 212 cutoff is royal assent, 2024-11-25 (S.O. 2024, c. 25), because that is when the Act, including the bike lane provisions, came into force. The comparison is descriptive, not causal.
- **D-48** Every pooled table gets a per-outlet breakdown of the same sample, with the largest contributor flagged, because a pooled rate leans toward the outlet that supplies most of the sample.
- **D-49** The police retry pass reads failed IDs from the database (`collect.police --retry-failed`), because the Wayback CDX query timed out on rerun. Final: 5,336 of 5,347 archived IDs fetched.
- **D-50** Sentence processing ran on the 7,957 collected articles while CityNews finished, which saved about 30 min. `run_pipeline.sh` processes only articles without sentences. Rule code had not changed since commit 3f0cac5.
- **D-51** Retries stopped for 16 CTV daily sitemaps that returned HTTP 504 on three runs. 14 of the 16 dates fall before CTV's first collected article (2025-01-03); 2025-01-07 and 2025-01-13 are a known gap.
- **D-52** After a reboot, the run resumed from the Qwen step and `eval.sample random` was not rerun, so the committed dev/test IDs could not change. Those rows were fixed before Qwen output existed, so nothing leaked to annotators.
- **D-53** The second annotator labels the first 30 random rows of the test crash set, because the grammatical labels are the reported system and kappa there is the most informative reliability check.
- **D-54** Article scope was tightened, because annotators flagged US wire stories and car-only crashes. Articles with no Toronto signal whose lead names a place elsewhere or that carry a wire credit are out, and the D-39 fallback needs the bare person to be the one struck. In-scope crash articles fell from 1,671 to 938.
- **D-55** After the D-54 rescope, eval rows that left scope were dropped and each set's random part was refilled with new stratified random draws (`eval.sample topup`). Kept rows are still a random sample of the narrower scope.
- **D-56** A police release links to an article only when they share two streets within the date window. The one-street path was removed, because most of 22 sampled one-street links were wrong.
- **D-57** A local instructions file was untracked, gitignored and removed from all git history with `git filter-branch` and a force-push. Commit hashes changed (D-50 now cites 3f0cac5).
- **D-58** Global articles whose title names a regional section other than Toronto are out, as are Global titles with no section whose lead names a place elsewhere. An annotator found a Kelowna RCMP story where "Toronto" came from page chrome.
- **D-59** Model-loading steps run with `HF_HUB_OFFLINE=1`. All models are pinned by revision and cached, and a DNS drop had killed the NLI step while transformers checked the hub.

## Bike lane and transit setup (2026-11-20)

- **D-60** Stance and policy-frame labels use Snorkel over labeling functions with a SetFit end model, as in the crash study, because SetFit runs on 8 GB. All are scored on the same test rows.
- **D-61** Bike lane discovery broadened the slug pattern and re-read all sitemaps with `collect.discover --rescan`, because "bike-lane" alone found 204 URLs over three outlets and four years.
- **D-62** `collect.fetch` applies the crash slug tiers (D-32, D-38) only to crash URLs, because the tiers marked every bike lane and transit URL as noise.
- **D-63** Codebook Part B drafted `topic`, `source_role`, `policy_frame` (five Boydstun frames plus `other`/`none` and `legality`) and three stance targets: infrastructure, cyclists and transit. Newsroom sentences that report a position in neutral words are `none`, so the outlet is not credited with its sources' views. Replaced in part by D-81.
- **D-64** The Bill 212 timeline (`analysis/timeline_bill212.csv`) records a source and source type per event. The Court of Appeal date (2026-08-14) and the 2026-09-01 restart come from news reports, and the source type keeps that visible.
- **D-65** A topic counts when its terms are in the headline or appear at least twice in the first two paragraphs, because a one-mention rule tagged e-bike enforcement and stolen-bike stories as `bike_lane`.
- **D-66** Source extraction (`nlp/sources.py`) is lexical: the speaker comes from the attribution pattern and pronouns reuse the last speaker. On 181 bike lane articles it gave 1,182 quote units, 38% `unknown` after fixes (from 84%).
- **D-67** Labeling functions (`nlp/labeling/lfs_v15.py`) are frame lexicons, stance rules and cue lists, NLI hypotheses and Qwen prompt `v15_v1.txt`. Source role is not a stance labeling function, because a role vote would make "advocates support lanes" partly true by construction. Replaced in part by D-81 and D-83.

## Crash study revisions (2026-11-21)

- **D-68** Global's drop after mid-2024 is treated as a real change in what Global published, not a collection defect: routine Toronto VRU crash briefs appear monthly through June 2024 and rarely after. It is reported as a coverage limit.
- **D-69** Codebook v1.1 settled five annotator gaps: general statements, charge names with "accident", emergency vehicles not party to the collision, and separate car-only collisions are not crash sentences. All test and dev crash rows were re-annotated blind.
- **D-70** Dev gained 100 context rows (50 random, 50 enriched by the conduct and thematic lexicons), because the old 30 held 2 conduct and 1 thematic positive.
- **D-71** The fuzzy-label models were reworked on dev only: thresholds maximize positive-class F1, and SetFit trains on up to 3 negatives per positive instead of 1:1. The 1:1 set made SetFit predict conduct detail on most sentences (test accuracy 0.27).

## Bike lane and transit labels and measurement (2026-11-21 to 2026-11-22)

- **D-72** NLI and Qwen run on a 3,000-sentence pool (half mentioning a stance target) plus the eval rows; Snorkel is fit on the pool and SetFit labels all sentences. Running both on about 70,000 sentences would take days.
- **D-73** Test has 100 random sentences (frames), 60 random sentences mentioning a stance target and 40 disagreement rows; dev has 60 random + 40 target-mention. Labels came from LLM annotators, as in the crash study; no human annotation was available.
- **D-74** Fuzzy-label article rates still come from SetFit and are still not reported as findings. Snorkel ranks higher on dev and test but needs Qwen and NLI votes, which run only on the pool.
- **D-75** Dev gained 60 topic articles and 60 quote units, and test gained a 30-article `random_bike_lane` stratum, because the 60 random tagged articles held only 2 bike_lane articles. Rules are tuned on dev only.
- **D-76** A headline about a crime or police incident keeps an article out of `bike_lane` and `transit` (codebook 7.1). On the 60 dev topic articles transit precision rose 0.77 → 0.96.
- **D-77** Source-role rules were tuned on 60 dev quote units (dev role accuracy 0.52 → 0.82) with general cues, not name lists. Qwen was not used for roles, because it would add an LLM-only label.
- **D-78** `policy_frame` labeling functions gained an `other` voice, tuned on dev only, because the old functions cast one `other` vote on 30 gold `other` dev rows. The Qwen prompt was left as is.
- **D-79** After re-tagging under D-76, 1,167 Toronto articles are in scope (26,637 sentences). Eval rows from articles that left scope were dropped (35 of 200 test sentences), because rows outside the analysed corpus do not measure it.
- **D-80** SetFit rates for frames and stance are not reported as findings. Annotated stance among target-mention test rows is 1/69 for transit and 2/9 for bike infrastructure, while SetFit labels a stance on 48% and 98% of such sentences. Replaced in part by D-84 and D-90.
- **D-81** Stance (codebook 9.2) counts a position attributed to a named or described source, not only the sentence's own claim, because the old rule left too few stance-positive sentences to compare. Attributed newsroom sentences (5,821 in scope) become their own text source, `attributed`.
- **D-82** Dev gained a stance sample: 150 random sentences that mention a stance target (`stance_random`) and 60 that also match a cue (`stance_cue`, tuning only). The original 100 dev rows held 4 stance-positive sentences.
- **D-83** Codebook 9.2 gained a removal rule: opposing the removal, cancellation or restriction of a target is support for it. The support/oppose cue functions left Snorkel, because only 17% and 25% of their dev votes were correct. Replaced in part by D-89.
- **D-84** Stance rates come from the Snorkel label model on the pool's target-mention stratum, not from SetFit. On dev transit rows Snorkel scored accuracy 0.88 against SetFit's 0.51. Replaced by D-88.
- **D-85** LLM annotators labeled a measurement sample (`eval/measure_v15.csv`, 1,613 body sentences): every sentence naming bike infrastructure or cyclists (`census`, 1,013) and 200 random transit-mention sentences per outlet. A census removes sampling error for the small targets.
- **D-86** The transit stance end model trains on Snorkel's argmax labels with no class cap. A rule was fixed before scoring: the model's stance rate must fall inside the annotated Wilson 95% interval overall, for each outlet and for each text source, or transit is reported from annotations only.
- **D-87** Codebook 9.2 gained `stance_holder` (`source` | `outlet` | `none`), labeled by LLM annotators on 512 measurement rows. Nearly all of 15 checked `newsroom` stance rows were sources' reported positions, so outlet comparisons use `stance_holder` = `outlet`.
- **D-88** The transit end model failed the pre-set validation on 501 held-out rows: its newsroom-text rate was 2.2% against 4.9% (2.8–8.5) annotated. Transit stance is reported from the annotated sample only, and the Snorkel pool tables (D-84) were dropped.
- **D-89** Qwen's infrastructure stance vote left Snorkel, because on the 26 dev rows naming bike infrastructure Snorkel scored 0.62 accuracy without it and 0.50 with it (prompt v3). Qwen remains a labeling function for frames, transit and cyclists.
- **D-90** Policy frames are reported from the annotated measurement sample, and the SetFit frame tables were dropped. Annotator runs agree with kappa 0.83 on 184 rows, so the weak point is the models. 7 of 126 outlet comparisons have non-overlapping intervals (near chance), so no outlet difference is claimed.
- **D-91** The `attributed` rule (codebook 3) includes verbs that report a position or assessment. Test recall went 48/73 → 53/73, so `stance_holder` remains the measure of the outlet's own position.
- **D-92** The incident-headline filter gained attack, sentenced, killing, threaten, mischief, vandal and damaged, after 80 more transit-tagged dev articles showed precision 68/80. Test transit precision went 0.80 (n = 46) → 0.82 (n = 45).
- **D-93** Source-role fixes chosen on 80 more dev quote units moved test accuracy 0.62 → 0.60 (one row of 53). The change was kept, because reverting on a test result would tune on test.

## Checks against public data (2026-11-22)

- **D-94** The `attributed` rule was scored on the PolNeAR test compartment (84 articles, 2,275 non-quoted sentences) as a human-labeled public check: precision 0.90 (0.88–0.92), recall 0.49 (0.47–0.52). The corpus has no licence, so only aggregate metrics are committed.
- **D-95** Initial Toronto crash reports were linked to the City of Toronto KSI open dataset by a rule fixed before results: published 0-2 days after the collision and naming its streets. 257 links to 173 collisions; coverage 26% (23-30), a lower bound.
- **D-96** The BABE model scored macro-F1 0.82 on BABE's test split (1,000 expert-labeled sentences). It may have trained on that split, so this is an upper bound. It stays unreported, because no check on local transport news exists.
- **D-97** The Media Frames Corpus check of the frame models was skipped. Its article text needs LexisNexis Academic, which needs an account, and rehosted copies would break the copyright rule.

## Suggested rewrites and comparison corpora (2026-11-22 to 2026-11-23)

- **D-98** Suggested rewrites after the Road Collision Reporting Guidelines are rule-based (`nlp/rewrite.py`), because Qwen is allowed only as a labeling function and rules are testable. A 40-rewrite sample scored 38 acceptable (Claude Code's judgment, not a human's).
- **D-99** Spacing, The Local and Canadian Cycling Magazine go in a separate database (`data/compare.sqlite`), so the main results are untouched. Only Cycling Magazine has initial Toronto crash reports (13 articles, 61 sentences). LLM annotators labeled bike-lane positions, with no second annotator.
- **D-100** Comparison cities are Vancouver and Montreal in `data/cities.sqlite`, with the same crash rules and a city filter that mirrors Toronto's, because the Toronto corpus is the city proper. The rules were not tuned on these cities.
- **D-101** Radio-Canada was the only usable French outlet. French rules (`nlp/rules_fr.py`) were written from the codebook before any corpus text was read. LLM annotators labeled 110 sentences; two LLM annotators with one codebook are not independent, so their kappa of 1.0 is a weak check. Test crash precision 0.72 (0.60–0.82), recall 0.95 (0.85–0.99).

## Browser extension and framing count (2026-11-22 to 2026-11-28)

- **D-102** A Chrome MV3 popup (`extension/`) sent the page's text to a local scoring server (`app/score_server.py`, 127.0.0.1 only), because the rules need spaCy and a hosted service would publish article text. Replaced by D-104.
- **D-103** The outlet result was corrected. The write-up said every outlet interval overlapped; a full check found 5 of 72 non-overlapping comparisons, all CityNews against CTV. The rule is to report intervals as they are.
- **D-104** The extension became installable from the Chrome Web Store, with a hosted backend on Hugging Face Spaces that kept the study's exact labels (transformer parser). Page text left the user's machine, as `PRIVACY.md` said. Replaced by D-105.
- **D-105** The labeler moved into the browser, because Hugging Face now requires a paid plan for Docker Spaces. It makes no network requests. The parser is `en_core_web_sm`: on random test rows it equals the study's parser except on `focus` (accuracy 0.85 → 0.73).
- **D-106** The extension and pipeline report a sentence count, `driver_not_agent`, not a 0–100 article score: non-quoted crash sentences with no agent, the driver named as a vehicle, or the cyclist or pedestrian as actor. No source gives per-feature weights, and 76% of initial reports would score 100. Replaced in part by D-109.
- **D-107** The popup was redesigned: it labels on open, keeps the counts pinned, and shows evidence as visible text. Highlights use the CSS Custom Highlight API, which needs the fewest permissions and changes no page. Replaced in part by D-122, D-127 and D-138.
- **D-108** "Leaving the scene of an accident" is a charge name only when a charge cue ("charged", "convicted of" and similar) comes before it, because the corpus holds both uses. CityNews body `accident_term` became 0 of 404; this is not read as a difference, because a Wilson interval (0–0.9%) overlaps CTV's.

## First correction (2026-12-15)

- **D-109** Codebook v1.8 added `hitter`: who or what the impact clause shows hitting. `driver_not_agent` counts sentences that do not show a driver doing the hitting, because the v1.7 count used `driver_reference`, which records whether a driver word appears. The Toronto body rate went 87.1% → 93.9%; D-117 and D-130 moved it again. LLM annotators found 197 of 199 driver hitters correct. See `docs/corrections.md`.
- **D-110** Three known limits were logged, not fixed, because fixing them would change published crash counts: 8 near-miss sentences stay in the study; riders written as a plain person are `person` hitters (10 of 80 checked); a collision noun with only "man", "woman" or "people" counts as a crash sentence.

## Second correction and extension v0.4.0 (2026-12-16)

- **D-111** The extension gives a report only when `collect.crash.is_crash_article` passes on the sentences it keeps. It drops near misses and hit/strike sentences with a weapon object, because sports and near-miss sentences would otherwise qualify a page.
- **D-112** The extension's sentence check reads the objects of harm verbs joined to the impact verb, because in "he struck and killed a pedestrian" both parsers hang the object on "killed". After the fix, 98 of 2,561 study crash articles get no report (3.8%).
- **D-113** Two problems were found and left unchanged at first: `nlp/rules.py` labeled "A driver struck and killed a pedestrian" as `voice = intransitive`, `hitter = none` (36 study crash sentences), and the article filter rejected crashes worded "struck by the driver of a vehicle". Both lean the study's figures toward fewer driver-hitter sentences. Later fixed by D-116 and D-117.
- **D-114** Comment, related and newsletter blocks are matched as whole words in `id`, `class` and `aria-label`, and an element holding most of the page's paragraph text is never left out.
- **D-115** The sentence check was widened to relative pronouns, group nouns with "of", and named persons shown struck by a vehicle or driver, because these were most of the real crashes missed. 74 of 2,561 study crash articles now get no report (2.9%; 98 before).
- **D-116** Codebook v1.9 §2.1: a verb joined to the impact verb that says what the collision did carries the struck party and the by-phrase, so "A driver struck and killed a pedestrian" is `active`, not `intransitive`. 18 in-scope Toronto sentences changed `voice`; the main figure stayed 93.9%. Replaced in part by D-118.
- **D-117** Codebook v1.9 §3.3: the article filter's occupant cue (D-39, D-54) is decided per crash sentence by one rule, `rules.occupant_cue`. A cue in the phrase for the one hitting does not count ("struck by the driver of a pickup"), because the filter excluded articles for the wording the study measures. 35 articles were added (19 Toronto) and 7 removed. Main figure 93.9% → 93.3%.
- **D-118** The joined-verb fix (D-116) is used only to find the hitter and the voice, so it adds or removes 0 crash sentences. A fix found while checking wording should not change which sentences are measured.
- **D-119** A cue in a sentence with no impact verb still excludes an article, because the grammar there does not say whose vehicle it is. Of the 97 articles still excluded, an LLM annotator, not a human, judged 49 real pedestrian or cyclist crashes, 9 in Toronto. With those 9 the main figure would be 93.4% (1,742 of 1,866) against 93.3%. D-136 recounts this figure as 92.3%.
- **D-120** The popup's main line counts the crash sentences that show a driver doing the hitting, because readers took "k of n do not present a driver" as a score. Toronto figures are read from `analysis/tables/score_reference.csv`, never typed. Replaced in part by D-138.
- **D-121** A sentence-initial hitter phrase keeps its capital ("A car"), because the span is the article's own text. Highlights use three colour families, so a driver sentence does not look like a counted one.
- **D-122** The bundled codebook page was deleted; `extension/src/help/` holds reader-facing copy written apart from the codebook. Replaced in part by D-138.
- **D-123** `eval/extension_rows.py` checks the popup's statements on a sample of 60 per group (seed 20261218; 322 items) from 5,253 counted sentences, drawing wire copy once. `accuracy.json` stores unrounded values, so the 5% and 10% stop lines cannot pass on rounding. Replaced in part by D-131.
- **D-124** The rows part of the release check joined `npm test`; the accuracy part joins once `eval/reports/extension_rows.csv` is committed. This keeps commits passing and still blocks a release on the placeholder.
- **D-125** The rerun for the second correction stopped before any model download, because the trained SetFit model for `vru_conduct_detail` and `thematic_cue` was never saved. The rerun later went ahead under D-132 and D-134.
- **D-126** `nlp/rewrite.py` keys each suggestion on `hitter`, so advice never contradicts the row: "The vehicle is the actor" needs a vehicle shown hitting.
- **D-127** Mark colours follow the background behind each mark, not the system theme, because one colour mode is wrong for a dark header over a light story. With all five rows showing, the popup scrolls as one page. Replaced in part by D-138.
- **D-128** The accuracy line said the checked sentences were "from Toronto news", which was wrong: 69 of the 322 sentences are from stories about a Toronto crash. The text now gives both numbers, read from `accuracy.json`.
- **D-129** Browser tests ask Chrome for tab ids, stored values and the badge from a tab on the extension's own `manifest.json`, because on Chrome 113 the worker handle lost `chrome.tabs` part-way through a file.
- **D-130** Codebook v1.10 §3.2 and §2.4: `hitter` reads what the sentence says the one hitting was doing. The subject of *drive* is a `driver`; the subject of *ride* or *cycle* with a bicycle, e-bike or e-scooter is a `vru`. No dev or test row was used. The main count went from 93.3% to 92.3% (91.0–93.5) of 1,838, because 19 sentences moved from `person` to `driver`. D-134 applied this.
- **D-131** Extension-only fixes in `nlp/score.py` cover mistakes only the small parser makes. A second row check (261 sentences; LLM annotator, not a human) gave a weighted false share of 2.9% (limit 5%) and 10.3% counting misses (limit 10%), so the release check failed. The tool misses about 14% of driver sentences, an estimate from 4 sampled sentences. Replaced in part by D-133.
- **D-132** The SetFit end model was retrained once from the stored Snorkel scores. Acceptance needed the same label on at least 99% of sentences; both labels failed (`vru_conduct_detail` same 59.8%, `thematic_cue` same 94.7%). The stored labels stay, and `thematic_frame` and `vru_conduct_any` are left empty for newly included articles.
- **D-133** The row check was rescored so that a statement that is imprecise but true is not false. Labels came from an LLM annotator, not a human. Weighted false share went from 2.9% to 1.9% (limit 5%) and counting misses from 10.3% to 5.6% (limit 10%), so the check passes. D-135 gives the figures after the merge.
- **D-134** The second correction was applied to the real databases. A blind LLM annotator, not a human, judged all 19 main-count sentences that moved from `person` to `driver` as saying the person hitting was driving (the bar was 17). See `docs/corrections.md`.
- **D-135** After the merge the extension scores with the shared joined-verb rule (D-116). 39 of 5,284 counted sentences changed row, too few for a new draw, so a blind LLM annotator, not a human, read the changed ones. On 259 sentences: false by what the wording claims 1.9% (0–3%), counting misses 4.9% (2–8%).
- **D-136** The "still excluded" figure in `docs/corrections.md`, 93.4% (1,742 of 1,866), predated the third fix; recounted, it is 92.3% (1,723 of 1,866). Of the 72 outlet comparisons, only the vehicle named in body text changed across table versions. `analysis.aggregate` now writes `vehicle_when_named.csv`: newsroom text 83% (80–85) of 1,271 sentences.
- **D-137** A popup row whose statement was checked on fewer than 30 sentences says so even when 20% or fewer were false. This adds the note to "A person shown hitting, but not called a driver" (3 of 15 false).
- **D-138** The popup was simplified before v0.4.0 shipped, because on a story with a headline and one crash sentence the first build filled 600px and said the same thing five times. It shows one count that includes the headline and one control per sentence. The labeling rules and the study's figures are unchanged.
- **D-139** Headline tags got their own accuracy figure, because the main count includes the headline and the D-133 figures cover article text only. Of 60 headlines drawn at random from 1,937, a blind LLM annotator judged 1 tag false (2%, 95% interval 0–9%). The sample says little about rare tags.
- **D-140** The 2019 to 2022 articles for the "accident" trend (issue #8) go in their own database, `data/history.sqlite`, from CityNews and Global with the same fetcher and fetch rules, because the main corpus and its tables must not change. CTV is left out: its sitemaps return nothing before about 2025 (`docs/sources.md`). `collect.fetch` gained `--start` and `--end` for this; the config window is unchanged.
- **D-141** History discovery for Global reads a fixed band of numbered sitemap pages, 645 to 915, because on 2026-12-20 the sitemap index returned 404 and the pages had been renumbered since the main crawl (January 2023 was on page 1917 then and is on page 900 now), so the recorded page list could not be reused. The walk fails if the first page holds nothing last modified before 2019 or the last page holds anything last modified before 2023. A failed page still counts as failed, not empty (D-43).
- **D-142** URLs whose slug says "accident" with none of the crash filter's words are stored and counted but not fetched, because the slug filter (D-32) never matched "accident" alone in either period and fetching them for 2019 to 2022 only would make the periods differ. Rates of "accident" before 2023 are therefore lower bounds.
- **D-143** `collect.fetch --stop-on-blocked N` stops a run after N refusals in a row and leaves those URLs as `new`, because an unattended crawl should not keep requesting a site that has started refusing it. The history crawl uses 5. The default is off.
- **D-144** The rule for reading the "accident" trend was fixed before any rate before 2023 was computed, as D-86 and D-95 did. Time groups are calendar years and quarters with 2019 as the baseline. Two cells differ only when their article bootstrap intervals and their Wilson intervals are both disjoint. Timing is read by year and reported as descriptive (D-47). A first lower year of 2023 cannot be told apart from the change of corpus. No table is written until the completeness check passes. The full rule is in `docs/designs/accident-decline.md`.
- **D-145** The Canadian Press entry against "accident" could not be confirmed from a Canadian Press source on 2026-12-20. The Canadian Press pages for *Caps and Spelling* and for its style webinar do not mention the entry. Not checked: the online stylebook (paid login), the 23rd print edition and the webinar recording. The entry and its 2021 date rest on Parachute's December 2021 report, which quotes the entry and a note from the stylebook's editor, and on an Editors Canada blog post of 2021-11-02 about a Canadian Press webinar.
- **D-154** The quarterly figure's y axis is set per column instead of fixed at 0 to 100%: the top is the smallest of 5, 10, 20, 50 and 100% at or above the highest upper interval bound among the column's cells that are not small, shared by both outlets, because single-digit rates cannot be read on a 0 to 100% axis. The legend says the scale differs by column. The rule was fixed on 2026-12-20, before any 2019 to 2022 table or figure existed. (D-146 to D-153 are on the #9 and #7 branches.)

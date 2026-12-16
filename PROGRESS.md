# Progress

Autonomous run of Phases 0–3. Updated after each task. A new session resumes from "Next".

## Done
- Phase 0: plan decisions (PLAN.md §3); CLAUDE.md autonomous rules; skeleton; device detection; TPS archive check; dependency spike; codebook v1.0 (D-01..D-18); sources, licenses, config pins, lockfile; GitHub repo with CI.
- Phase 1 code: sitemap discovery with fetch tiers (D-32, D-38), polite fetcher, Wayback police releases, crash metadata and linking (D-39, D-40), dedupe (D-34).
- Phase 2 code: sentence split and crash filter, dependency rules (template suite 312/312), quotes, overlap/text_source, coref, NLI, Qwen labeler, LFs, Snorkel fit/predict, SetFit, labeling orchestrator, eval sampler with excluded_ids test, triage, scoring (P/R/F1, macro-F1, bootstrap CI, kappa), dev-only threshold tuning, article labels.
- Phase 3 code: analysis/aggregate.py (cluster bootstrap CIs; text_source, headline/body, outlet with/without wire, year, fatal, initial/follow-up, exceptional driver split, matched-vs-unmatched check, corpus stats, excerpts); Streamlit app (public/local modes); README with LLM-annotator disclosure; docs/method.md; run_pipeline.sh.
- Dry run of every pipeline step on the partial corpus succeeded. Qwen (digest pinned, ~3 s/sentence) and NLI (MPS, ~0.5 s/pair) smoke-tested.
- UD EWT passive component check: clausal participles P 0.92 / R 0.80 / F1 0.85 (D-41). PolNeAR skipped (no license, D-42).
- Annotator instructions (eval/annotation/instructions.md) and merge tool (eval/merge_labels.py).
- Coverage rules (D-45): outlet comparisons in the common window, per-outlet trends, Bill 212 pre/post (cutoff 2024-11-25, D-47) only for outlets on both sides, coverage-by-quarter table. Wayback distinction logged (D-46). docs/writeup.md skeleton with coverage, methods and limitations sections.
- Police releases complete (2026-11-19 19:54, retry pass done): 5,336 of 5,347 archived IDs; 5,219 in window; 334 collision releases; 11 unrecoverable 404s (D-49).
- Pooled tables each have a per-outlet breakdown and outlet sample shares with the largest contributor flagged (D-48); shown in the dashboard; app handles empty tables (headless smoke test passes).

## Outlets
- Collected: CityNews Toronto, CTV News Toronto (sitemaps start 2025; 2023-24 daily sitemaps are empty), Global News (national; Toronto filter applies).
- Dropped: Toronto Sun (Postmedia terms ban scraping, D-19); blogTO and Toronto Today (403 / Cloudflare to scripted clients; Wayback copies not used either, D-20); CBC (robots.txt unreachable from this network, last retried 2026-11-19, D-22/D-33).

## Collection resilience (D-43)
- Every per-item result is committed to SQLite, so a killed or slept process resumes from where it stopped on restart.
- Article fetch: failures stored as `failed:*` per URL and printed to the log; `--retry-failed` requeues them (not blocks or 404s). Police: non-ok IDs are retried automatically on rerun.
- Fetcher waits out network outages (up to 2 h) instead of failing a run of URLs. Discovery skips and logs failed sitemaps, records finished ones, and treats non-200 as failed.
- Jobs started before this change (police, CityNews fetch, CTV discovery) run old code; the retry pass in Next step 1 covers them. Failures so far: 0.

## Phase 3 run (finished 2026-11-20)
- Rescope after annotator findings (D-54, D-56, D-58): 942 in-scope articles, 3,114 crash sentences, 218 release-linked.
- Eval: dev 100 rows and test 240 rows (160 random + 80 disagreement) labeled by claude-subagent; out-of-scope rows replaced (D-55); second annotator 30 rows (kappa 1.0 on 26 crash rows).
- Pipeline: tune (dev macro-F1 0.915, thresholds embed 0.6 / char 0.2), Snorkel, SetFit, article labels, scoring, aggregates. Offline model loading (D-59).
- docs/writeup.md filled; docs/related-work.md has verified Ralph et al. (2019) rates; SUMMARY.md written.
- CLAUDE.md untracked and removed from git history (D-57).

## Phase 4 (v1.5), started 2026-11-20
Done:
- Model choice: Snorkel + SetFit for stance and frames (author, D-60). CLAUDE.md updated.
- Codebook Part B draft (sections 7–9): topic, source_role, policy_frame, three stance targets, loaded_language feature (D-63); label mapping in docs/related-work.md.
- Bill 212 timeline with sources (`analysis/timeline_bill212.csv`, D-64).
- Fetch fix for non-crash topics (D-62); broader bike lane slugs and `--rescan` (D-61); topic tagger `nlp/topic.py` (D-65).
- Source extraction `nlp/sources.py` (D-66); v1.5 LFs, NLI hypotheses, Qwen prompt `v15_v1.txt` (D-67).
- v1.5 pipeline `nlp/v15.py` (topics, sources, pools, nli, qwen, snorkel, setfit, babe; D-72), eval sampler `eval/sample_v15.py` and merge `eval/merge_v15.py` (D-73), scorer `eval/score_v15.py`, tables `analysis/aggregate_v15.py`, dashboard tab, `run_v15.sh`.
- Collection: CTV and Global fetch + rescan done; CityNews fetch done (2026-11-21).

## v1 follow-ups (2026-11-21)
- Global drop traced: Global stopped running routine Toronto crash briefs after June 2024; not a collection defect (D-68). Write-up and SUMMARY updated.
- Codebook v1.1 settles the five annotator gaps (D-69); rules updated with tests; all test/dev crash rows relabeled blind (8 of 100 test labels changed; second annotator unchanged). v1.0 metrics kept as `eval/reports/*_v10.csv`.
- Fuzzy-label rework (D-70, D-71): dev +100 context rows; NLI cutoffs and Snorkel/SetFit thresholds tuned on dev (`eval/tune_fuzzy.py`); SetFit trains at up to 3:1 negatives.

## v1.5 run (finished 2026-11-22)
- Sampling chain finished (V15_SAMPLE_DONE). Topics and sources re-run under D-76/D-77: 1,167 articles in scope; out-of-scope eval rows dropped (D-79).
- Dev-only fix for `policy_frame` = `other` (frame lexicon cues, NLI hypothesis; D-78); NLI, Snorkel and SetFit re-run.
- 40 disagreement rows annotated and merged. Scores in `eval/reports/v15_*.csv`; tables in `analysis/tables/v15_*.csv`.
- Result: SetFit stance and frame rates fail validation and are not findings (D-80); dashboard tab shows them under a warning. Write-up addendum, SUMMARY updated.

- Author chose to count attributed positions as stance (D-81). Stance relabeled blind on test, dev and the second annotator; dev stance sample added (D-82); removal rule, Qwen prompt v15_v3 and a no-cue `none` LF (D-83); NLI, Qwen, Snorkel and SetFit re-run.
- Stance rates are reported from annotated samples; stance tables come from Snorkel on the pool's random target-mention stratum (D-84), exploratory. Write-up addendum, SUMMARY and dashboard warning rewritten. Pushed.

## v1.5 measurement (2026-11-22)
- Measurement sample `eval/measure_v15.csv` (D-85): 1,613 body sentences annotated (census of bike infrastructure/cyclist sentences, 200 transit per outlet); second annotator on 100. Tables `analysis/tables/v15m_*.csv` from `analysis/measure_v15.py`; dashboard v1.5 tab reads them.
- `stance_holder` added to codebook 9.2 and labeled on the 512 stance rows (D-87): 7 are the outlet's own position.
- Transit stance end model (D-86): SetFit on the real Snorkel class mix, `python -m nlp.v15 --steps endmodel`; failed the pre-set validation on newsroom text (`eval/validate_endmodel.py`, D-88). Snorkel stance tables dropped.

- Step 3 done: Qwen's infrastructure stance vote removed from Snorkel (D-89); prompt stays v3.

- Step 4 done: frames reported from the measurement sample; SetFit frame tables dropped (D-90).

- Quality checks done (D-91 attribution, D-92 transit topic, D-93 source roles); public-data research in `docs/public-data.md`.

- PolNeAR attribution check done (D-94): precision 0.90, recall 0.49 (`eval/reports/polnear_attribution.csv`). Snorkel and the transit end model refit after D-92; end model still fails validation on newsroom text.

- KSI link done (D-95): 26% of pedestrian/cyclist KSI crashes covered; road_users 98%, severity 90% agreement. BABE test split done (D-96): macro-F1 0.82 (upper bound). Media Frames Corpus check skipped (D-97: needs LexisNexis account).

- Nice-to-haves started 2026-11-22 at the author's request (D-98 onward). Suggested rewrites done (`nlp/rewrite.py`, viewer checkbox): 38/40 acceptable on a held-out sample.

- Nice-to-haves done (2026-11-23): browser extension (`extension/`, `app/score_server.py`, D-102; popup tested in Chromium via Playwright, 2026-11-23, toolbar click simulated); urbanist comparison (`data/compare.sqlite`, D-99); comparison cities (`data/cities.sqlite`, D-100); French Radio-Canada rules and eval (`nlp/rules_fr.py`, `eval/*_crash_fr.csv`, D-101). Tables `analysis/tables/compare_*.csv` from `python -m analysis.compare`. Write-up section "Comparison corpora". KSI comparison was D-95.

- Project site (2026-11-23): `site/` built by `python site/build.py` from the tables; GitHub Pages workflow `.github/workflows/pages.yml`; design brief `docs/site-design.md`. Design review found a false outlet claim in the write-up and summary, corrected (D-103). Not yet published.

Next (author's order, 2026-11-22): human-labeled sample of this corpus by the author (stance, crash grammar); old list: then quality checks (source roles, transit topic precision, attribution detector recall, human-labeled sample).

- Store-ready extension (2026-11-28, D-104, D-105): rebuilt in React + TS with Vite and crxjs (`extension/`); the labeler runs in the browser through Pyodide with spaCy's small English model (wasm wheels from `extension/pyodide/build-wheels.sh`); English only. Tag-driven release zip (`.github/workflows/release-extension.yml`), `PRIVACY.md`, store listing text `docs/store-listing.md`, store images `extension/store-assets/`, parser check `eval/extension_parser.py`. Built zip tested in Chromium, no network requests.
  - Done: pushed; release v0.2.0 published with `media-bias-extension-v0.2.0.zip` (https://github.com/Shen-42/media-bias/releases/tag/v0.2.0); CI green again after adding the French model download (it had failed since 2026-11-22).
  - In progress (author, on their side): Chrome Web Store submission. Upload the release asset `media-bias-extension-v0.3.1.zip` (the redesign and new icon; v0.2.0 has the old popup), not GitHub's "Source code (zip)" (that caused a "No manifest found" error). All dashboard text is in `docs/store-listing.md`.
  - Next: when the author sends the store URL or extension ID, replace the placeholder link in README "Install from Chrome Web Store" and the "link coming once the listing is approved" text in `site/build.py`, run `python site/build.py`, commit and push.
  - New release: bump `version` in `extension/package.json`, then push a matching `vX.Y.Z` tag.

## Framing count and extension redesign (2026-11-28, branch `framing-score`)
- Done: `docs/scoring.md` (author chose the sentence count, D-106); `nlp.score.summarize` and `phrase_spans`, `analysis/score_reference.py`, codebook §4.9. Extension redesign (D-107): badge count, popup counts with Toronto reference rates, in-page highlights with rule cards, bundled rules page, session storage. README, PRIVACY.md and store listing updated. Tests: pytest 871, vitest 26. Checked live in Chromium on three Toronto articles.
- Released 2026-11-28 as GitHub Release v0.3.0, then v0.3.1 with the new icon (zip built by the release workflow; manifest checked: activeTab, scripting, storage, no host permissions). Not on the Chrome Web Store yet: that needs the author's developer account.
- Next: author decides on the follow-up below. The store screenshot was retaken for the new popup on 2026-11-28 (34570f9).
- Fixed 2026-11-28 (D-108): "leaving the scene of an accident" after a charge cue is a charge name. Rule labels were rebuilt for the 40 affected articles and the downstream steps rerun. Newsroom `accident_term` went from 0.8% to 0.7%; the write-up, summary and site were updated.
- Open follow-up from the live check (changes corpus labels, so it waits for the author):
  - `driver_not_agent` counts no-agent grammar even when the impact clause names a person as driver: 89 of 1,796 non-quoted body sentences in initial reports (85 nominal, 3 intransitive, 1 agentless). Matches the approved definition; excluding `driver_reference = person` is an option.

## Study correction (2026-12-15, branch `study-correction`)
- Done (D-109, D-110): codebook v1.8. New derived attribute `hitter` (who is shown hitting); `driver_not_agent` counts from it, drivers only; by-agent of a coordinated passive and "semi"/"U-Haul" fixed. Rule labels rebuilt for every English article with a crash sentence (13,563 articles in three databases); the rebuild matched a full recompute with 0 differences. Police-overlap and coreference outputs were carried over unchanged, because the Hugging Face cache is not on this machine.
- Toronto body count 87.1% → 93.9% (90.9% with any person counted as a driver). Outlet comparisons that do not overlap: 5 of 72 (was 6). Short note in `docs/writeup.md`, full note in `docs/correction-2026-12-15.md`, hitter comparisons in `analysis/hitter_measures.py`.
- Database backups from before the rebuild are in `data/backup/*-pre-D109.sqlite`. Keep them until the branch is merged.
- The extension on the Chrome Web Store still uses the old rules and Toronto rate until its next update. The extension source now ships the new count but the old popup wording; the new popup is on branch `extension-newcomer-review`.
- Logged, not fixed: near misses, e-scooter riders as plain persons, the bare-person crash-sentence mismatch (D-110); `analysis/aggregate.py` `excerpts()` has no fixed row order; "semi-tractor" is not a vehicle word.

## Extension newcomer review (2026-12-15, branch `extension-newcomer-review`)

- Done: design approved by the author 2026-12-16 (`docs/designs/extension-newcomer.md`, v0.4.0 only). Stage 0 (release check) and stage 1 (correctness) are implemented and committed: page check and sentence check in `nlp/score.py`, page reading in the highlighter, plain messages, same-page check, test build with Playwright (`npm run e2e`), manifest check, CI build workflow, minimum Chrome 113, privacy text. D-111 to D-114.
- Page check (R4): 98 of 2,561 study crash articles get no report (3.8%), above the 2% line; examples shown to the author. 1 of 500 rejected articles gets a report. Dev crash recall 0.917.
- Stage 1 approved by the author 2026-12-16; the sentence check was widened (D-115). The two study findings in D-113 are handled on branch `study-correction-2` (separate worktree).
- Stage 2 done 2026-12-16 (D-120 to D-124), design items 19–29 and 31 except the measurement itself: new count direction, five rows, marked phrases and all popup text (`extension/src/copy.ts`); help page replaces the bundled codebook page; errors as step and class name with "Try again"; accessibility run and screenshots of every state in light and dark mode and at 200% (`extension/e2e/a11y.spec.ts`, images in `extension/e2e/screenshots/`, not committed); version 0.4.0; privacy policy, store listing, README and site text; site rebuilt; `site/popup.png` and the store screenshot retaken.
- Accuracy check (R3): `eval/extension_rows.py sample` has run. Packet for the annotator: `data/eval/extension_rows/packet.jsonl` (322 items: sentence with the one before and after); private key: `data/eval/extension_rows/key.jsonl`. Population in `eval/reports/extension_rows_population.csv`.
- Done (see below; kept for the record of the steps): run the annotator subagent on the packet (codebook `hitter` and `vru_as_actor` sections only), save its answers as `data/eval/extension_rows/annot.jsonl` (`{"item", "hitter", "vru_as_actor"}` per line), then `python -m eval.extension_rows merge`, `report`, and `UPDATE_FIXTURE=1 pytest tests/test_extension_accuracy.py`. Then the newcomer test (item 30) and the Chrome 113 run (item 32, R5).
- Accuracy check (R3) done 2026-12-16: 322 sentences judged by three annotator subagents (LLM, not human). False statements by what the wording claims: 2.7% (interval 2–3%; limit 5%). Counting every miss in the no-hitter row: 9.3% (5–13%; limit 10%). The stop rule passes on the point estimates; the second interval reaches above its limit. `npm run release-check` passes.
- Newcomer test done (`docs/extension-newcomer-test.md`): the old and the new popup both pass with LLM readers. R2 (three people) is the author's.
- Chrome 113 run (R5) done (`extension/e2e/min-version.md`): every test passed on 113 in at least one run; no full run was clean because the test helpers lose the background worker on that version. Minimum stays 113. Fixed later that day (D-129): one full run on 113 passed 49 of 49.
- For the author: the store's short description comes from `package.json` and was rewritten; `docs/store-listing.md` still has the old one (D-124). The store page's live text and version were not checked.

- 2026-12-16, later (D-126 to D-129): advice agrees with the row; mark colours from the page background; the card never covers the clicked words and Escape closes it on any page; one-page scroll with five rows; test helpers moved off the background worker; a browser test for "Try again"; one short description; the accuracy line says where the 322 sentences come from (69 about Toronto).
- The 38 false statements in the two weakest rows, by cause (LLM annotator, not a human). "A person shown hitting, but not called a driver", 24 of 60: 9 where the same sentence says the person was driving and the hitting word is a pronoun or bare noun (real drivers); 7 riders of bikes, e-bikes and e-scooters; 6 that are no road collision (an assault, an abduction, a threat); 2 where a vehicle hit and the tool marked a person. "Something other than a person shown hitting", 14 of 60: 4 vehicle words missing from the word list (side-by-side, robotaxi, tractor unit, dirt bike); 3 where the small parser took the wrong head word of a vehicle phrase; 6 where it marked a word that is not the hitter (a dateline city, "the road"), 3 of them with a driver as the hitter; 1 bicycle. Real drivers: 12 of the 38. "The pedestrian or cyclist shown as acting" is also above 20% (7 of 22).
- Next for the extension, after the second correction is merged: switch to the shared rules (`rules._joined`, `rules.occupant_cue`), fix the shared causes above, rescore the same 322 sentences, draw 60 new ones for each row whose labels change, and add the per-row limit (20%) to the release check. Under that limit the current build would stop on three rows.

- 2026-12-16, evening (D-130, D-131): one round of hitter fixes from those causes (shared rules cherry-picked from `study-correction-2`; small-parser fixes and the arrest, assault and fight filter in `nlp/score.py`). All six rows were drawn again from unchecked sentences (261, LLM annotator, not a human): no hitter 10 of 60, vehicle 1 of 60, other 15 of 60, person 5 of 16, pedestrian or cyclist 2 of 5, driver 0 of 60. Three rows carry the "wrong about x in 10 times" warning; none is above 40%. The list heading and the study's name in the popup were changed.
- Next: the author decides on the release stop (below), approves or changes the second correction's figures, then: real rerun, merge of `study-correction-2`, switch of the extension to `rules._joined` and `rules.occupant_cue`.

- Popup simplified 2026-12-16 at the author's brief (D-138): one count with the headline in it, the sentence list as the breakdown, one control per sentence, "{m} not counted", no caveat line; the rest moved to the About page. Measured in the built popup on a two-sentence story: 24 words of the tool's own text (limit 35) and 261px (limit 400). Headline tags checked on their own sample (D-139): 1 of 60 false. Tests: pytest 1,152 passed; extension unit 149; release check 7; browser 49 of 49 on current Chromium and on Chrome 113. Zip rebuilt locally: `extension/media-bias-extension-v0.4.0.zip` (not committed, not tagged, not pushed).
- Next for the author: look at the screenshots in `extension/e2e/screenshots/`, run R2 with three people on the simplified popup, then tag v0.4.0.

## Second study correction, dry run (2026-12-16, branch `study-correction-2`)
- Done: joined verbs (D-116) and the occupant cue (D-117) in `nlp/rules.py`, `nlp/lexicons.py`, `collect/crash.py`, `nlp/sentences.py`, with tests and codebook v1.9. Dry run on database copies under `data/dryrun2/` (four variants: old rules, each fix alone, both). The old-rules variant reproduces every committed table. Results: `scratch/egm/correction2.md` (local). Draft update to the correction note: `docs/correction-2-draft.md`.
- Not done, waiting for the author: the real rerun. The real databases, `analysis/tables/` and `eval/reports/` are unchanged on this branch. Not merged into `extension-newcomer-review`.
- A real rerun needs model downloads that are not on this machine (no Hugging Face cache): `all-mpnet-base-v2` (police matching), `biu-nlp/f-coref` (coreference), the DeBERTa zero-shot model and `all-MiniLM-L6-v2` (model labels). Qwen and the spaCy models are present. Until then the 19 new Toronto articles have no police-matching scores, coreference or model labels.
- 2026-12-16, later: the author decided both open points (D-118, D-119). The dry run was repeated on copies for the articles the verb fix touched (`data/dryrun2/both2`): main figure 93.3% (92.0–94.5), 1,838 sentences; 0 crash sentences added or removed by the verb fix. **The real rerun is stopped (D-125): the trained SetFit model was never saved, so the author's rule (fixed pools, fixed trained model, stop if a checkpoint is missing) cannot be met.** Nothing was downloaded. Waiting for the author's choice: retrain with fixed pools and check it against the stored scores, or leave `thematic_frame` and `vru_conduct_any` empty for the 19 new Toronto articles.
- 2026-12-16, evening: third fix, codebook v1.10 (D-130): `hitter` reads what the sentence says the one hitting was doing; general vehicle words. The end model was retrained once, saved, and failed the acceptance checks (D-132), so `thematic_frame` and `vru_conduct_any` stay empty for new articles. Final dry run on copies (`data/dryrun2/final`), with coreference and police matching run on the new articles: main figure 92.3% (91.0–93.5) of 1,838; any-person 90.4%; police-matched 87.7% of 114; 21 interval flips across tables. `docs/correction-2-draft.md` is the one note. Next: the author's approval, then back up, rerun the real databases, update write-up, README, SUMMARY and site, and merge.
- 2026-12-16, night (D-134): the author approved. A blind check of the 19 moved sentences passed (19 of 19). The real databases were backed up (`data/backup/*-pre-D130.sqlite`), rerun, and matched the dry run with 0 differences. Tables, metrics, write-up, README, SUMMARY and site are updated; the full note is `docs/correction-2026-12-16.md`. Open, separate work: why one retraining of the end model does not reproduce the stored conduct and thematic labels (D-132).

- 2026-12-16, night (D-135): `study-correction-2` is merged here locally. The merged rules changed the popup row of 39 of 5,284 study sentences; a blind check of them and the recomputed row figures are in D-135. Row check on 259 sentences (LLM annotator, not a human): 1.9% false, 4.9% counting misses; passes.

- 2026-12-16, late (D-136, D-137): the author's review fixes. The correction note's stale "still excluded" figure is 92.3% (1,723 of 1,866); the documents say which CityNews and CTV differences held in all three versions; `vehicle_when_named.csv` gives 83% (80–85); a popup row checked on fewer than 30 sentences says so. Tests, browser runs, screenshots and the v0.4.0 zip were redone.

## Blockers
- None for the study. Separate open work: why one retraining of the end model does not reproduce the stored conduct and thematic labels (D-132, D-134).

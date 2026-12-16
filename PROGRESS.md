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

## Second study correction, dry run (2026-12-16, branch `study-correction-2`)
- Done: joined verbs (D-116) and the occupant cue (D-117) in `nlp/rules.py`, `nlp/lexicons.py`, `collect/crash.py`, `nlp/sentences.py`, with tests and codebook v1.9. Dry run on database copies under `data/dryrun2/` (four variants: old rules, each fix alone, both). The old-rules variant reproduces every committed table. Results: `scratch/egm/correction2.md` (local). Draft update to the correction note: `docs/correction-2-draft.md`.
- Not done, waiting for the author: the real rerun. The real databases, `analysis/tables/` and `eval/reports/` are unchanged on this branch. Not merged into `extension-newcomer-review`.
- A real rerun needs model downloads that are not on this machine (no Hugging Face cache): `all-mpnet-base-v2` (police matching), `biu-nlp/f-coref` (coreference), the DeBERTa zero-shot model and `all-MiniLM-L6-v2` (model labels). Qwen and the spaCy models are present. Until then the 19 new Toronto articles have no police-matching scores, coreference or model labels.
- 2026-12-16, later: the author decided both open points (D-118, D-119). The dry run was repeated on copies for the articles the verb fix touched (`data/dryrun2/both2`): main figure 93.3% (92.0–94.5), 1,838 sentences; 0 crash sentences added or removed by the verb fix. **The real rerun is stopped (D-125): the trained SetFit model was never saved, so the author's rule (fixed pools, fixed trained model, stop if a checkpoint is missing) cannot be met.** Nothing was downloaded. Waiting for the author's choice: retrain with fixed pools and check it against the stored scores, or leave `thematic_frame` and `vru_conduct_any` empty for the 19 new Toronto articles.
- 2026-12-16, evening: third fix, codebook v1.10 (D-130): `hitter` reads what the sentence says the one hitting was doing; general vehicle words. The end model was retrained once, saved, and failed the acceptance checks (D-132), so `thematic_frame` and `vru_conduct_any` stay empty for new articles. Final dry run on copies (`data/dryrun2/final`), with coreference and police matching run on the new articles: main figure 92.3% (91.0–93.5) of 1,838; any-person 90.4%; police-matched 87.7% of 114; 21 interval flips across tables. `docs/correction-2-draft.md` is the one note. Next: the author's approval, then back up, rerun the real databases, update write-up, README, SUMMARY and site, and merge.
- 2026-12-16, night (D-134): the author approved. A blind check of the 19 moved sentences passed (19 of 19). The real databases were backed up (`data/backup/*-pre-D130.sqlite`), rerun, and matched the dry run with 0 differences. Tables, metrics, write-up, README, SUMMARY and site are updated; the full note is `docs/correction-2026-12-16.md`. Open, separate work: why one retraining of the end model does not reproduce the stored conduct and thematic labels (D-132).

## Blockers
- None.

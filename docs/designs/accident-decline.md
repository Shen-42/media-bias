# Date the decline of "accident" in Toronto crash coverage

- **Author:** kevinchen
- **Status:** Reviewed (five-stage review resolved 2026-12-20)
- **Date:** 2026-12-20
- **Issue:** #8

Decision numbers (D-nn) refer to `docs/decisions.md`. Section numbers (§) refer to `codebook.md`.

## Overview

In the 2023 to 2026 corpus, "accident" names the crash in 0.6% of newsroom-written crash sentences (11 of 1,726; 95% interval 0.2 to 1.2; `analysis/tables/overall_by_text_source.csv`). Ralph et al. (2019) found it in 47% of body sentences in a 2018 sample of United States local news. The corpus starts in 2023, so it cannot say when the word fell out of use in these outlets.

This design collects CityNews Toronto and Global News crash articles for 2019-01-01 to 2022-12-31 into a separate database, the **history corpus** (`data/history.sqlite`). It labels them with the existing rules, unchanged. It then writes the rate of `accident_term` per outlet by quarter and by year for 2019 to 2026, with `voice` and `hitter` as companion series. The sample, the measures and the rule for reading the result are fixed in this document before any rate is computed.

## The Problem

A candidate date exists. Parachute, a Canadian injury-prevention charity, reports that the Canadian Press added an entry against "accident" for road crashes to its style reference, *Caps and Spelling*, in 2021. That is Parachute's account. The issue asks whether a Canadian Press source confirms it and whether usage in the corpus changed around then.

Three things need handling:

- **The window is fixed in config.** `collect.discover` and `collect.fetch` read 2023-01-01 to 2026-10-31 from `config/config.toml`.
- **Global's sitemap index is gone.** `collect.discover.global_news` reads `https://globalnews.ca/sitemap-index-2.xml`, which returned 404 on 2026-12-20. Numbered pages (`sitemap-<n>.xml`) still return 200, but the site has renumbered them since the main crawl: January 2023 was on page 1917 then and is on page 900 now.
- **The rules were tuned on 2023 to 2026 text.** The rule for `accident_term` skips charge names such as "failing to remain at the scene of an accident" (D-69) and "leaving the scene of an accident" after a charge cue (D-108). Older text may use the word in ways those exclusions were not written for.

## Goals

- Collect crash articles of CityNews Toronto and Global News for 2019 to 2022 with the existing fetcher and its rules (robots.txt, per-domain delay, the project user agent), in a crawl that survives the session and resumes.
- Label them with the existing crash rules.
- Write three tables and one plot: `accident_term`, `voice` and `hitter` by outlet and quarter, the same by outlet and year, and a coverage table for the history corpus.
- Check the charge-name exclusions on older text with a sample read by an LLM annotator, not a human.
- Record whether a Canadian Press source confirms the entry and its date.
- Report timing in `docs/writeup.md` as descriptive, as D-47 does for Bill 212.

## Non-Goals

- No change to `nlp/rules.py`, the lexicons or `codebook.md`. If older text seems to need a rule change, the pull request describes it and does not apply it.
- No causal claim about the Canadian Press entry.
- No change to the main tables, the main database or the extension's reference figures.
- No CTV: its sitemaps start in 2025, so it has no articles before 2025.
- No newspapers (Star, Sun, Globe). That task stays open for issue #7.
- No police-release matching, coreference, Qwen, NLI or trained model on the history corpus. The measures here need the rule labels only.
- No archive copies of outlet pages. D-20 and D-46 bar them for outlets that block scripted access. The reason here is different: archive coverage is uneven by year, which would bias a time series.

## Open Questions

- **Global page walk.** With the index gone, the design reads a fixed band of numbered sitemap pages (see "Collection and labelling"). robots.txt does not disallow them (checked 2026-12-20). The main crawl's recorded page list cannot seed the walk, because the pages were renumbered. The author may prefer to wait for the index to return. The pull request lists this.
- **Slugs with "accident" only.** The slug filter never matched "accident" alone (see Risks and limits). The main series counts those URLs and does not fetch them. A follow-up added on 2026-12-20 fetches them into a separate database for a sensitivity table (see "Accident-only slugs: sensitivity").

## Critical User Journeys

### CUJ 1: Collect the history corpus

- **Given** `data/corpus.sqlite` exists.
- **When** the author runs `nohup ./run_history.sh collect > data/logs/history_collect.log 2>&1 &`.
- **Then** the script discovers URLs for both outlets, marks the ones the main corpus already fetched, and fetches the rest. If the machine restarts or the session ends, the same command continues: no URL with a recorded status is requested again, and a request in flight at the interruption is repeated once. A second copy of the command refuses to start while the first runs.

### CUJ 2: Label and write the tables

- **Given** `./run_history.sh status` reports the crawl complete.
- **When** the author runs `./run_history.sh label` and then `python -m analysis.accident_trend`.
- **Then** the three CSVs and the SVG are written. If the completeness check fails, the script prints each failed condition, writes nothing and exits non-zero.

### CUJ 3: Check progress

- **Given** the crawl is running or stopped.
- **When** the author runs `./run_history.sh status`.
- **Then** it prints, per outlet, sitemap pages done of expected, crash URLs by status, and the estimated hours left at the outlet's delay.

### CUJ 4: Check the charge-name exclusions

- **Given** the completeness check passes and `label` has run.
- **When** the author runs `python -m eval.history_accident_check sample`, an LLM annotator labels the packet, and the author runs `merge` and `report`.
- **Then** `eval/reports/history_accident_check.csv` holds one row per stratum with counts, shares and Wilson intervals. Sentence text stays under `data/`.

## Technical Plan (Architecture)

```
sitemaps ─► collect.history discover ─► discovered_urls ─► collect.history skip-known ─► collect.fetch
                                                                                             │
   data/history.sqlite ◄─────────────────────────────────────────────────────────────────────┘
        │  nlp.sentences (sentences, rule labels) ─► collect.crash (scope, article type)
        │  ─► collect.dedupe (wire groups) ─► nlp.overlap (text source)
        ├─► analysis.accident_trend ◄── data/corpus.sqlite (read-only)
        │        └─► accident_by_quarter.csv, accident_by_year.csv, history_coverage.csv, accident_by_quarter.svg
        └─► eval.history_accident_check ─► data/eval/history_accident/ (packet, key) ─► eval/reports/history_accident_check.csv
```

### Analysis rule (fixed before results)

This follows D-86 and D-95, which each fixed a rule before looking at results. Nothing here depends on what the Canadian Press check finds.

**Outlets and dates.** `citynews` and `global`. 2019-01-01 to 2022-12-31 comes from the history corpus and 2023-01-01 to 2026-10-31 from `data/corpus.sqlite`, opened read-only. 2026 and 2026Q4 are partial (to October).

**Selection.** The slug filter and fetch tiers are the existing ones: a URL is a crash candidate when its slug matches `collect.discover.CRASH_SLUG`; tier 1 slugs name a pedestrian, cyclist or strike, tier 2 only "crash" or "collision", and other matches are skipped (D-32, D-38, D-44). In-scope articles are those `collect.crash` marks as Toronto crash articles.

**Unit.** Crash sentences (§1.1) in the body of initial reports (the first report of a crash, not a follow-up), with `text_source` not `quoted`. This is the unit of `analysis/tables/year_by_outlet.csv` (`body_all` in `analysis.aggregate.build_tables`). Headlines form a second series. The unit pools newsroom and police-matched text, as §10 does for corpora without police matching, because the history corpus has no police releases. It does not apply §10's restriction to articles whose headline is a crash sentence. In 2023 to 2026 body text the rate is 11 of 1,726 newsroom sentences and 0 of 114 police-matched sentences (Wilson interval 0 to 3.3%); the intervals overlap.

**Wire copy.** A wire group is a set of articles whose bodies are near-duplicates (`collect.dedupe`, D-34). The main database also holds CTV, so its stored groups can include a CityNews story matched only by a CTV copy. For this analysis the groups are recomputed in memory with `collect.dedupe.groups` over the crash articles of the two outlets, in both databases together. Nothing is written back. The **primary series** is body text of articles in no wire group. Body text with wire stories and headlines are secondary.

**Measures.** All come from stored rule labels (`labels.source = 'rule'`, written by `nlp.sentences` from `nlp/rules.py`).

| Measure | Definition | Denominator |
| --- | --- | --- |
| `accident_term` | "accident" names the crash (§2.5); charge names are excluded | unit sentences |
| `voice_agentless_passive`, `voice_passive_with_agent`, `voice_active`, `voice_intransitive`, `voice_nominal` | `voice` of the impact clause (§2.1) | unit sentences |
| `vehicle_word`, `driver` | `hitter` is `vehicle`, or `driver` (§3.2), named as in `analysis.hitter_measures` | unit sentences whose `hitter` is set and not `unclear` |
| `article_any_accident_word` | the article has a non-quoted body sentence matching `\baccidents?\b`, crash sentence or not | in-scope initial reports |
| `article_accident_term` | the article has a unit sentence with `accident_term` | in-scope initial reports |

The last two are a bracket, not codebook labels. The first needs no parse and no exclusion and is an upper bound on the second. If both fall together, the charge-name exclusions and the crash-sentence filter cannot explain the fall.

**Time groups.** The calendar quarter and the calendar year of `published`. The baseline is 2019, the earliest year collected. Parachute's 2021 is marked on the plot and plays no part in the rule.

**Intervals.** Each cell has a 95% bootstrap interval over articles (`analysis.aggregate.rate_ci`: 1,000 resamples, seed 0) and a Wilson 95% interval over sentences. A bootstrap interval around a rate of exactly 0 has no width, so D-108 used a Wilson interval for a 0 of 404 cell. Sentences in one article are not independent, so the Wilson interval is a second guard, not the reported interval.

**Reading rule.**

1. **Completeness.** No table is written unless every condition in "Completeness check" below holds.
2. **Small cells.** A quarter or year cell with fewer than 10 articles is flagged `small` and is not read, because a bootstrap over fewer than 10 articles rests on too few clusters.
3. **Differ.** Two cells differ only when their bootstrap intervals do not overlap and their Wilson intervals do not overlap. Otherwise no difference is claimed.
4. **Fall.** For each outlet, on the primary series, each later year is compared with 2019. If no year differs from 2019 and is lower, the write-up says the corpus does not show a fall for that outlet, and gives the 2019 and 2025 rates with intervals. It does not say the rate was already low.
5. **Timing.** Otherwise the write-up names the first year from which every later year that is not small differs from 2019 and is lower. Timing is read by year only. The quarter table and the plot are descriptive: quarter cells hold about 25 articles for CityNews and fewer than 10 for Global after mid-2024, too few to date a change.
6. **Seam.** If the year named in rule 5 is 2023, the change sits where the database, the discovery route and the wire population change. The write-up reports it as not separable from the change of corpus.
7. **Lower bound.** The write-up states that the slug filter can only understate early use of the word (see Risks and limits), so a fall is conservative and "does not show a fall" is not evidence of none.
8. **Secondary series and bracket.** The write-up says whether the with-wire body series, the headline series and the two bracket measures give the same answer under rules 4 and 5, and gives the rows where they do not.
9. **Companion series.** `voice` and `hitter` rates are reported in the same tables and plot. For each, the write-up says whether 2019 and 2025 differ on the primary series. A difference is worded as "may come from a change in framing, in the sample or in how the rules fit older text; this design cannot tell which". Fourteen comparisons are made (seven measures, two outlets), and D-90 found non-overlaps at near-chance rates, so one or two are expected by chance.
10. **No cause.** A date is reported next to the Canadian Press entry as timing only.

**Completeness check.** `collect.history.problems` returns a list that must be empty:

- Every expected sitemap page of both outlets is recorded as read (table `sitemaps_expected` against `sitemaps_done`).
- No crash URL has status `new`.
- No crash URL has status `failed:blocked…`.
- For each outlet, `failed:*` URLs are at most 5% of fetched plus failed URLs.
- Every fetched article has an `is_crash` value, and every in-scope article has sentences with a `text_source`.
- The main database exists and holds in-scope articles for both outlets.

Wire groups span both outlets, so the check covers both together.

**Charge-name check.**

- **Population.** Sentences of in-scope initial reports in the history corpus, headline or body, not `quoted`, that match `\baccidents?\b`. This is the population the series draws on.
- **Strata, by what the rules did.** `counted`: the rule set `accident_term`. `charge_excluded`: not counted, and the sentence holds a `lexicons.CHARGE_ACCIDENT_RE` match or a `lexicons.LEAVE_SCENE_RE` match after a `lexicons.CHARGE_CUE_RE` match (the D-69 and D-108 patterns, applied to the sentence text). Matching sentences in neither stratum are counted, not sampled: they are sentences the rules do not treat as crash sentences, and the bracket measure `article_any_accident_word` bounds what they could add.
- **Draw.** Up to 100 per stratum, the whole stratum if smaller, with `random.Random(20261220)` over sorted sentence IDs.
- **Annotator.** One LLM annotator, not a human, given §1.1 and §2.5 of `codebook.md` and the sentences only. It answers two yes/no questions per sentence: is "accident" part of the name of an offence (`charge_name`), and does the writer use "accident" for a road crash (`accident_for_crash`). The key file, not the packet, holds each sentence's stratum.
- **Report.** Per stratum: size, sample size, and the error share with a Wilson interval. In `counted` the error is a sentence the annotator calls a charge name or not about a road crash (wrongly counted). In `charge_excluded` it is a sentence the annotator says is not a charge name and does use the word for a crash (wrongly excluded). The report also gives stratum size times error share as the implied number of sentences.
- **Reading.** The write-up gives both error shares with intervals and the implied sentence counts next to the series, and says whether adding the implied wrongly excluded sentences to the 2019 numerator, or removing the implied wrongly counted ones, would change the answer under reading rule 4. No threshold is set. One annotator read the sample and no agreement was measured.
- The rules stay as they are whatever the result.

**Canadian Press check.** A manual step with no code. Sources tried on 2026-12-20: the Canadian Press's own pages on its style guides and *Caps and Spelling*, and Parachute's report of the change. "Confirmed" needs a Canadian Press page or publication that states the entry; the date needs the same. The outcome is recorded in `docs/decisions.md`, in a new row of the "Reporting guidelines" table of `docs/related-work.md` and in the write-up, as one of: confirmed with date, entry confirmed without date, or not confirmed from a Canadian Press source. The time groups do not change with the outcome.

### Collection and labelling

**Data root.** The code resolves `data/` against its checkout. The work runs in a git worktree whose `data` is a symlink to the main checkout's `data/`, so both databases and `data/raw/` live in the main checkout. Raw pages are named by URL hash, so history pages do not overwrite main-corpus pages.

**Discovery** is `python -m collect.history discover <outlet>`. It lists the sitemap pages to read, stores the list in `sitemaps_expected`, and passes it to `collect.discover._walk`, which records each page read in `sitemaps_done`, leaves a failed page for the next run (D-43) and resumes. `collect/discover.py` is not changed.

- **CityNews.** The post sitemaps listed in `https://toronto.citynews.ca/sitemap.xml` (80 pages reaching 2006, checked 2026-12-20). URLs carry their date, so only URLs dated inside the window are stored.
- **Global.** Pages 645 to 915 of `https://globalnews.ca/sitemap-<n>.xml`. On 2026-12-20, 21 pages between 600 and 910 were requested and all returned 200 with 1,000 URLs in article-ID order: page 660 held articles created in late December 2018 and page 900 began on 2023-01-05. The band adds about 15 pages on each side. The walk fails, and so the completeness check fails, if page 645 holds no URL last modified before 2019-01-01 or if page 915 holds any URL last modified before 2023-01-01. Global URLs have no date, so every crash-candidate `/news/` URL last modified on or after 2019-01-01 is stored, and the article's own date decides after the fetch.
- **Accident-only slugs.** URLs whose slug contains "accident" and does not match `CRASH_SLUG` are stored with the hint `accident_slug` and are not fetched into `data/history.sqlite`. `history_coverage.csv` counts them. The sensitivity follow-up fetches them into `data/history_slugs.sqlite`.

**Skip known.** `collect.history skip-known` marks history URLs that the main corpus already has as `fetched` with `skipped:in_main_corpus`, so they are not requested again. URLs the main corpus skipped as out of its window stay `new`: they may date from 2019 to 2022.

**Fetch** is `collect.fetch`, with three new flags that default to today's behaviour: `--start` and `--end` (default: the config window) and `--stop-on-blocked N` (default: off). With the flag, N refusals in a row (403, challenge page) stop the run, set those URLs back to `new` and exit non-zero, so the crawl does not keep requesting a site that refuses it. The history crawl passes `--retry-failed` and `--stop-on-blocked 5`. Global runs first (2 s delay), then CityNews (10 s).

**Size.** The main corpus holds 700 to 1,800 crash-candidate URLs a year for CityNews and 700 to 3,500 for Global. At that rate the history fetch is about 6,000 URLs and 17 hours for CityNews and up to 14,000 URLs and 8 hours for Global. `status` prints the actual queue and hours once discovery ends.

**Labelling** is `./run_history.sh label`: `nlp.sentences` (splits sentences and writes the rule labels), `collect.crash` (Toronto and crash scope, article type), `collect.dedupe` (wire groups) and `nlp.overlap` (text source), each with `--db data/history.sqlite`, which these modules already accept. The history corpus has no police releases, so `nlp.overlap` scores nothing and sets every sentence to `quoted` or `newsroom`. Each step is its own process, so one model is in memory at a time.

### Analysis outputs

`python -m analysis.accident_trend` runs the completeness check and then writes four files. It takes `--main`, `--history` (defaults `data/corpus.sqlite`, `data/history.sqlite`) and `--out` (default: the repo root), so tests write to a temp directory.

`analysis/tables/accident_by_year.csv` and `analysis/tables/accident_by_quarter.csv` share these columns, in this order:

| Column | Content |
| --- | --- |
| `outlet` | `citynews` or `global` |
| `series` | `body_no_wire` (primary), `body_with_wire`, `headline`, or `article` for the two bracket measures; the quarter table holds `body_no_wire` only |
| `year` or `quarter` | `2019` to `2026`, or `2019Q1` to `2026Q4` |
| `measure` | a name from the Measures table |
| `rate`, `ci_lo`, `ci_hi` | rate and bootstrap interval over articles |
| `wilson_lo`, `wilson_hi` | Wilson interval over units |
| `k`, `n_units`, `n_articles` | positive units, units, and articles with at least one unit |
| `small` | 1 when `n_articles` is under 10 |

A cell with no unit has no row. The 2023 to 2026 `accident_term` rows of `body_with_wire` must equal those of `year_by_outlet.csv`, except that wire groups here are recomputed and do not enter that series.

`analysis/tables/history_coverage.csv` has one row per outlet and year with: crash URLs `fetched`, `failed`, `skipped_out_of_window`, `skipped_slug_noise`, `skipped_in_main_corpus` (history years only; the year is the URL date for CityNews and the last-modified year for Global, named `url_year_basis`), `accident_only_slugs`, then by year of `published`: `articles`, `in_scope`, `initial`, `crash_sentences_per_initial`, `share_in_wire_group`, `share_tier1`, and for CityNews `share_quarter_mismatch` (articles whose `published` and URL date fall in different quarters). Articles with no `published` date are one extra row per outlet with year `none`.

`analysis/figures/accident_by_quarter.svg` is in a new committed directory, which the script creates. The figure is embedded in `docs/writeup.md`, which is read on GitHub, so it must be a static image. The dashboard's altair cannot export an image without a package that is not installed, and the site's figures are HTML, so the SVG is written as text. Layout: 960 by 460 units; two rows (CityNews, Global) and three columns (`accident_term`, `voice_agentless_passive`, `vehicle_word`); the primary series by quarter; the y axis starts at 0 and its top is set per column by the rule below, with ticks at 0, half the top and the top; the x axis has a tick and label at the first quarter of each year; each cell is a dot with a vertical bar for the bootstrap interval; a hollow dot marks a small cell; a quarter with no row has no mark; a dashed vertical line at 2021Q1 is labelled "2021" in the first column; one ink colour; numbers are written with two decimals so the file is stable.

**Y axis (changed on 2026-12-20, before any history table existed; D-154).** The first design fixed the axis at 0 to 100% in every panel. Rates of `accident_term` in 2023 to 2026 are in single digits, and on that axis they sit on the baseline with intervals too short to see. The rule now is: for each column, take the highest upper interval bound among the column's cells that are not small, both outlets together. The axis top is the smallest of 5%, 10%, 20%, 50% and 100% that is at or above it, so a bound of exactly 5% gives a 5% axis. A column with no cell that can be read uses 5%. Both rows of a column share the top, so the two outlets can be compared within a measure. Columns can differ, and the legend says so: the same dot height is a different rate in another column. Small cells do not set the scale, because they are not read. A small cell's bar is cut at the panel top, and a small cell whose rate is above the top is drawn as a hollow triangle on the top edge. The rule is a formula of the plotted cells and involves no choice made after seeing them.

### Accident-only slugs: sensitivity

Added on 2026-12-20, before any history table existed (D-156). The author asked for the 821 accident-only slugs of 2019 to 2022 (448 CityNews, 373 Global) to be fetched with the same fetch rules, reported in a separate table, kept out of the main series, and for the same kind of slug to be counted in 2023 to 2026.

**Separate database.** `data/history_slugs.sqlite`. `python -m collect.history slugs-init` opens `data/history.sqlite` read-only and copies its `accident_slug` rows, with status `new`. It uses no network. Every slug command and every label step writes to the slug database only. `data/history.sqlite`, the three main tables and the figure do not change, and the verification checks that.

**Fetch.** `collect.fetch <outlet> --db data/history_slugs.sqlite --topic accident_slug --start 2019-01-01 --end 2022-12-31 --retry-failed --stop-on-blocked 5`, Global then CityNews: the project fetcher, robots.txt, the configured delays and the one user agent. `./run_history.sh slugs` takes the lock that `collect` takes, so it cannot start while the main crawl runs and each domain sees one fetcher.

**Label.** The four steps of `./run_history.sh label`, with `--db data/history_slugs.sqlite`. The crash and Toronto filters decide which of these articles are in scope. Nothing is tuned.

**Completeness.** `history.slug_problems` applies the fetch and label checks of `history.problems` to the `accident_slug` URLs: none is `new` or `failed:blocked`, failed URLs are at most 5% of fetched plus failed per outlet, every stored article has the crash filter, and every in-scope article has sentences with a text source. `analysis.accident_slugs` writes nothing unless both this check and the main check pass. If the 5% rule trips, the threshold stays, failures are reported by outlet and quarter, and the work stops.

**Samples.** `main` is the main series' sample. `with_accident_slugs` adds the in-scope articles of the slug database to 2019 to 2022. Wire groups for it are found again in memory over all three databases. No accident-only slug is fetched for 2023 to 2026, so those years hold the same articles in both samples. A later-year cell of the no-wire series can still differ if a slug article is a near-duplicate of a later article, because that later article then joins a wire group. `analysis.accident_slugs` prints every later-year row that differs between the samples, and the write-up reports them. The script refuses to run if the slug database does not hold every accident-only slug URL of the history corpus.

**Later-window count.** `python -m collect.history slugs-later <outlet>` reads sitemaps with the project fetcher and stores accident-only slugs of 2023-01-01 to 2026-10-31 in the slug database with the hint `accident_slug_later`. They are counted and never fetched.

- CityNews: every post sitemap is read again, and a URL counts by the date in its path.
- Global: the numbered pages after the band, from page 916 until the first page that does not return 200 or that lists no URL, and never past page number 1,500. A `/news/` URL counts when its last-modified date is from 2023-01-01 to 2026-10-31 or is missing, and its year is the last-modified year. A URL with no last-modified date is counted in a `none` row. The walk is complete for Global only if it ended on a 404.
- Global's band pages 900 to 915 also hold 2023 URLs. Those are in the slug fetch, which skips them as out of window. Pages are in article-ID order, so an out-of-window URL from the upper half of the band (a page number above 780) was published after 2022. The count adds those URLs to Global's later rows, by last-modified year, so 2023 is not short by the band's last pages.
- A refusal stops the walk, is not retried, and the count is reported as incomplete. So is a network error. A page that fails is not recorded as read.
- `LIMIT=n ./run_history.sh slugs` is a smoke run and skips this walk.

**Outputs** of `python -m analysis.accident_slugs`:

- `analysis/tables/accident_slug_sensitivity.csv`: `outlet`, `sample`, `series`, `year`, `measure`, then the rate and interval columns of `accident_by_year.csv`. Rows: `accident_term` for `body_no_wire` and `body_with_wire`, and the two article measures for `article`; all years.
- `analysis/tables/accident_slug_counts.csv`: `outlet`, `window`, `year`, `year_basis`, `found`, `fetched`, `failed`, `out_of_window`, `articles`, `in_scope`, `initial`, `pages_read`, `walk_ended`. For 2019 to 2022 there is one `all` row per outlet with the URL counts and the article counts, and one row per publication year with the article counts (`none` for stored articles with no date, which are in no sample). For 2023 to 2026 there is one row per year, a `none` row and an `all` row, with `found` only; the `all` row also has the pages read and how the walk ended.

**Reading (fixed before results).** For each outlet the write-up gives the 2019 `accident_term` rate of the primary series under both samples, and says whether reading rules 4 and 5 give the same answer under `with_accident_slugs` as under `main`. The `with_accident_slugs` sample is selected on the word being measured, in the early period only, so it is not a second series and its early rates are not compared with 2023 to 2026 as a finding. The later-window count shows how many such URLs the later years would add. The main series stays the reported result.

## Alternatives Considered

- **A. Archive copies for the early years.** Not chosen: archive coverage is uneven by year.
- **B. Add a second window to `config/config.toml`.** Not chosen: flags on one module leave every main-corpus command as it is.
- **C. Wait for Global's sitemap index.** Not chosen in this draft; see Open Questions.
- **D. Read a partial crawl.** Not chosen: fetch order is tier 1 first and then by date, so a partial crawl is skewed in time. The completeness check removes that bias; failed URLs are reported by year.
- **E. Months as time cells.** Not chosen: the 2023 to 2026 quarters already include cells under 10 articles (`analysis/tables/coverage_by_quarter.csv`).
- **F. Periods built around 2021.** Not chosen: the task is to date the fall, and periods around a candidate date presuppose it.
- **G. Fetch accident-only slugs into the main series.** Not chosen: the later period never fetched them, so the two periods would be selected differently. The count is reported so the size of the gap is visible, and the follow-up reports them in a separate table.

## Risks and limits

- **Slug selection.** `CRASH_SLUG` has no "accident". A story whose slug says "accident" with no pedestrian, cyclist, crash or collision word was never stored, in either period. Slugs come from headlines, so the loss grows when the word was more common, and it lowers early rates most. Mitigation: reading rule 7 and the count of such slugs.
- **Survivorship and edits.** Pages are fetched in 2026. Removed stories are lost unevenly by year, and the text is the current version. Mitigation: failed URLs by year in the coverage table; stated in the write-up.
- **Dating.** `published` comes from page metadata. Mitigation: the CityNews check against URL dates. Articles with no date are stored but are out of scope, and are counted.
- **Seam.** Reading rule 6.
- **Two outlets**, no police-matched split before 2023, and rules tuned on 2023 to 2026 text. Mitigation: the charge-name check and the bracket measures; stated in the write-up.
- **Crawl stops.** Mitigation: the lock, `--stop-on-blocked`, resume, and the completeness check.

## Non-Functional Requirements

- **Copyright.** Article text, HTML and SQLite stay under `data/`. Committed files hold rates, counts and sentence IDs.
- **Politeness.** `Fetcher` unchanged: robots.txt, 10 s for CityNews and 2 s for Global, the project user agent. A 403 or challenge page is never retried another way.
- **Memory.** One spaCy model at a time; no other model.
- **Unattended run.** `nohup`, `caffeinate -i` as in `run_pipeline.sh`, a lock directory, logs in `data/logs/`.
- **No LLM in the pipeline.** The annotator is used for evaluation only.

## Detailed Implementation Plan

The work runs in three phases. The author is away, so the agent doing the work runs each step, including the crawl.

### Phase 1: collection code, then start the crawl

1. **`collect/fetch.py` (modify).** Add `--start` and `--end` (default: the config window) and `--stop-on-blocked N` (default 0, off). With N set, N `Blocked` results in a row set those N URLs back to `new`, print the reason and exit with status 3. No other change.
2. **`collect/history.py` (new).**
   - Constants: `WINDOW = ("2019-01-01", "2022-12-31")`, `GLOBAL_PAGES = (645, 915)`, `ACCIDENT_SLUG`, `MAX_FAILED_SHARE = 0.05`.
   - `expected_maps(f, outlet) -> list[str]`: the CityNews post sitemaps from its index, or the Global page URLs of the band.
   - `keep(outlet)`: the per-page filter passed to `collect.discover._walk`. It keeps crash-candidate URLs (for Global, `/news/` URLs only) and accident-only slugs, and raises on a band-edge failure so the page is not recorded as read.
   - `discover(f, con, outlet)`: store `expected_maps` in `sitemaps_expected` (created if absent), then call `_walk` with the window. Accident-only slugs are stored with `topic_hint = 'accident_slug'`.
   - `skip_known(con, main_path) -> int`.
   - `status(con) -> list[dict]`: per outlet, pages read of expected, crash URLs by status kind (the first two parts of the status, such as `failed:blocked` or `skipped:in_main_corpus`), and hours left at the outlet's delay.
   - `problems(con, main_path) -> list[str]`: the completeness check.
   - Subcommands `discover`, `skip-known`, `status`. The main database is opened as `sqlite3.connect("file:<path>?mode=ro", uri=True)`; a missing file is an error.
3. **`run_history.sh` (new, executable).** Uses `PY=${PY:-.venv/bin/python}`, `caffeinate -i`, `HF_HUB_OFFLINE=1` and `TRANSFORMERS_OFFLINE=1` as `run_pipeline.sh` does, and creates `data/logs/`.
   - `collect`: take the lock (`mkdir data/history.lock`, removed on exit; refuse to start while the process named in it is alive); discover both outlets; skip-known; fetch Global, then CityNews, each with `--db data/history.sqlite --start 2019-01-01 --end 2022-12-31 --retry-failed --stop-on-blocked 5`. `LIMIT=n` in the environment passes `--limit n`, for a smoke run. The script stops at the first step that exits non-zero. A sitemap page that fails is reported and read on the next run; it does not stop the fetch.
   - `label`: `nlp.sentences`, `collect.crash`, `collect.dedupe`, `nlp.overlap`, each with `--db data/history.sqlite`.
   - `status`: `collect.history status`.
4. **`tests/test_fetch_window.py` (new).** A fake fetcher and a temp database, calling `collect.fetch.main` with patched `sys.argv`: an article dated inside `--start`/`--end` but outside the config window is stored; one outside is `skipped:out_of_window`; five blocks in a row stop the run with those URLs `new`; without the flag a block is recorded as `failed:blocked` and the run continues.
5. **`tests/test_history.py` (new).** A fake fetcher that maps each URL to a status and body. Cases: CityNews URLs inside the window are stored and others are not; Global `/news/` URLs last modified on or after the start are stored; an accident-only slug gets its own hint and a crash slug keeps `crash`; a first band page with nothing last modified before the start fails and is not recorded; a last band page with a URL last modified before 2023 fails; a 504 page is not recorded and a rerun reads it; `skip_known` marks URLs the main database has as `fetched` and leaves alone URLs the main database marked `skipped:out_of_window`; `problems` names each failed condition in turn and is empty on a complete fixture; `status` counts.
6. **Docs for this phase.** `docs/decisions.md`: one line per judgment call made so far, numbered from the next free D-number (the separate database and window; the Global page band; accident-only slugs counted and not fetched; `--stop-on-blocked`; the Canadian Press check outcome; the reading rule fixed before results). `docs/development.md`: how to run, check and resume the crawl. `docs/sources.md`: the Global sitemap change, as observed on 2026-12-20.
7. **Smoke run, then the crawl.** `LIMIT=3 ./run_history.sh collect`, then `./run_history.sh status`: at least one article per outlet is stored with a 2019 to 2022 date. Then the full `collect` under `nohup`.

### Phase 2: analysis code, on fixtures

8. **`analysis/accident_trend.py` (new).**
   - `load_both(main_path, history_path)`: `analysis.aggregate.load` on each database (the main one read-only), kept to the two outlets, with rule label `hitter` added.
   - `wire_groups(docs)`: `collect.dedupe.groups` over the crash articles of both databases.
   - `unit_frames(arts, sents, groups) -> dict[str, DataFrame]`: one frame per series, with 0/1 measure columns.
   - `series(frame, by, measures) -> DataFrame`: `analysis.aggregate.rates` plus `k`, the Wilson columns (`nlp.score.wilson`) and `small`.
   - `differs(a, b) -> bool`: true only when the bootstrap intervals are disjoint and the Wilson intervals are disjoint; bounds that touch count as overlap; a missing value gives false.
   - `first_lower_year(cells) -> str | None`: reading rules 4 and 5 on one outlet's year cells for one measure.
   - `coverage(history_con, arts, body, wire) -> DataFrame`.
   - `svg(quarter_table) -> str`.
   - `main(argv)`: completeness check, then write.
9. **`eval/history_accident_check.py` (new).** It follows `eval/extension_rows.py` (sample, merge, report), on `data/history.sqlite`.
   - `sample`: refuses to run while `problems` is not empty. Writes `data/eval/history_accident/packet.jsonl` (`item`, a running number in shuffled order, and `text`) `key.csv` (`item`, sentence ID, stratum) and `population.csv` (the size of each stratum). A wire story enters once, through its earliest copy.
   - `merge`: reads `data/eval/history_accident/annot.jsonl`, or the file given with `--answers` when the annotator cannot write under `data/` (`item`, `charge_name`, `accident_for_crash`, each `yes` or `no`; any other value is an error) and writes `eval/history_accident_check_labels.csv` (sentence ID, stratum, the two labels, `annotator = claude-subagent`).
   - `report`: writes `eval/reports/history_accident_check.csv` (stratum, size, sampled, errors, share, Wilson bounds, implied sentences).
   - The annotator is a subagent started by the agent doing the work, given the packet and codebook §1.1 and §2.5 only.
10. **`tests/test_accident_trend.py` (new).** Hand-built frames and two temp databases: `differs` on disjoint, touching and missing intervals; a 0 of n cell against a small positive cell does not differ by the bootstrap alone; `first_lower_year` returns the right year for a step down, `None` for no fall, 2023 for the seam case, and skips small years; wire groups span both databases; `series` columns and the `small` flag; `coverage` on a small fixture; `main` writes nothing and exits non-zero when `problems` is not empty; the SVG parses as XML and has one dot per quarter row.
11. **`tests/test_history_accident_check.py` (new).** One positive and one negative sentence for each stratum pattern; the draw is the same on a second call; the packet has no stratum and no sentence ID; `merge` rejects a bad value; `report` on a hand-built merge.

### Phase 3: label, check, write up (after the crawl completes)

12. `./run_history.sh label`, then `python -m analysis.accident_trend`.
13. The charge-name check: `sample`, the annotator, `merge`, `report`.
14. **Docs.** `docs/method.md`: a short section on the history corpus and the reading rule. `docs/related-work.md`: one new row in the "Reporting guidelines" table for the Canadian Press entry, saying it is known from Parachute's December 2021 report and was not confirmed from a Canadian Press source. `docs/writeup.md`: a subsection titled `"Accident" by year, 2019 to 2026`, written from the tables by the reading rule, with the figure, the limits and the charge-name check. `docs/decisions.md`: any call made in this phase.
15. **Committed outputs:** the three tables, the SVG, `eval/reports/history_accident_check.csv`, `eval/history_accident_check_labels.csv`.

If the crawl has not finished when phases 1 and 2 are done, phase 3 stays open: the pull request says "Refs #8", gives the progress and the command to resume.

## Verification Plan

- `ruff check .`, `ruff format --check .` and `HF_HUB_OFFLINE=1 pytest -m "not models"` pass. The new tests use no network and no model.
- `git diff origin/main -- nlp/rules.py nlp/lexicons.py codebook.md` is empty.
- After a run, `git status` shows nothing under `data/`, and `analysis/tables/year_by_outlet.csv` is unchanged.
- The SHA-256 of `data/corpus.sqlite` is the same before and after `analysis.accident_trend` runs.
- The 2023 to 2026 `body_with_wire` year cells for `accident_term` equal the rows of `year_by_outlet.csv` for the two outlets.
- `./run_history.sh status` on the real crawl matches the log's last counts.

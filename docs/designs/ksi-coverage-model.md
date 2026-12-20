# Model which KSI crashes get news coverage

- **Author:** kevinchen
- **Status:** Reviewed (five-stage review resolved 2026-12-20)
- **Date:** 2026-12-20
- **Issue:** #9

Decision numbers (D-nn) refer to `docs/decisions.md`. KSI means "killed or seriously injured": the City of Toronto open dataset of collisions in which police recorded a death or a serious injury.

## Overview

The corpus holds crash articles from three Toronto outlets (CityNews Toronto, CTV News Toronto, Global News) for 2023-01-01 to 2026-10-31. About a quarter of the pedestrian and cyclist KSI collisions in that window have a linked initial report, the first report of a crash as opposed to a follow-up: 175 of 661 (`analysis/tables/ksi_coverage.csv`). The write-up gives that rate split by severity and by mode, one split at a time.

This design adds one logistic regression of coverage on severity, mode, victim age, time of day and neighbourhood income, so each predictor is read with the others held fixed. It writes a table of odds ratios with 95% bootstrap intervals. The write-up then reports which intervals exclude an odds ratio of 1 and which include it.

The sample, the outcome, the predictors, the model and the reading rule are fixed in this document before any coverage rate by age, time of day or income is computed. The outcome numbers computed so far are the count of covered collisions per candidate sample, which the issue asks for before predictors are chosen, and the splits by severity, mode and year that `ksi_coverage.csv` already publishes.

## The Problem

`analysis/ksi_link.py` links initial reports of Toronto crashes to KSI collisions by a rule fixed before results (D-95): the report was published 0 to 2 days after the collision and its text names the collision's first street and, when the record has one, a cross street. `ksi_coverage.csv` gives the share of collisions with at least one linked report, overall and by severity, mode and year.

Those splits cannot separate predictors that move together. Fatal collisions are covered more often (54% against 21%), so if age and severity are related, an age split would partly repeat the severity split. The issue asks for one model with all predictors.

Coverage by "any outlet" also mixes two things. CTV's sitemaps start in 2025, so it has no articles before then, and Global published few Toronto crash briefs after mid-2024 (D-68). CityNews is the only outlet with articles across the whole window. The issue asks to restrict the sample to CityNews or to the window all outlets share.

## Goals

- Add victim age, time of day and neighbourhood income to the collision table, from `data/external/ksi/ksi.csv` and the City of Toronto neighbourhood profiles.
- Fit one logistic regression of CityNews coverage on the predictors.
- Write odds ratios with 95% bootstrap intervals to `analysis/tables/`.
- Report in `docs/writeup.md` which predictors have intervals that exclude an odds ratio of 1 and which do not, with the limits of the data.
- Add two studies of which deaths get news coverage to `docs/related-work.md`, each with only what was read of it: Christensen's dissertation on gatekeeping in coverage of pedestrian and cyclist deaths, and White, Stuart and Morrissey (2021) on coverage of homicide victims in Chicago.

## Non-Goals

- No causal claim. The model describes which recorded collisions have a linked CityNews report.
- No change to the link rule (D-95), to `ksi_coverage.csv` or to `eval/reports/ksi_label_check.csv` (the check of article labels against police records).
- No victim sex or race: the KSI file has neither column.
- No model of how a crash is framed once covered.
- No new dependency.

## Open Questions

None blocks the work. Two choices that the author may want to revisit are logged as decisions and listed in the pull request: age 0 is read as unknown, and income is that of the collision's neighbourhood.

## Critical User Journeys

### CUJ 1: Rebuild the neighbourhood income table

- **Given** the two City of Toronto files named under "Neighbourhood income" are in `data/external/toronto/`.
- **When** the author runs `python -m analysis.nbhd_income`.
- **Then** the script writes `analysis/nbhd_income.csv`, one row per neighbourhood (number, name, median household income, source), and prints each input's SHA-256. If a file is absent, it names the file and its URL and exits. The table is committed, so this step is needed only to rebuild it.

### CUJ 2: Fit the model

- **Given** `data/corpus.sqlite`, `data/external/ksi/ksi.csv` and the committed `analysis/nbhd_income.csv`.
- **When** the author runs `python -m analysis.ksi_model`.
- **Then** the script writes `analysis/tables/ksi_coverage_model.csv` and `analysis/tables/ksi_coverage_model_sample.csv` and prints both.

### CUJ 3: Read the result

- **Given** the two tables.
- **When** a reader opens "Coverage against police records" in `docs/writeup.md`.
- **Then** they find each predictor with its odds ratio and interval, sorted by the reading rule, followed by the limits.

## Technical Plan

```text
ksi.csv ─► ksi_link.collisions ─┬─► ksi_model.frame ─► fit + bootstrap ─► ksi_coverage_model.csv
ksi.csv ─► ksi_model.predictors ┤                                         ksi_coverage_model_sample.csv
open data ─► nbhd_income.csv ───┤ (committed reference table)
corpus.sqlite ─► ksi_link.link ─┘ (which collisions CityNews covered)
```

### Sample and outcome

**Unit.** One pedestrian or cyclist KSI collision dated 2023-01-01 to 2026-10-31, as `analysis.ksi_link.collisions` defines it. There are 661.

**Outcome.** `covered`: at least one linked CityNews initial report. Links come from `ksi_link.link` on `ksi_link.crash_articles`, both unchanged, run again on each call so the result does not depend on an older `links.csv`. The outlet of each linked article comes from a separate query, `SELECT id, outlet FROM articles`; a link counts when the outlet is `citynews`. The corpus is opened with `sqlite3.connect("file:<path>?mode=ro", uri=True)`, so the step writes nothing to it and a missing database is an error.

**Two-street records only.** The link rule is not the same for every record. Of the 661 collisions, 2 have no usable first street and can never link, and 19 have no cross street and would link on one street, a looser test (D-56 found one-street links to police releases mostly wrong). The model uses the 640 collisions whose record has a first street and a cross street, so one rule applies to all. None of the 21 others has a linked CityNews report.

**Counts**, taken on 2026-12-20 before any predictor was chosen:

| Candidate sample | Window | Collisions | Covered |
| --- | --- | --- | --- |
| CityNews, whole window (chosen) | 2023-01-01 to 2026-10-31 | 661 | 126 |
| All three outlets, shared window | 2025-01-14 to 2026-10-29 | 263 | 82 |
| CityNews, shared window | 2025-01-14 to 2026-10-29 | 263 | 63 |

The first is chosen because it has the most covered collisions and one outlet's output defines the outcome throughout. After the two-street rule and the missing-value rule below, the model is fitted on 625 collisions, 121 of them covered.

**Predictor budget.** At most one parameter per 10 covered collisions, not counting the intercept: 12 for 121 covered. The model below has 10. If the count on the fitted rows ever allows fewer than 10, the script stops with an error and fits nothing.

### Predictors

All come from police records or the census, none from the articles.

| Term | Definition | Parameters |
| --- | --- | --- |
| `fatal` | a person in the collision has a fatal injury (`ksi_link.collisions`) | 1 |
| `cyclist` | the collision has no pedestrian, so the vulnerable road user is a cyclist (5 collisions have both and count as pedestrian, as in `ksi_coverage.csv`) | 1 |
| `victim_under_18` | a victim is aged 1 to 17 | 1 |
| `victim_65_plus` | a victim is aged 65 or over | 1 |
| `evening` | collision time 18:00 to 23:59 | 1 |
| `overnight` | collision time 00:00 to 05:59 | 1 |
| `income_log2` | log base 2 of the 2020 median total household income of the collision's neighbourhood, centred on its mean; the odds ratio is per doubling of income | 1 |
| `year_2024`, `year_2025`, `year_2026` | collision year, 2023 as reference | 3 |

A victim is a person row of the collision whose `road_user` is `pedestrian` or `cyclist`; every collision in the window has one, and a collision with none would count as age unknown. Age is the `invage` column. A collision is `victim_under_18` when any victim with a known age is 1 to 17, and `victim_65_plus` when any is 65 or over; a collision with one known and one unknown age uses the known one. Age 0 is read as unknown: in 2023 to 2026 it is 1.8% of drivers, who cannot be infants, and 1.3% of pedestrians, against one or two persons at each age from 1 to 6, so it is a missing code. Time is the clock time in `accdate` on the collision's first row, present for every collision in the window, because a collision whose `accdate` cannot be read has no date and falls outside the window. The neighbourhood is the `neighbourhood` value of the first row, with spaces stripped, matched exactly. The age cuts follow the KSI file's own `school_child` and `older_adult` groups in spirit: under 18 and 65 or over. The hour bands separate the working day from the evening and the night, when fewer newsroom staff are on shift. Clock hour is used instead of the `light` column because light also changes with the season.

The reference collision is a serious-injury pedestrian collision in 2023, between 06:00 and 17:59, with no victim known to be under 18 or 65 or over, in a neighbourhood at the mean log income.

**Year terms** are in the model and are not read. They absorb year-to-year changes in how much CityNews published and in how complete the police records are. `docs/public-data.md` notes that recent KSI months can lag; the file used was retrieved on 2026-11-22 and holds 13 collisions for October 2026.

**Missing values.** A collision is left out if no victim has a known age (9 collisions), or its neighbourhood is blank or has no row in the income table (6 blank). No value is imputed. The order is fixed: window, two-street rule, missing values, then the budget check.

**Sparse terms.** Every term stays in the model, so the reference group never changes. A yes/no term is `sparse` when fewer than 10 covered or fewer than 10 uncovered collisions are on its "yes" side. A sparse term's row is written and is not read. `victim_under_18` has 43 collisions on its "yes" side in the window and may be sparse.

### Model and interval

**Model.** Logistic regression with no penalty: scikit-learn `LogisticRegression(C=np.inf, solver="lbfgs", max_iter=1000, tol=1e-8)` with an intercept. The odds ratio of a term is `exp(coefficient)`. A fit that uses all `max_iter` iterations counts as not converged. If the fit on the real rows does not converge, the script stops.

**Interval.** One 95% percentile interval per term from 2,000 bootstrap resamples drawn with `numpy.random.default_rng(0)`. A resample draws neighbourhoods with replacement and takes every collision of each drawn neighbourhood. Collisions in one neighbourhood share one income value, and resampling whole neighbourhoods is also valid for the collision-level terms. It is the same kind of interval as the project's bootstrap over articles: the resampled unit is the cluster. The same 10 terms are fitted in every resample.

The sample table reports the number of resamples whose fit did not converge. The model table reports, per yes/no term, the number of resamples in which the term's "yes" side had no covered or no uncovered collision (`n_unestimable`). All 2,000 resamples enter the percentiles: a resample that cannot estimate a term gives an extreme value, which widens that term's interval as it should.

Firth's correction would keep estimates finite in sparse cells, but scikit-learn does not provide it and a hand-written estimator is new statistical code; the sparse rule is used instead. A ridge penalty would change what the odds ratio means and needs a strength to be chosen.

### Reading rule

1. A term that is not sparse and whose interval lies wholly above 1 or wholly below 1 is reported as "interval excludes an odds ratio of 1", with the odds ratio, the interval and the direction.
2. A term that is not sparse and whose interval contains 1 is reported as "interval includes 1", with the odds ratio and the interval. The write-up does not say the predictor is unrelated to coverage.
3. A sparse term is reported as "too few covered collisions to read", with its counts.
4. Year terms are in the table and are not read.
5. The write-up states the number k of terms read and the rough chance, 1 − 0.95^k, that at least one interval would exclude 1 if no predictor were related to coverage, treating the terms as independent.
6. Odds ratios are not ranked, and no term is called the main driver.
7. The wording is "was covered more often" or "less often" among recorded collisions, with no cause.

### Limits stated with the result

- **Links are a lower bound** (D-95). A report that names the first street but not the recorded cross street does not link. If reports name both streets more often for some kinds of collision, coverage is measured better for them.
- **One outlet.** The outcome is coverage by CityNews.
- **Two-street records.** 21 of 661 collisions are left out, none of them covered.
- **Recorded collisions only.** Police records undercount pedestrian and cyclist injuries (the York University study cited in `docs/public-data.md`).
- **Recent months** of KSI may be incomplete.
- **Income is of the place, not the person**: the neighbourhood where the collision happened, from the 2021 census (2020 incomes, a pandemic-benefit year).

### Neighbourhood income

Both files are City of Toronto Open Data under the Open Government Licence – Toronto, which allows copying and adapting with the attribution "Contains information licensed under the Open Government Licence – Toronto." This change adds the licence to `docs/licenses.md`, for these files and for the KSI file, which is under the same licence.

- **Neighbourhood Profiles**, 2021 census, 158-neighbourhood model (the City's current scheme): `nbhd_2021_census_profile_full_158model.xlsx`, sheet `hd2021_census_profile`, one column per neighbourhood and one row per census characteristic. The portal offers this profile only as a workbook. URL: `https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/6e19a90f-971c-46b3-852c-0c48c436d1fc/resource/19d4a806-7385-4889-acf2-256f1e079060/download/nbhd_2021_census_profile_full_158model.xlsx`.
- **Neighbourhoods** (158 model) boundary table: `neighbourhoods-4326.csv`, with `AREA_LONG_CODE` (number) and `AREA_NAME`. URL: `https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/fc443770-ef0a-4025-9c2c-2cb558bfab00/resource/7f7dc9c5-42bb-446e-ad79-dd4dd792c9db/download/neighbourhoods-4326.csv`.

The files are fetched once, with the project's fetcher (robots.txt, delay, user agent), into `data/external/toronto/`, as `ksi.csv` was. The repo has no downloader for any outside dataset and this change adds none.

`python -m analysis.nbhd_income` reads the two files and writes `analysis/nbhd_income.csv`: `number`, `name` (the boundary table's spelling, which is the KSI spelling), `median_household_income_2020` and `source`. The table is committed, as `analysis/timeline_bill212.csv` is (D-64): 158 rows of open data, so the model can be rerun from the repo, the corpus and `ksi.csv`.

The join key is the neighbourhood number, compared as an integer. KSI carries only a name, in `neighbourhood`. On 2026-12-20 that name equalled the boundary table's `AREA_NAME` for all 158 neighbourhoods, and `AREA_LONG_CODE` equalled the profile's `Neighbourhood Number`; the profile's own names differ in spelling for seven, so names are not joined to the profile directly. The script asserts on each run: 158 numbers in each file, the same set in both, and 158 numeric incomes above zero. `ksi_model` prints any KSI name with no row in the table.

No spreadsheet reader is installed and none can be added, so the script reads the sheet with the standard library (`zipfile`, `xml.etree.ElementTree`). It finds the sheet by name through the workbook's relationships, resolves shared strings and inline strings, places each cell by the column letters of its reference (a sheet omits empty cells, so position in the row is not the column), and reads the rows `Neighbourhood Name`, `Neighbourhood Number` and `Median total income of household in 2020 ($)` by exact label after stripping spaces. Each of the three labels must name exactly one row, or the script raises `ValueError`; other census labels repeat.

### Outputs

`analysis/tables/ksi_coverage_model.csv`, one row per term, in the order of the Predictors table, with the intercept last. Numbers are written in full; the write-up rounds odds ratios and bounds to two decimals.

| Column | Content |
| --- | --- |
| `term` | term name, or `intercept` |
| `n_yes`, `covered_yes` | collisions and covered collisions on the "yes" side (blank for `income_log2` and the intercept) |
| `odds_ratio`, `ci_lo`, `ci_hi` | estimate and 95% interval |
| `sparse` | true or false |
| `reading` | `excludes_1`, `includes_1`, `sparse` or `not_read` (year terms, intercept) |
| `n_unestimable` | resamples with an empty "yes"-side cell |

`analysis/tables/ksi_coverage_model_sample.csv`, one row: `n_window`, `covered_window`, `left_out_streets`, `left_out_age`, `left_out_neighbourhood`, `n_fitted`, `covered_fitted`, `parameters`, `resamples`, `not_converged`, `sklearn_version`, `ksi_sha256`, `nbhd_income_sha256`. Hashes are the first 16 hex characters.

### Fixed before results

The design and its decision lines are committed before `analysis.ksi_model` first runs on the real data, and the pull request cites that commit. The script is developed on synthetic frames. If a defect or a gap in the rule is found after results are seen, the change is logged in `docs/decisions.md` with the result before and after, as D-93 did.

### Sensitivity check: age 0 as a real age

Added on 2026-12-20, after the main result and before this check was run (D-155). The KSI file does not say what an `invage` of 0 means. The main run reads it as unknown. This check reads it as a real age.

- **The one change.** A victim whose `invage` is 0 has a known age, 0, and so counts as under 18. A blank age stays unknown. A driver's age is still ignored.
- **Unchanged.** The sample rules, the ten terms, the model, the 2,000 resamples, seed 0 and the reading rule. A collision is still `victim_under_18` when any victim with a known age is under 18 and `victim_65_plus` when any is 65 or over, so one collision can be both.
- **Outputs.** `python -m analysis.ksi_model --age0-known` writes `analysis/tables/ksi_coverage_model_age0.csv` and `ksi_coverage_model_age0_sample.csv`, with the columns of the main pair. The main pair is not rewritten.
- **Reading.** For `victim_under_18` and `victim_65_plus`, the write-up gives both runs' odds ratios and intervals side by side, the number of collisions that enter the sample, the number recoded to under 18, and whether the reading category (`excludes_1`, `includes_1`, `sparse`) changed. No test of the difference between the two runs is made, so none is claimed. A changed category is described as sensitivity to the coding. The main table stays the reported result, and neither coding of age 0 is called correct.

## Alternatives Considered

- **A. All outlets over the whole window.** 175 covered collisions. Not chosen: "covered" would mean different things in different years.
- **B. A second model on the shared window.** Not chosen: the issue asks for one restriction; the 263 collisions are a subset of the 661; 82 covered allow exactly 8 parameters; and a second sorting of terms would differ on power alone.
- **C. statsmodels for standard errors.** Not installed.
- **D. Income tertiles.** Two parameters and one more choice of cut points. Not chosen in favour of one parameter.
- **E. Continuous age.** A victim's age is unknown for some collisions with several victims, and the relation need not be monotone (children and older adults against the middle). Two indicators cost one more parameter.
- **F. A multilevel model with a neighbourhood effect.** scikit-learn has none. The neighbourhood bootstrap covers the dependence it would model.
- **G. Dropping or merging sparse terms.** Not chosen: merging a term into the reference changes what the other odds ratios mean.
- **H. Joining KSI names straight to the profile.** Seven names are spelled differently.
- **I. A downloader in the script.** No outside dataset in the repo has one; two files are fetched once.
- **J. Typing the 158 incomes by hand.** Not chosen: the reader is short and tested, and a hand copy cannot be rebuilt or checked.

## Risks and limits

| Risk | Effect | Mitigation |
| --- | --- | --- |
| The workbook layout changes or a cell is misplaced | wrong income for a neighbourhood | cells placed by reference; the assertions above; a check of three incomes against an independent read of the workbook |
| A sparse or separated term | huge odds ratio, unstable interval | the sparse rule; `n_unestimable` and non-converged counts reported |
| The rule is changed after results | the pre-set reading loses its value | "Fixed before results" above |
| KSI posting lag | 2026 collisions under-recorded | year terms; stated limit |
| The portal refuses the fetch | no income file | the files can be placed by hand; the committed table then needs no fetch |

## Non-Functional Requirements

- **Time.** 625 rows and 2,000 fits; expected to take minutes, not measured.
- **Reproducibility.** The tables depend on the corpus, `ksi.csv`, `nbhd_income.csv`, the seed and the scikit-learn and numpy versions.
- **Copyright.** The committed tables hold aggregates only. No collision-level row and no article text.
- **Politeness.** Two files fetched once through `Fetcher`.
- **No language model** is loaded, and no LLM annotator is used.

## Detailed Implementation Plan

Four phases. Each ends with `ruff check .`, `ruff format --check .` and `HF_HUB_OFFLINE=1 pytest -m "not models"` passing (the variable stops a models-marked import from starting a download).

### Phase 1: fix the design, then the income table

1. **Commit this design and the decision lines** (`docs/decisions.md`, one line per call, numbered from the next free D-number: the sample; the predictors, budget and missing-value rule; the model and interval; the reading rule; the income source and join; what was read of the two studies). This commit comes before `analysis.ksi_model` first runs on real data, and the pull request cites it.
2. **`analysis/nbhd_income.py` (new).**
   - `sheet_rows(path, sheet) -> list[tuple[str, dict[str, str]]]`: the label in column A and `{column letters: value}` for the rest of the row, for every row whose column A is text.
   - `profile(path) -> DataFrame`: `number` (int) and `income` (float) from the three labelled rows.
   - `income_table(profile, boundaries) -> DataFrame`: join on the integer number, assert the counts, return `number`, `name`, `median_household_income_2020`, `source`.
   - `main()`: read both files from `data/external/toronto/`, write `analysis/nbhd_income.csv`, print the hashes.
3. **`tests/test_nbhd_income.py` (new).** A workbook built in a temp directory with `zipfile`: two sheets, shared and inline strings, a numeric cell, a label with leading spaces, and a row that omits an empty middle cell.
   - Rows are read by label and cell reference; the omitted cell does not shift later values.
   - A missing label and a repeated label each raise `ValueError`.
   - The join works when the profile's name is spelled differently, with numbers given as `"001"`, `1` and `1.0`.
   - An unmatched number and a non-numeric income each raise.
4. Fetch the two files once, run `python -m analysis.nbhd_income`, check three incomes against an independent read of the workbook, and commit `analysis/nbhd_income.csv`.

### Phase 2: the model code, on synthetic DataFrames

5. **`analysis/ksi_model.py` (new).** Constants: `OUTLET = "citynews"`, `TERMS` (the 10 names in table order), `YES_NO` (the six yes/no terms), `N_BOOT = 2000`, `SEED = 0`, `MIN_CELL = 10`.
   - `predictors(ksi) -> DataFrame`: one row per `collision_id` with `age_known`, `victim_under_18`, `victim_65_plus`, `hour`, `neighbourhood`, from the raw KSI rows.
   - `frame(cols, pred, income, covered_ids) -> tuple[DataFrame, dict]`: `cols` is the output of `ksi_link.collisions`. Adds `covered`, applies the two-street and missing-value rules, and returns the fitted rows and the counts for the sample table.
   - `design(df) -> DataFrame`: the 10 columns; `cyclist` is `~ped`; `income_log2` is centred on the mean of the fitted rows.
   - `fit(X, y) -> tuple[ndarray, bool]`: coefficients with the intercept last, and whether the fit converged.
   - `bootstrap(X, y, groups, n=N_BOOT, seed=SEED) -> tuple[ndarray, int, dict]`: an `n` by 11 array of coefficients, the count of fits that did not converge, and `n_unestimable` per yes/no term. `groups` is the neighbourhood name per row.
   - `table(X, y, coef, boot, n_unestimable) -> DataFrame` and `sample_row(...) -> DataFrame`: the two outputs. `table` raises if the 10 parameters exceed `covered_fitted // 10`.
   - `main()`: read `ksi.csv`, `analysis/nbhd_income.csv` and the corpus (read-only), link, fit, write both tables, print them and any KSI neighbourhood name with no income row.
6. **`tests/test_ksi_model.py` (new).** Synthetic DataFrames only, built with a helper like `_ksi()` in `tests/test_ksi_link.py`.
   - `predictors`: age 0 and blank are unknown; victims aged 1, 17 and 18 and 64 and 65 fall on the right sides; a driver's age is ignored; one known and one unknown age uses the known one; hours 05:59, 06:00, 17:59, 18:00, 23:59 and 00:00.
   - `frame`: a link from another outlet does not count; a no-street and a one-street record are left out and counted; unknown age, blank neighbourhood and a name with no income row are left out and counted.
   - `design`: a collision with a pedestrian and a cyclist is not `cyclist`; `income_log2` has mean zero and rises by 1 when income doubles; the three year columns.
   - `fit` and `bootstrap`: on 1,500 simulated rows in 60 groups (seed 1) with a true odds ratio of 3 for one term and 1 for another, with 200 resamples, the first interval contains 3 and excludes 1 and the second contains 1, for that seed; the same seed gives the same array; every resample holds whole groups; a term with an empty cell in a resample is counted in `n_unestimable`.
   - `table`: `reading` is `excludes_1`, `includes_1`, `sparse` (under 10 covered, and under 10 uncovered) or `not_read` (year terms, intercept); the budget check raises.

### Phase 3: run on the real data

7. Run `python -m analysis.ksi_model`. Commit `analysis/tables/ksi_coverage_model.csv` and `analysis/tables/ksi_coverage_model_sample.csv`.

### Phase 4: docs

8. **`docs/licenses.md` (modify).** Under "Data": the KSI file, the Neighbourhood Profiles and the Neighbourhoods boundary table, each under the Open Government Licence – Toronto, with the attribution sentence.
9. **`docs/public-data.md` (modify).** Two rows in "Toronto records" for the profile and the boundary table, with the URLs and the join key, and one line in "Recommendation" that the coverage model is done.
10. **`docs/related-work.md` (modify).** A new section, "Which deaths and crashes get covered", with the file's eight columns and these two rows:
    - Christensen, "Gatekeeping Bias in Local Media Coverage of Pedestrian and Cyclist Fatalities" (working paper; the author's CV lists a 2026 UC Berkeley Ph.D. dissertation, "The Political Consequences of Elite News Consumption and Media Gatekeeping"). Country, sample and unit blank. Labels: victim race, mode of transport, gender, age. Rates: the author's abstract reports little evidence of racial disparities in coverage of pedestrian deaths and says mode, gender and age affect the likelihood of coverage; no figure was read. Verified: "Abstract only (2026-12-20, author's website and CV); paper and dissertation not read". Relation: the same question for deaths; this project models police-recorded deaths and serious injuries in one city, has no victim race or gender, and adds time of day and neighbourhood income.
    - White, Stuart & Morrissey (2021), "Whose Lives Matter? Race, Space, and the Devaluation of Homicide Victims in Minority Communities", *Sociology of Race and Ethnicity* 7(3), 333–349. US (Chicago). Sample: 2,245 news articles about all 762 homicide victims in 2016. Unit: victim. Labels: amount of coverage; recognition of "complex personhood"; victim race and neighbourhood racial composition; multilevel models. Rates: victims killed in predominantly Black neighbourhoods got less coverage than those killed in non-Hispanic White neighbourhoods (abstract, which gives no figure). Verified: "Abstract only (2026-12-20, Crossref record); full text not read". Relation: homicides, not crashes; it models how much coverage a victim got, and this project models whether a collision got any report.
11. **`docs/method.md` (modify).** A new section at the end, "Coverage model", with the sample, terms, model, interval and reading rule in short form.
12. **`docs/writeup.md` (modify).** New paragraphs at the end of "Coverage against police records", written from the two tables by the reading rule: the sample and its counts; the terms whose interval excludes 1; the terms whose interval includes 1; sparse terms; the multiplicity sentence, with k and 1 − 0.95^k computed from the terms read; the limits.
13. **`docs/decisions.md` (modify).** Any call made after step 1, with the result before and after if a rule changed.

## Verification Plan

- `ruff check .`, `ruff format --check .` and `HF_HUB_OFFLINE=1 pytest -m "not models"` pass.
- `python -m analysis.nbhd_income` writes 158 rows; three incomes match an independent read of the workbook.
- `python -m analysis.ksi_model` reports 661 collisions in the window with 126 covered, 625 fitted and 121 covered among them, and 10 parameters.
- Two runs write byte-identical tables.
- `git ls-files data` prints nothing, and `analysis/tables/ksi_coverage.csv` and `eval/reports/ksi_label_check.csv` are unchanged.
- The SHA-256 of `data/corpus.sqlite` is the same before and after the run.
- Every odds ratio, interval bound and count in the write-up matches the two tables at the printed rounding.

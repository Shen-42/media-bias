# A TDM Studio bundle for the Star, Sun and Globe

- **Author:** kevinchen
- **Status:** Reviewed
- **Date:** 2026-12-20
- **Issue:** #7

Decision numbers (D-nn) refer to `docs/decisions.md`. Section numbers (§) refer to `codebook.md`. External facts were checked on 2026-12-20 and are listed under "Sources".

## Overview

The project measures how Toronto news outlets word traffic-crash reports: who is shown hitting whom, in what grammatical voice, and whether the crash is called an accident. It dropped the Toronto Sun because Postmedia's terms ban scraping (D-19), and it never collected the Toronto Star or the Globe and Mail.

ProQuest's Canadian Newsstream database carries all three. ProQuest TDM (text and data mining) Studio lets a subscribing library's users run code on the full text inside a hosted machine, the workbench. Full text cannot leave the workbench; derived data can, after ProQuest reviews it.

This design packages the existing labelling code so it runs inside the workbench on TDM Studio's document files, and so that only labels keyed by document ID and aggregate rates are exported. Nothing here requests access, signs in or runs on TDM Studio. Whether the author's library subscription covers Canadian Newsstream is not known. A draft email asks.

### Terms

- **Rules.** `nlp/rules.py`: dependency rules that label each crash sentence (`voice`, `hitter` and the other rule labels of §2 and §3). `nlp.sentences` splits articles into sentences and applies them.
- **Crash filter.** `collect.crash`: decides whether an article reports a road crash (`is_crash`) in Toronto (`is_toronto`), and sets its severity, road users and article type.
- **Dedupe.** `collect.dedupe`: groups articles whose bodies are near copies into a wire group and marks the earliest as canonical.
- **In scope.** An article with `is_crash = 1` and `is_toronto = 1`.
- **Non-quoted text.** Sentences whose impact clause is outside quotation marks. The main study splits these again into newsroom and police-matched text. That split needs police releases, which the workbench does not have.
- **Comparison corpora.** Outlets outside the main study that were labelled in their own databases so the main results stayed untouched (D-99, D-100). This bundle follows that pattern.

## The Problem

The pipeline reads articles from a SQLite database that the project's crawler fills. In TDM Studio the input is a folder of XML files, one per document, and the code runs on a machine the project does not control. Three things follow.

- The XML has to be read into the pipeline's `articles` table. ProQuest documents the tag names. How the tags nest is known only from third-party sample files.
- The workbench's Python version and installed packages are not confirmed. The project needs Python 3.11 or later, because `common/config.py` imports `tomllib`.
- Article text must not leave the workbench. ProQuest reviews exports, and the repo's own rules keep article text out of git (D-18) and out of committed label files (D-24).

## Goals

1. A draft email to the library, posted as a comment on issue #7.
2. A proposed `docs/decisions.md` entry on how licensed ProQuest access relates to D-19, marked "proposed, not confirmed".
3. A bundle that runs the crash filter, the rules and dedupe on TDM Studio documents, in a separate database (D-99), and exports only labels keyed by document ID and aggregate rates.
4. Tests of the bundle on synthetic fixtures.
5. A comment on issue #7 listing what is left for the author.

## Non-Goals

- No email sent, no account requested, no sign-in anywhere.
- No run on real ProQuest documents, so no rates for the three newspapers and no change to `docs/writeup.md`.
- No change to `nlp/rules.py`, `nlp/sentences.py`, `collect/crash.py` or `collect/dedupe.py`.
- No police-release matching, no coreference (`driver_ever_mentioned`), and no Snorkel, SetFit, NLI or Qwen labels. The bundle produces the rule labels only.
- No change to the main database or to the tables under `analysis/tables/`.

## Critical User Journeys

### CUJ 1: Check the workbench

- **Given** the bundle zip is uploaded to the workbench and unpacked.
- **When** the author runs `python -m tdm.preflight` in the unpacked folder.
- **Then** it prints the Python version and, for each required package and model, the version found and whether it meets the pin. If all are met, it labels the bundled synthetic documents and compares a few labels with the expected ones. It exits non-zero if anything is missing, off its pin, or labelled differently. It reads no ProQuest document.

### CUJ 2: Label a dataset

- **Given** a TDM Studio dataset folder of XML files and a workbench that passes CUJ 1.
- **When** the author runs `python -m tdm.run <dataset folder> --work <work.sqlite>`.
- **Then** the documents of the three newspapers are loaded into the work database, sentences are split and labelled by the rules, and the crash filter and dedupe run. The command prints how many documents it read, stored and skipped, with the reason for each skip. The work database holds article text and stays in the workbench.

### CUJ 3: Export labels

- **Given** a work database from CUJ 2.
- **When** the author runs `python -m tdm.export --work <work.sqlite> --out <export.sqlite>`.
- **Then** the export file holds the tables listed under "Export" and no article text. The command fails if any value is outside its column's allowed set, and it prints the file size against the export limit. The author then requests the export through TDM Studio's review.

### CUJ 4: Build the bundle

- **Given** a checkout of the repo.
- **When** the author runs `python -m tdm.build`.
- **Then** `dist/tdm_bundle.zip` holds the code the three commands above need, and nothing from `data/`.

## Technical Plan

### Layout

`tdm/` is a new top-level package. It is not installed (`pyproject.toml` lists the installed packages and does not change). It runs with `python -m` from the repo root or from the unpacked bundle, where the root is on the import path.

```text
dataset folder (XML)
      │  tdm.ingest
      ▼
work.sqlite  ◄─── nlp.sentences, collect.crash, collect.dedupe   (each: python -m <module> --db work.sqlite)
      │      ◄─── nlp.overlap.apply_text_source                   (marks quoted sentences)
      │  tdm.export  (allow-list on every value)
      ▼
export.sqlite   (labels by document ID, rates; no text)
```

### Document format

One XML file per document. ProQuest's field dictionary gives the tag names. The reader (`tdm/ingest.py`, standard library `xml.etree`) finds elements by tag name at any depth, so it does not depend on the element path. It tells the two `Title` elements apart by their parent.

| Field | Read from | If missing or bad |
| --- | --- | --- |
| Document ID | first `GOID` | skip, `no_goid` (also when it is not all digits) |
| Headline | `Title` child of the first `TitleAtt` | kept, with no headline |
| Publication | `Title` child of the first `PubFrosting` | skip, `other_publication` |
| Date | first `NumericDate`, as `YYYY-MM-DD` or `YYYYMMDD` | skip, `no_date` (also when it is not a real date) |
| Body | first non-empty of `FullText`, then `HiddenText`, then `Text` | skip, `no_text` |

A file that is not well-formed XML is skipped as `not_xml`. A document whose ID is already stored is skipped as `duplicate`, so a second run on the same folder adds nothing. The reader takes every `*.xml` file under the folder, in name order.

`lxml` is already a dependency, but the standard library reads these files, so the workbench needs one package fewer.

**Body text.** The body holds HTML, escaped inside the XML. `html_to_text` unescapes it, turns `<br>` and the end of `<p>`, `<div>`, `<li>` and `<h1>` to `<h6>` into line breaks, drops every other tag, collapses spaces within a line and drops empty lines. `nlp.sentences` splits per line, so paragraph breaks are kept.

**Mapping to `articles`.** `id` is the document ID. `url` is `proquest:<ID>`, because the column must be unique and not null. `published` is the date as `YYYY-MM-DD`. `title`, `text` and `outlet` are as read. `fetched_at`, `raw_path` and `topic_tags` are null.

### Outlets

| Publication title, after lower-casing and dropping a leading "the" | Outlet |
| --- | --- |
| `toronto star` | `star` |
| `toronto sun` | `sun` |
| `globe and mail`, `globe & mail` | `globe` |

The titles are assumed from ProQuest's title list and are on the unconfirmed list. Any other title is skipped, and the run prints the count for each skipped title, so a variant such as an online edition is visible on the first run.

The three outlets are not in `config/config.toml`, whose outlet entries are crawl targets with a domain and a delay. `collect.crash` and `nlp.sentences` fall back to English and Toronto for an outlet the config does not list.

`collect.crash` treats CityNews and CTV as local: their Toronto sections often leave the city's name out, so the Toronto test is relaxed for them (D-40). The three newspapers are not treated as local. An article must name Toronto or its police. This is the stricter reading, and it may leave out local-section articles (see Risks).

### Labelling

`tdm.run` (`main(argv=None)`) takes the dataset folder and `--work`, which is required. It resolves both against the working directory and passes absolute paths on, because `common.db.connect` resolves a relative path against the repo root. It refuses a work path that is the main corpus database.

1. `ingest(folder, con)` stores the documents, commits and closes the connection.
2. `nlp.sentences`, `collect.crash` and `collect.dedupe` each run as `python -m <module> --db <work path>` in a subprocess. Their `main()` functions read `sys.argv`, so they are run as commands and not called in-process. Calling them without `--db` would open the main corpus, and `collect.dedupe` rewrites every wire group in the database it opens.
3. `nlp.overlap.apply_text_source(con, config.load()["matching"])` sets `text_source`. With no police releases it can only give `quoted` or `newsroom`.
4. The run prints the ingest counts and the number of wire groups that sit inside one outlet.

On the author's machine the work and export files go under `data/tdm/`, which git ignores. Tests write to a temp directory.

### Export

`tdm.export` (`main(argv=None)`) takes `--work`, `--out`, `--max-mb` (default 15) and `--tables` (default: all six). It creates the output with plain `sqlite3.connect`, not `common.db.connect`, which would add the text columns of the main schema. Table and column names follow the main schema where a column exists there.

```sql
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE counts (outlet TEXT, year TEXT, documents INTEGER, crash_articles INTEGER,
                     in_scope INTEGER, PRIMARY KEY (outlet, year));
CREATE TABLE articles (goid TEXT PRIMARY KEY, outlet TEXT, published TEXT, is_toronto INTEGER,
                       severity TEXT, road_users TEXT, hit_and_run INTEGER, article_type TEXT,
                       crash_id TEXT, wire_group TEXT, is_canonical INTEGER);
CREATE TABLE sentences (goid TEXT, part TEXT, idx INTEGER, quoted INTEGER, attributed INTEGER,
                        PRIMARY KEY (goid, part, idx));
CREATE TABLE labels (goid TEXT, part TEXT, idx INTEGER, label TEXT, value TEXT,
                     PRIMARY KEY (goid, part, idx, label));
CREATE TABLE rates (outlet TEXT, year TEXT, measure TEXT, rate REAL, ci_lo REAL, ci_hi REAL,
                    n_units INTEGER, n_articles INTEGER);
```

**Rows.**

- `meta`: the bundle's git commit, and the Python, spaCy and spaCy model versions that made the labels.
- `counts`: per outlet and year, the documents stored, the crash articles and the in-scope articles. `crash_articles` minus `in_scope` is the number of crash articles that fail the Toronto test.
- `articles`: articles with `is_crash = 1`, in scope or not.
- `sentences`: crash sentences (§1.1) of in-scope articles. The key needs `part`, because the headline and the first body sentence both have index 0.
- `labels`: the rule labels of those sentences, one row per label. A label with no value is left out. One derived label is added, `hitter_other`: for a sentence whose `hitter` is `other`, whether the hitter phrase is "it" (`it`), a car named by make or model (`make`) or something else (`other`), from `analysis.hitter_measures`. The phrase itself is text and stays behind. With it, `vehicle_broad` (D-109) can be computed outside the workbench.
- `rates`: per outlet and year, with 95% bootstrap intervals over articles. The population is `analysis.compare.comparable`: non-quoted body crash sentences of initial reports whose headline is a crash sentence, canonical copies only. This is the §10 population for corpora in their own databases. The measures are `analysis.aggregate.SENT_MEASURES`, `driver_not_agent` (the study's main count, from `nlp.score.patterns`), and `vehicle_word`, `vehicle_broad` and `driver` from `analysis.hitter_measures.add_measures`. A dataset with no in-scope crash sentence gives an empty table.

`text_source` is not exported. §10 says a rate without police matching is reported as non-quoted text, "never as the v1 newsroom rate", and a column that says `newsroom` would invite that reading. `quoted` carries the same information.

`published` is exported in full, because the study's Bill 212 comparison (D-47) and its common window (D-45) are date-based. The email asks whether ProQuest allows a publication date next to a document ID.

**Allowed values.** Before a row is written, every value is checked against its column. A null is allowed only where the table says so.

| Table | Column | Allowed |
| --- | --- | --- |
| `meta` | `key` | `bundle_commit`, `python`, `spacy`, `parser`, `parser_version`, `fast`, `fast_version` |
| `meta` | `value` | 1 to 64 characters of letters, digits, `_`, `.`, `+`, `-` |
| all | `outlet` | `star`, `sun`, `globe` |
| `counts`, `rates` | `year` | four digits |
| `counts` | `documents`, `crash_articles`, `in_scope` | whole number, 0 or more |
| `articles`, `sentences`, `labels` | `goid` | 1 to 20 digits |
| `articles` | `published` | `YYYY-MM-DD` |
| `articles` | `is_toronto`, `hit_and_run`, `is_canonical` | 0 or 1 |
| `articles` | `severity` | `fatal`, `injury`, `no_injury`, `unknown` |
| `articles` | `road_users` | a JSON list drawn from `pedestrian`, `cyclist`, `driver`, `transit_vehicle` |
| `articles` | `article_type` | `initial`, `follow_up`, `roundup` |
| `articles` | `crash_id` | `c` and digits, or null |
| `articles` | `wire_group` | 1 to 20 digits (the canonical copy's ID), or null |
| `sentences`, `labels` | `part` | `headline`, `body` |
| `sentences`, `labels` | `idx` | whole number, 0 or more |
| `sentences` | `quoted`, `attributed` | 0 or 1 |
| `labels` | `label` and `value` | `voice`: `active`, `passive_with_agent`, `agentless_passive`, `intransitive`, `nominal`. `driver_reference`: `person`, `vehicle`, `absent`. `focus`: `driver`, `vehicle`, `vru`, `other`. `hitter`: `driver`, `vehicle`, `person`, `vru`, `other`, `none`, `unclear`. `hitter_other`: `it`, `make`, `other`. `vru_as_actor`, `accident_term`, `driver_mention`, `occupant_cue`: `true`, `false`. |
| `rates` | `measure` | the measure names listed above |
| `rates` | `rate`, `ci_lo`, `ci_hi` | a number from 0 to 1, or null |
| `rates` | `n_units`, `n_articles` | whole number, 0 or more |

A label name that is not in the table fails the export, so a label added to the rules later has to be added here on purpose.

**Failure contract.**

- A value outside its allowed set raises `ExportError`, which names the table, the column and the value's length, never the value. The command removes the output file and exits 2.
- If the output file exists, the command exits 2 and leaves it alone.
- After the file is closed its size is printed. Above `--max-mb` the command exits 3 and says not to request the export. ProQuest's FAQ gives a limit of 30 MB a week per workbench and older library guides give 15 MB, so the default is the lower figure. `--tables rates counts meta` writes the aggregate tables alone, for a size problem or a refused per-sentence table.

### Environment check

`tdm.preflight` (`main(argv=None)`) imports only the standard library at load time and uses no syntax newer than Python 3.9, so it can report an old Python instead of failing on it. `tdm/__init__.py` is empty.

- **Python:** 3.11 or later.
- **Packages** (`importlib.metadata.version`): `spacy` 3.8.x, `spacy-curated-transformers`, `torch`, `datasketch`, `pandas`, `numpy`. The list is what `tdm.run` and `tdm.export` import, directly or through the pipeline modules. `torch` is on it because the transformer parser and `nlp/device.py` need it.
- **Models:** `en_core_web_trf` 3.8.0 and `en_core_web_sm` 3.8.0, the versions pinned in `config/config.toml`. A test asserts the constants in `tdm/preflight.py` equal the config.
- **Smoke run** (skipped with `--no-smoke`, and when a requirement fails): `tdm.run` on `tdm/fixtures/` into a temp directory, then a comparison of the labels in `tdm/fixtures/expected.json` with the labels produced.

It exits 1 if any requirement is not met or any expected label differs.

**Install.** The workbench needs the packages and the two spaCy models. Whether it can install them from the internet is not confirmed. If it cannot, the wheels and model packages have to be uploaded with the bundle; `en_core_web_trf` is about 450 MB and `torch` is larger. The README gives both routes and does not automate either.

### Bundle build

`tdm.build` (`main(argv=None)`, `--out`, default `dist/tdm_bundle.zip`) zips, under one top folder `tdm_bundle/`:

- every file git tracks, or would track, under `common/`, `collect/`, `nlp/` and `tdm/`;
- the `.py` files directly under `analysis/` and `eval/` (`analysis.compare` imports `eval.sample` through `nlp.v15`; the label CSVs under `eval/` are left out);
- `config/config.toml`;
- `BUNDLE_COMMIT`, the commit the bundle was built from, with `-dirty` when the working tree has changes.

Whole package directories are taken, so there is no hand-kept file list to fall out of date. `git ls-files` leaves out `data/`, SQLite files and caches, because git ignores them. `/dist/` is added to `.gitignore`.

### Tests

`tests/test_tdm.py`. All but the last group run without models.

- **Reader.** The Star fixture gives the expected ID, headline, date, publication and body lines. The flat-nesting fixture reads the same fields. `HiddenText` is used when `FullText` is empty, and `Text` when both are. Each skip reason has one input: `not_xml`, `no_goid` (missing, and non-digit), `no_date` (missing, and `2025-13-40`), `no_text`, `other_publication`. `YYYYMMDD` is accepted. A document with no headline is kept.
- **HTML.** Paragraphs become lines, entities are unescaped, tags are dropped.
- **Outlets.** Each alias maps to its outlet, with and without "The". "Ottawa Citizen" and "Toronto Star (Online)" map to none.
- **Ingest.** Row count and skip counts on the fixture folder. A second ingest adds no row and counts every stored document as `duplicate`. The per-title count of skipped publications.
- **Run.** With the subprocess call replaced by a recorder, each of the three steps receives `--db` and the absolute work path. `--work` is required. The main corpus path is refused.
- **Export.** On a hand-labelled work database: the six tables and their columns; only crash articles in `articles`; only crash sentences of in-scope articles in `sentences`; `hitter_other` values; `rates` rows for `driver_not_agent` and `vehicle_broad`; an empty dataset gives empty tables and exit 0. The guard fails on one bad value per column kind (a set, a pattern, a 0 or 1 flag, a JSON list, a number), and on an unknown label name. A sentence planted in `labels.value` gives exit 2 and no output file. An existing output gives exit 2. `--max-mb 0` gives exit 3. `--tables` writes only the named tables. No five-word run of any text in the work database appears in any exported value.
- **Preflight.** A missing package and an off-pin version are reported and give exit 1. The pins equal `config/config.toml`. The module's source parses under the Python 3.9 grammar.
- **Build.** The zip is built into a temp directory, unpacked, and `tdm.run` and `tdm.export` are imported in an isolated interpreter with the repo's editable install turned off, as `tests/test_extension_py_files.py` does. The zip holds no file from `data/` and no `.sqlite` file.
- **With models** (marked `models`, run on the author's machine with the spaCy models installed): `tdm.run` on the fixture folder marks the Star and Sun fixtures in scope and the Globe fixture not a crash article; the Star and Sun fixtures share one `wire_group` and the Star copy is canonical; the labels in `expected.json` match; the export passes the guard and the five-word check.

### Fixtures

`tdm/fixtures/`, written by hand for this design. No text comes from a real article.

| File | Publication | Date | Purpose |
| --- | --- | --- | --- |
| `1000000001.xml` | Toronto Star | 2025-03-04 | An initial report of a pedestrian struck in Toronto. Nested as in the third-party samples (`RECORD/Obj/TitleAtt/Title`, `RECORD/DFS/PubFrosting/Title`, `RECORD/TextInfo/Text`), with the body as escaped HTML. |
| `1000000002.xml` | The Toronto Sun | 2025-03-05 | The near copy: the same body with one sentence changed, so the two form a wire group. Flat nesting, body in `FullText`. |
| `1000000003.xml` | The Globe and Mail | 2025-04-10 | A city budget story: not a crash article. |
| `1000000004.xml` | Ottawa Citizen | 2025-03-04 | Skipped as another publication. |
| `no_goid.xml` | Toronto Star | 2025-03-06 | No `GOID`. |
| `broken.xml` | | | Not well-formed. |

`expected.json` holds labels by document ID, part and index, and no text.

## Alternatives Considered

- **A. Call the labelling functions in-process.** Not chosen: the entry points parse `sys.argv`, and the functions under them would have to be re-assembled in `tdm.run`, which would drift from the pipeline.
- **B. Add the three outlets to `config/config.toml`.** Not chosen: every outlet entry there is a crawl target with a domain and a delay.
- **C. Export one flat CSV of rates only.** Not chosen as the default: issue #7 asks for labels keyed by document ID, and per-sentence labels let other rates be computed later. `--tables` gives this export when it is needed.
- **D. Export `text_source` as stored.** Not chosen: see "Export".
- **E. Use the small parser (`en_core_web_sm`) if the transformer model cannot be installed.** Not chosen here, and left as an open question. The small parser changes labels: on random test rows it equals the study's parser except on `focus`, where accuracy fell from 0.85 to 0.73 (D-105), and the extension needed its own fixes for it (D-131). Rates made with it would not be comparable with the main study.
- **F. Ask Postmedia for consent to scrape the Sun.** Out of scope for this issue. D-19 leaves it open.

## Risks

| Risk | Effect | Handling |
| --- | --- | --- |
| Article text leaves the workbench by mistake | Breach of the licence and of D-18 | The export is built from an allow-list on every value, with a test that no five-word run of text reaches it. ProQuest also reviews exports. |
| ProQuest's review refuses per-sentence rows or dates | No per-sentence labels outside the workbench | `--tables rates counts meta` exports aggregates alone. The email asks first. |
| The export is over the size limit | Export refused | The size is checked against `--max-mb`; aggregates can be exported alone, or the dataset split by year. |
| The reader has only seen synthetic files | A field read wrongly on real documents | The run prints stored and skipped counts by reason and by publication title. The README says to try a small dataset first and read those counts. |
| The rules and the crash filter were tuned and tested on CityNews, CTV and Global web text | No accuracy figure exists for newspaper text; rates may be off in an unknown direction | The write-up must say so, as it does for the comparison corpora (D-100). A sample read by an annotator inside the workbench would be a separate task. |
| The Toronto test needs the word "Toronto" or a Toronto police mention, and the newspapers are not treated as local | In-scope counts run low; a print dateline in capitals does not count | `counts` exports crash articles and in-scope articles separately, so the gap is visible. |
| One article held as two ProQuest records in one outlet | Both copies form a wire group | `rates` uses canonical copies only, and the run prints the number of wire groups inside one outlet. |
| Wire groups stop at the dataset's edge | A story also run by CityNews, CTV or Global is not matched to it | Accepted. The main corpus's text cannot enter the workbench without a separate decision. |
| No police releases in the workbench | Newsroom and police-matched text cannot be told apart | Rates are named non-quoted text (§10). |

## Non-Functional Requirements

- The bundle's own code makes no network request at run time.
- No hosted model API is called. The only models are the two pinned spaCy models.
- One spaCy pipeline pair is in memory at a time, as in the main pipeline.

## Deliverables Outside the Code

**Proposed decision (D-152, "proposed, not confirmed").** D-19 stands: torontosun.com is not scraped. The Star and the Globe were never collected. Reading the three newspapers through a library's ProQuest licence inside TDM Studio is a different route: it uses access the publisher sold, and it gets around no bot protection (D-20). Full text stays in the workbench, and only labels keyed by document ID and aggregate rates leave it. The entry stays proposed until the library confirms coverage and the licence terms have been read. The number is re-checked at merge, because another branch may take it first.

**Email draft.** To the library's data services desk. It asks: whether the subscription's TDM Studio covers Canadian Newsstream, and for which years of the three titles; which Python version the workbench runs and whether a 3.11 environment can be made; whether packages and spaCy models can be installed from the internet or must be uploaded; the current export size limit; whether a SQLite file is an accepted export; whether a publication date may be exported next to a document ID; and whether labels keyed by document ID may be published in a public repository. It is posted as a comment on issue #7 and not sent.

**What is left.** A second comment on issue #7: send the email; request a workbench; define the dataset (publications, the 2023-01-01 to 2026-10-31 window of the main study, and a search query or none); upload the bundle; run the three commands on a small dataset first; read the open questions below.

## Open Questions

This is the one list of what is not confirmed. `tdm/README.md` and the hand-off comment repeat it.

1. **Coverage.** Does the library's TDM Studio include Canadian Newsstream, and which years of each title? ProQuest's title list has the Toronto Star from 1985, the Toronto Sun from 2007 and the Globe and Mail from 1977.
2. **XML nesting and publication titles.** The tag names are ProQuest's. The nesting and the exact title strings come from third-party samples and the title list, not from a real Canadian Newsstream export.
3. **Python.** Third-party notebooks from the workbench show Python 3.9 or 3.10. The bundle needs 3.11.
4. **Packages and models.** Whether the workbench reaches the internet to install them, or accepts uploaded wheels of this size.
5. **Small parser.** If the transformer model cannot be installed, is a run with `en_core_web_sm` wanted, given D-105 and D-131 (Alternative E)?
6. **Export review.** Whether per-sentence labels, a publication date and a SQLite file pass ProQuest's review, and whether the limit is 15 or 30 MB.
7. **Publishing.** Whether labels keyed by document ID may be committed to a public repository under the licence.
8. **Dataset.** Whether the dataset is every document of the three titles in the window, or a search for crash words first. A search is smaller and faster, and it decides what the crash filter can see.

## Detailed Implementation Plan

Each phase ends with `ruff check .`, `ruff format --check .` and `pytest -m "not models"` passing. `HF_HUB_OFFLINE=1` is set for pytest on the author's machine so that no model download starts.

**Phase 1: reader.**

1. `tdm/__init__.py` (new, empty).
2. `tdm/ingest.py` (new): `html_to_text(raw) -> str`; `outlet_for(publication) -> str | None`; `read(path) -> tuple[dict | None, str | None]`, the dict with keys `goid`, `publication`, `title`, `published`, `text`; `ingest(folder, con) -> Counter`, whose keys are `stored:<outlet>`, the skip reasons, and `other_publication:<title>` for each skipped title. It uses `INSERT OR IGNORE` and commits.
3. `tdm/fixtures/` (new): the six files above.
4. `tests/test_tdm.py` (new): the reader, HTML, outlet and ingest tests.

**Phase 2: export.**

5. `tdm/export.py` (new): `SCHEMA`, `ALLOWED`, `ExportError`, `check(table, row)`, `tables(con) -> dict[str, list[tuple]]`, `rates(con) -> DataFrame`, `write(out, tables)`, `main(argv=None) -> int`.
6. Export tests on a hand-labelled work database built in `tmp_path`.

**Phase 3: run, preflight and build.**

7. `tdm/run.py` (new): `STEPS`, `main(argv=None) -> int`.
8. `tdm/preflight.py` (new): `PYTHON`, `PACKAGES`, `MODELS`, `requirements() -> list[tuple[str, str | None, bool]]`, `smoke() -> list[str]`, `main(argv=None) -> int`.
9. `tdm/build.py` (new): `files() -> list[str]`, `build(out) -> Path`, `main(argv=None) -> int`.
10. `tdm/fixtures/expected.json` (new), written from one run on the fixtures with the models installed, after checking each label against the codebook by hand.
11. Run, preflight and build tests, and the `models` test.
12. `.gitignore` (modify): add `/dist/`.

**Phase 4: documents and hand-off.**

13. `tdm/README.md` (new): the workbench steps (upload, unpack, preflight, small dataset, run, export), both install routes, and the open questions.
14. `docs/development.md` (modify): a section "TDM Studio bundle" at the end, with the build command and a pointer to `tdm/README.md`.
15. `docs/decisions.md` (modify): D-152 as above, and D-153 for the bundle's own calls (not local; `text_source` not exported; canonical copies in `rates`; 15 MB default).
16. Post the email draft: `gh issue comment 7 --body-file <draft>`.
17. Post the what-is-left list: `gh issue comment 7 --body-file <list>`.

## Verification Plan

- The three checks pass.
- `pytest -m models -k tdm` passes on the author's machine.
- `python -m tdm.build`, then in the unpacked folder `python -m tdm.preflight`, `python -m tdm.run tdm/fixtures --work <tmp>/work.sqlite` and `python -m tdm.export --work <tmp>/work.sqlite --out <tmp>/export.sqlite` run without error.
- `git ls-files data` prints nothing, and `git status` shows no SQLite file.
- Issue #7 has the two comments.

## Sources

Checked 2026-12-20. Pages behind a sign-in were not opened.

- ProQuest TDM Studio field dictionary (tag names) and FAQ (export limit, uploads): proquest.libguides.com/tdmstudio.
- ProQuest title list for Canadian Newsstream (years of the three titles).
- Third-party sample files and notebooks that show the nesting and the reading order `FullText`, `HiddenText`, `Text`: a George Washington University Libraries repository, a University of Michigan course repository and a Brown University Library guide.
- New York University Libraries' TDM Studio guide (how to request a workbench; contact: Data Services).

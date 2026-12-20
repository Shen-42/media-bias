# TDM Studio bundle

This folder runs the crash filter, the labelling rules and wire dedupe on ProQuest TDM Studio documents. It was written for the Toronto Star, the Toronto Sun and the Globe and Mail in Canadian Newsstream. The design is in `docs/designs/tdm-studio-bundle.md`.

It has been tested on synthetic documents only (`tdm/fixtures/`). It has not run on TDM Studio.

Article text stays in the workbench. Only the export file leaves it: labels keyed by ProQuest document ID, counts and rates.

## On your own machine

```bash
python -m tdm.build            # writes dist/tdm_bundle.zip
```

Upload the zip to the workbench (AppStream "My Files", then the Jupyter "Upload" button) and unpack it. Run the commands below from inside the unpacked `tdm_bundle/` folder.

## In the workbench

1. Check the environment.

   ```bash
   python -m tdm.preflight
   ```

   It needs Python 3.11 or later, `spacy` 3.8, `spacy-curated-transformers`, `torch`, `datasketch`, `pandas`, `numpy`, and the spaCy models `en_core_web_trf` 3.8.0 and `en_core_web_sm` 3.8.0. If the workbench reaches the internet, install them with `pip` and `python -m spacy download`. If it does not, download the wheels and the two model packages on your own machine and upload them with the bundle; `en_core_web_trf` is about 450 MB and `torch` is larger. Neither route has been tried.

2. Build a small dataset first, for example one month of one newspaper, and label it.

   ```bash
   python -m tdm.run <dataset folder> --work ~/work/work.sqlite
   ```

   Read the counts it prints. `stored:<outlet>` should be most of the documents. A large `other_publication:<title>` count for a title that is one of the three newspapers means the title is spelled differently from what `tdm/ingest.py` expects. A large `no_text`, `no_date` or `no_goid` count means the reader does not fit the real files.

3. Export.

   ```bash
   python -m tdm.export --work ~/work/work.sqlite --out ~/work/export.sqlite
   ```

   The command stops if any value is outside its column's allowed set, and prints the file size against `--max-mb` (default 15). Request the export through TDM Studio's review. If per-sentence rows are refused or the file is too large, export the aggregate tables alone:

   ```bash
   python -m tdm.export --work ~/work/work.sqlite --out ~/work/rates.sqlite --tables rates counts meta
   ```

`work.sqlite` holds article text. Do not export it.

## What the export holds

| Table | Rows |
| --- | --- |
| `meta` | the bundle's commit and the Python, spaCy and model versions |
| `counts` | per outlet and year: documents, crash articles, in-scope articles |
| `articles` | crash articles: document ID, outlet, date, crash metadata, wire group |
| `sentences` | crash sentences of in-scope articles: document ID, part, index, quoted, attributed |
| `labels` | the rule labels of those sentences |
| `rates` | rates by outlet and year with 95% bootstrap intervals over articles |

The rates cover non-quoted body text of initial reports whose headline is a crash sentence, canonical copies only (codebook §10). There are no police releases in the workbench, so these are not the main study's newsroom rates.

The rules and the crash filter were tuned and tested on CityNews, CTV and Global web text. No accuracy figure exists for newspaper text.

## Not confirmed

1. Whether the library's TDM Studio includes Canadian Newsstream, and which years of each title.
2. How the XML nests and how the three publication titles are spelled. The tag names are from ProQuest's field dictionary; the rest is from third-party sample files.
3. The workbench's Python version. Third-party notebooks show 3.9 or 3.10. The bundle needs 3.11.
4. Whether packages and models can be installed from the internet, or uploaded at this size.
5. Whether a run with the small parser (`en_core_web_sm`) is wanted if the transformer model cannot be installed. It changes labels (D-105, D-131), so its rates would not be comparable with the main study.
6. Whether per-sentence labels, a publication date and a SQLite file pass ProQuest's export review, and whether the limit is 15 or 30 MB a week.
7. Whether labels keyed by document ID may be committed to a public repository under the licence.
8. Whether the dataset should be every document of the three titles in the study window (2023-01-01 to 2026-10-31) or a search for crash words first.

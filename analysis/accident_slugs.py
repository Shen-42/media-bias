"""Accident-only slugs, 2019 to 2022: a sensitivity table and counts (issue #8, D-156).

The slug filter never matched "accident" alone, so those URLs are not in the main series
(D-142). They are fetched into data/history_slugs.sqlite (./run_history.sh slugs) and
reported here next to the main sample. The main tables are not rewritten. Nothing is written
unless the history corpus and the slug database both pass their completeness checks
(docs/designs/accident-decline.md, "Accident-only slugs: sensitivity").

Outputs (aggregates only):
  analysis/tables/accident_slug_sensitivity.csv  "accident" by year, with and without them
  analysis/tables/accident_slug_counts.csv       what was found, fetched and kept, and the
                                                 count of the same kind of slug in 2023 to 2026

    python -m analysis.accident_slugs
"""

import argparse
import sqlite3
import sys
from pathlib import Path

import pandas as pd

from analysis import accident_trend as t
from collect import history
from common import config

SAMPLES = ("main", "with_accident_slugs")
MEASURES = {  # series -> measures reported
    "body_no_wire": ["accident_term"],
    "body_with_wire": ["accident_term"],
    "article": t.ART_MEASURES,
}
COUNTS = ["found", "fetched", "failed", "out_of_window", "articles", "in_scope", "initial"]
COUNT_COLUMNS = ["outlet", "window", "year", "year_basis", *COUNTS, "pages_read", "walk_ended"]


def sensitivity(main_path: str, history_path: str, slugs_path: str) -> pd.DataFrame:
    """Year rates of the "accident" measures under both samples. `with_accident_slugs` adds
    the slug database's in-scope articles to 2019 to 2022; wire groups are found again."""
    out = []
    for sample in SAMPLES:
        extra = (slugs_path,) if sample == "with_accident_slugs" else ()
        arts, sents, docs = t.load_both(main_path, history_path, extra)
        frames = t.unit_frames(arts, sents, t.wire_groups(docs))
        for name, measures in MEASURES.items():
            out.append(t.series(frames[name], "year", measures).assign(series=name, sample=sample))
    cols = ["outlet", "sample", "series", "year", "measure", *t.COLUMNS, "small"]
    return pd.concat(out)[cols].sort_values(["outlet", "series", "measure", "year", "sample"])


def counts(con) -> pd.DataFrame:
    """Per outlet: what the slug fetch did with its URLs and what the filters kept, by
    publication year, and the accident-only slugs found for 2023 to 2026 (never fetched)."""
    urls = pd.read_sql(
        "SELECT outlet, url_date, lastmod, topic_hint, status FROM discovered_urls", con
    )
    arts = pd.read_sql(
        "SELECT outlet, published, is_crash, is_toronto, article_type FROM articles", con
    )
    try:
        walk = {r[0]: (r[1], r[2]) for r in con.execute("SELECT * FROM later_walk")}
    except sqlite3.OperationalError:  # slugs-later has not run
        walk = {}

    def kept(a: pd.DataFrame) -> dict:
        scope = a[(a.is_crash == 1) & (a.is_toronto == 1)]
        return {
            "articles": len(a),
            "in_scope": len(scope),
            "initial": int((scope.article_type == "initial").sum()),
        }

    rows = []
    for outlet in history.OUTLETS:
        u = urls[(urls.outlet == outlet) & (urls.topic_hint == "accident_slug")]
        kind = u.status.map(history._kind)
        a = arts[arts.outlet == outlet]
        early = {"outlet": outlet, "window": "2019-2022", "year_basis": "published"}
        rows.append(
            early
            | {
                "year": "all",
                "found": len(u),
                "fetched": int((kind == "fetched").sum()),
                "failed": int(kind.str.startswith("failed").sum()),
                "out_of_window": int((kind == "skipped:out_of_window").sum()),
            }
            | kept(a)
        )
        year = a.published.fillna("").str[:4]
        for y in range(int(history.WINDOW[0][:4]), int(history.WINDOW[1][:4]) + 1):
            rows.append(early | {"year": str(y)} | kept(a[year == str(y)]))
        basis = "url_date" if outlet == "citynews" else "lastmod"
        found = urls[(urls.outlet == outlet) & (urls.topic_hint == "accident_slug_later")]
        year = found[basis].fillna("").str[:4]
        later = {"outlet": outlet, "window": "2023-2026", "year_basis": basis}
        for y in range(int(history.LATER[0][:4]), int(history.LATER[1][:4]) + 1):
            rows.append(later | {"year": str(y), "found": int((year == str(y)).sum())})
        pages, ended = walk.get(outlet, (None, "not run"))
        rows.append(
            later | {"year": "all", "found": len(found), "pages_read": pages, "walk_ended": ended}
        )
    out = pd.DataFrame(rows, columns=COUNT_COLUMNS)
    whole = [*COUNTS, "pages_read"]
    out[whole] = out[whole].astype("Int64")  # blank where a count does not apply
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--main", default=config.load()["corpus"]["db"])
    ap.add_argument("--history", default=history.DB)
    ap.add_argument("--slugs", default=history.SLUG_DB)
    ap.add_argument("--out", default=str(config.ROOT), help="repo root to write under")
    args = ap.parse_args(argv)
    try:
        con = history.read_only(args.history)
        left = history.problems(con, args.main)
        con.close()
        slugs = history.read_only(args.slugs)
        left += [f"slugs, {p}" for p in history.slug_problems(slugs)]
    except sqlite3.OperationalError as e:
        left = [f"a database could not be read: {e}"]
    if left:
        print("not complete; nothing written:\n  " + "\n  ".join(left))
        return 1
    sens = sensitivity(args.main, args.history, args.slugs)
    tables = Path(args.out) / "analysis" / "tables"
    tables.mkdir(parents=True, exist_ok=True)
    sens.to_csv(tables / "accident_slug_sensitivity.csv", index=False)
    count = counts(slugs)
    count.to_csv(tables / "accident_slug_counts.csv", index=False)
    print(count.to_string(index=False))
    acc = sens[(sens.series == t.PRIMARY) & (sens.measure == "accident_term")]
    for outlet in history.OUTLETS:
        for sample in SAMPLES:
            cells = acc[(acc.outlet == outlet) & (acc["sample"] == sample)]
            base = cells[cells.year == t.BASELINE].round(4)[["rate", "ci_lo", "ci_hi"]]
            print(f"{outlet} {sample}: {t.BASELINE} {base.to_dict('records')};"
                  f" lower than {t.BASELINE} in {t.lower_years(cells)};"
                  f" first sustained year {t.first_lower_year(cells)}")  # fmt: skip
    return 0


if __name__ == "__main__":
    sys.exit(main())

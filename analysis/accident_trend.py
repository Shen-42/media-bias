""" "Accident" by year and quarter, 2019 to 2026, CityNews and Global (issue #8).

2019 to 2022 comes from the history corpus (data/history.sqlite, collect/history.py) and
2023 to 2026 from the main corpus, opened read-only. The sample, the measures and the rule for
reading them were fixed before results (docs/designs/accident-decline.md, D-144). Nothing is
written until the history corpus passes its completeness check.

Outputs (aggregates only):
  analysis/tables/accident_by_year.csv      every series, by outlet and year
  analysis/tables/accident_by_quarter.csv   the primary series, by outlet and quarter
  analysis/tables/history_coverage.csv      what was collected and how the sample is made up
  analysis/figures/accident_by_quarter.svg  the quarter table as a figure

    python -m analysis.accident_trend
"""

import argparse
import re
import sys
from pathlib import Path

import pandas as pd

from analysis.aggregate import load, rates
from collect import discover, history
from collect.dedupe import groups
from common import config, db
from nlp.score import wilson

OUTLETS = list(history.OUTLETS)
MAIN_WINDOW = (config.load()["corpus"]["start"], config.load()["corpus"]["end"])
BASELINE = "2019"
SMALL = 10  # a cell with fewer articles is flagged and not read
VOICE = ["agentless_passive", "passive_with_agent", "active", "intransitive", "nominal"]
SENT_MEASURES = ["accident_term", *[f"voice_{v}" for v in VOICE], "vehicle_word", "driver"]
ART_MEASURES = ["article_any_accident_word", "article_accident_term"]
PRIMARY = "body_no_wire"
ACCIDENT_WORD = re.compile(r"\baccidents?\b", re.I)
COLUMNS = ["rate", "ci_lo", "ci_hi", "wilson_lo", "wilson_hi", "k", "n_units", "n_articles"]
PANELS = [  # the figure's columns
    ("accident_term", '"Accident" names the crash'),
    ("voice_agentless_passive", "Agentless passive"),
    ("vehicle_word", "A vehicle is shown hitting"),
]


def _quarter(published: pd.Series) -> pd.Series:
    month = published.str[5:7].astype(int)
    return published.str[:4] + "Q" + ((month - 1) // 3 + 1).astype(str)


def load_both(main_path: str, history_path: str, extra: tuple[str, ...] = ()):
    """In-scope articles and crash sentences of the two outlets, each period from its own
    database, plus the per-article flag for any non-quoted body "accident". `extra` names
    further databases of the history window (the accident-only slugs, D-156)."""
    arts, sents, flags, docs, urls = [], [], [], [], {}
    early = [(path, history.WINDOW) for path in (history_path, *extra)]
    for path, (start, end) in (*early, (main_path, MAIN_WINDOW)):
        con = history.read_only(path)
        a, s = load(con)
        keep = a.outlet.isin(OUTLETS) & a.published.between(start, end)
        a = a[keep]
        arts.append(a)
        sents.append(s[s.article_id.isin(a.article_id)])
        body = pd.read_sql(
            "SELECT article_id, text FROM sentences WHERE part='body' AND text_source != 'quoted'",
            con,
        )
        body = body[body.article_id.isin(a.article_id)]
        hit = body.text.str.contains(ACCIDENT_WORD)
        flags.append(hit.groupby(body.article_id).any())
        urls |= dict(con.execute("SELECT id, url FROM articles"))
        # wire groups are found among every crash article of the two outlets (collect.dedupe)
        docs += [
            tuple(r)
            for r in con.execute(
                "SELECT id, published, text FROM articles WHERE is_crash=1 AND outlet IN (?,?)"
                " AND published BETWEEN ? AND ?",
                (*OUTLETS, start, end),
            )
        ]
        con.close()
    arts, sents = pd.concat(arts, ignore_index=True), pd.concat(sents, ignore_index=True)
    arts["any_accident_word"] = arts.article_id.map(pd.concat(flags)).eq(True)
    arts["url"] = arts.article_id.map(urls)
    return arts, sents, docs


def wire_groups(docs: list[tuple[str, str, str]]) -> set[str]:
    """IDs of articles in a wire group, found among the crash articles of the two outlets
    in both databases together (`collect.dedupe.groups`). Nothing is written back."""
    return set(groups(docs))


def unit_frames(arts: pd.DataFrame, sents: pd.DataFrame, wire: set) -> dict[str, pd.DataFrame]:
    """One frame per series with 0/1 measure columns, a year and a quarter."""
    s = sents[(sents.article_type == "initial") & (sents.text_source != "quoted")].copy()
    hitter = s["hitter"] if "hitter" in s else pd.Series(index=s.index, dtype=object)
    known = hitter.notna() & (hitter != "unclear")  # as analysis.hitter_measures
    s["vehicle_word"] = (hitter == "vehicle").astype(float).where(known)
    s["driver"] = (hitter == "driver").astype(float).where(known)
    s["quarter"] = _quarter(s.published)
    body = s[s.part == "body"]
    a = arts[arts.article_type == "initial"].copy()
    a["quarter"] = _quarter(a.published)
    a["article_any_accident_word"] = a.any_accident_word.astype(float)
    counted = set(body[body.accident_term == 1].article_id)
    a["article_accident_term"] = a.article_id.isin(counted).astype(float)
    return {
        "body_no_wire": body[~body.article_id.isin(wire)],
        "body_with_wire": body,
        "headline": s[s.part == "headline"],
        "article": a,
    }


def series(frame: pd.DataFrame, by: str, measures: list[str]) -> pd.DataFrame:
    """Rates by outlet and `by` with the article bootstrap interval, the Wilson interval over
    units, the count of positive units, and the small-cell flag."""
    r = rates(frame, ["outlet", by], measures)
    if r.empty:
        return pd.DataFrame(columns=["outlet", by, "measure", *COLUMNS, "small"])
    r = r[r.n_units > 0].copy()
    r["k"] = (r.rate * r.n_units).round().astype(int)
    bounds = [wilson(k, n) for k, n in zip(r.k, r.n_units, strict=True)]
    r["wilson_lo"], r["wilson_hi"] = [b[0] for b in bounds], [b[1] for b in bounds]
    r["small"] = (r.n_articles < SMALL).astype(int)
    return r[["outlet", by, "measure", *COLUMNS, "small"]]


def tables(frames: dict[str, pd.DataFrame]) -> tuple[pd.DataFrame, pd.DataFrame]:
    year = [
        series(f, "year", ART_MEASURES if name == "article" else SENT_MEASURES).assign(series=name)
        for name, f in frames.items()
    ]
    year = pd.concat(year)[["outlet", "series", "year", "measure", *COLUMNS, "small"]]
    quarter = series(frames[PRIMARY], "quarter", SENT_MEASURES).assign(series=PRIMARY)
    return year, quarter[["outlet", "series", "quarter", "measure", *COLUMNS, "small"]]


def differs(a, b) -> bool:
    """Reading rule 3: both the bootstrap intervals and the Wilson intervals are disjoint.
    Bounds that touch overlap, and a missing bound gives False."""

    def apart(lo, hi) -> bool:
        return bool(a[hi] < b[lo] or b[hi] < a[lo])  # False when a bound is NaN

    return apart("ci_lo", "ci_hi") and apart("wilson_lo", "wilson_hi")


def lower_years(cells: pd.DataFrame) -> list[str]:
    """Reading rule 4 on one outlet's year cells for one measure: the years after the
    baseline that are not small, differ from the baseline and are lower. Empty when the
    baseline is missing or small."""
    c = cells.set_index("year")
    if BASELINE not in c.index or c.small[BASELINE]:
        return []
    base = c.loc[BASELINE]
    later = c[(c.index > BASELINE) & (c.small == 0)]
    return [y for y, row in later.iterrows() if row.rate < base.rate and differs(row, base)]


def first_lower_year(cells: pd.DataFrame) -> str | None:
    """Reading rule 5: the first year from which every later year that is not small differs
    from the baseline and is lower. None if there is no such year."""
    lower = set(lower_years(cells))
    read = sorted(cells[(cells.year > BASELINE) & (cells.small == 0)].year)
    for i, y in enumerate(read):
        if all(later in lower for later in read[i:]):
            return y
    return None


def coverage(history_con, arts: pd.DataFrame, body: pd.DataFrame, wire: set) -> pd.DataFrame:
    """Per outlet and year: what the history crawl did with its URLs, and how the in-scope
    sample is made up on both sides of 2023."""
    urls = pd.read_sql(
        "SELECT url, outlet, url_date, lastmod, topic_hint, status FROM discovered_urls"
        " WHERE topic_hint IN ('crash', 'accident_slug')",
        history_con,
    )
    urls["year"] = urls.url_date.fillna(urls.lastmod).str[:4].fillna("none")
    kind = urls.status.map(history._kind).str.replace(":", "_")
    kind = kind.where(~kind.str.startswith("failed"), "failed")
    urls["kind"] = kind.where(urls.topic_hint == "crash", "accident_only_slugs")
    u = urls.groupby(["outlet", "year", "kind"]).size().unstack(fill_value=0)
    # a kind with no URL still gets its column, so "none failed" can be read from the table
    u = u.reindex(columns=sorted({*u.columns, "failed", "fetched"}), fill_value=0)
    stored = pd.read_sql("SELECT outlet, published FROM articles", history_con)
    stored["year"] = stored.published.fillna("").str[:4].replace("", "none")
    n_art = stored.groupby(["outlet", "year"]).size().rename("articles")
    a = arts.copy()
    a["initial"] = a.article_type == "initial"
    a["in_wire_group"] = a.article_id.isin(wire)
    a["tier1"] = a.url.map(lambda u: discover.fetch_tier(u) == 1)
    ud = a.url.map(discover.url_date)  # CityNews URLs carry a date; Global's do not
    a["quarter_mismatch"] = (_quarter(a.published) != _quarter(ud.fillna(a.published))).where(
        ud.notna()
    )
    g = a.groupby(["outlet", "year"])
    comp = pd.DataFrame(
        {
            "in_scope": g.size(),
            "initial": g.initial.sum(),
            "share_in_wire_group": g.in_wire_group.mean(),
            "share_tier1": g.tier1.mean(),
            "share_quarter_mismatch": g.quarter_mismatch.apply(
                lambda s: s.dropna().astype(float).mean()
            ),
        }
    )
    comp["crash_sentences_per_initial"] = body.groupby(["outlet", "year"]).size() / comp.initial
    out = u.join(n_art, how="outer").join(comp, how="outer").reset_index()
    out.insert(2, "url_year_basis", out.outlet.map({"citynews": "url_date", "global": "lastmod"}))
    return out.sort_values(["outlet", "year"])


AXIS_TOPS = (0.05, 0.10, 0.20, 0.50, 1.0)


def axis_top(cells: pd.DataFrame) -> float:
    """The y-axis top of one figure column (D-154): the smallest step at or above the highest
    upper interval bound among cells that are not small. No such cell gives the lowest step."""
    high = cells.ci_hi[cells.small == 0].max()
    return next(s for s in AXIS_TOPS if pd.isna(high) or s >= high)


def svg(quarter: pd.DataFrame) -> str:
    """The primary series by quarter: two outlets by three measures, one dot per cell with a
    bar for the bootstrap interval. A hollow dot is a cell with fewer than 10 articles. Each
    column has its own y-axis top (`axis_top`), shared by both outlets."""
    ink, soft, grid, axis, mark = "#222222", "#666666", "#e7e7e7", "#c2c2c2", "#257de0"
    quarters = [f"{y}Q{q}" for y in range(2019, 2027) for q in range(1, 5)]
    w, h, left, top, pw, ph, gx, gy = 960, 460, 52, 76, 268, 150, 34, 52
    step = pw / len(quarters)
    names = {"citynews": "CityNews", "global": "Global News"}
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"'
        f' font-family="Helvetica, Arial, sans-serif" font-size="12">',
        f'<rect width="{w}" height="{h}" fill="#ffffff"/>',
        f'<text x="{left}" y="18" font-size="14" fill="{ink}">Share of crash sentences by quarter:'
        " body text of initial reports, wire stories left out</text>",
        f'<text x="{left}" y="34" fill="{soft}">Dot: rate. Bar: 95% bootstrap interval over'
        " articles. Hollow dot: fewer than 10 articles, not read.</text>",
        f'<text x="{left}" y="49" fill="{soft}">The scale differs by column. Hollow triangle:'
        " a hollow dot above the scale.</text>",
    ]
    for col, (measure, title) in enumerate(PANELS):
        ymax = axis_top(quarter[quarter.measure == measure])
        for row, outlet in enumerate(OUTLETS):
            x0, y0 = left + col * (pw + gx), top + row * (ph + gy)
            out.append(f'<text x="{x0}" y="{y0 - 10}" fill="{ink}">{names[outlet]}: {title}</text>')
            for pct in (0, 50 * ymax, 100 * ymax):
                y = y0 + ph * (1 - pct / (100 * ymax))
                out.append(
                    f'<line x1="{x0}" y1="{y:.2f}" x2="{x0 + pw}" y2="{y:.2f}"'
                    f' stroke="{grid if pct else axis}"/>'
                    f'<text x="{x0 - 6}" y="{y + 4:.2f}" text-anchor="end" fill="{soft}">'
                    f"{pct:g}%</text>"
                )
            for i, year in enumerate(range(2019, 2027)):
                x = x0 + 4 * i * step
                out.append(
                    f'<line x1="{x:.2f}" y1="{y0 + ph}" x2="{x:.2f}" y2="{y0 + ph + 4}"'
                    f' stroke="{axis}"/>'
                    f'<text x="{x + 2:.2f}" y="{y0 + ph + 16}" fill="{soft}">{year}</text>'
                )
            x21 = x0 + 8 * step
            out.append(
                f'<line x1="{x21:.2f}" y1="{y0}" x2="{x21:.2f}" y2="{y0 + ph}" stroke="{soft}"'
                ' stroke-dasharray="3 3"/>'
            )
            if col == 0:
                out.append(f'<text x="{x21 + 4:.2f}" y="{y0 + 20}" fill="{soft}">2021</text>')
            cells = quarter[(quarter.measure == measure) & (quarter.outlet == outlet)]
            for c in cells.itertuples():
                x = x0 + (quarters.index(c.quarter) + 0.5) * step
                lo, hi, rate = (
                    y0 + ph * (1 - min(v, ymax) / ymax) for v in (c.ci_lo, c.ci_hi, c.rate)
                )
                out.append(
                    f'<line x1="{x:.2f}" y1="{lo:.2f}" x2="{x:.2f}" y2="{hi:.2f}" stroke="{mark}"'
                    f' stroke-width="1.5" opacity="{0.4 if c.small else 1}"/>'
                )
                if c.rate > ymax:  # only a small cell can be above the scale
                    out.append(
                        f'<path class="cell" d="M{x - 4:.2f} {y0 + 5:.2f} L{x + 4:.2f}'
                        f' {y0 + 5:.2f} L{x:.2f} {y0 - 2:.2f} Z" stroke="{mark}"'
                        ' stroke-width="1.5" fill="#ffffff"/>'
                    )
                else:
                    out.append(
                        f'<circle class="cell" cx="{x:.2f}" cy="{rate:.2f}" r="3" stroke="{mark}"'
                        f' stroke-width="1.5" fill="{"#ffffff" if c.small else mark}"/>'
                    )
    return "\n".join([*out, "</svg>"]) + "\n"


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--main", default=config.load()["corpus"]["db"])
    ap.add_argument("--history", default=history.DB)
    ap.add_argument("--out", default=str(config.ROOT), help="repo root to write under")
    args = ap.parse_args(argv)
    con = db.connect(args.history)
    left = history.problems(con, args.main)
    if left:
        print("history corpus is not complete; nothing written:\n  " + "\n  ".join(left))
        return 1
    arts, sents, docs = load_both(args.main, args.history)
    wire = wire_groups(docs)
    frames = unit_frames(arts, sents, wire)
    year, quarter = tables(frames)
    out = Path(args.out)
    (out / "analysis" / "tables").mkdir(parents=True, exist_ok=True)
    (out / "analysis" / "figures").mkdir(parents=True, exist_ok=True)
    year.to_csv(out / "analysis" / "tables" / "accident_by_year.csv", index=False)
    quarter.to_csv(out / "analysis" / "tables" / "accident_by_quarter.csv", index=False)
    cov = coverage(con, arts, frames["body_with_wire"], wire)
    cov.to_csv(out / "analysis" / "tables" / "history_coverage.csv", index=False)
    (out / "analysis" / "figures" / "accident_by_quarter.svg").write_text(svg(quarter))
    acc = year[(year.series == PRIMARY) & (year.measure == "accident_term")]
    print(acc.round(4).to_string(index=False))
    for outlet in OUTLETS:
        cells = acc[acc.outlet == outlet]
        print(f"{outlet}: lower than {BASELINE} in {lower_years(cells)};"
              f" first sustained year {first_lower_year(cells)}")  # fmt: skip
    return 0


if __name__ == "__main__":
    sys.exit(main())

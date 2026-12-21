"""The "accident" trend tables, on two small temp databases and hand-built cells."""

import xml.etree.ElementTree as ET

import pandas as pd
import pytest

from analysis import accident_trend as t
from collect import history
from common import db

BODY = "A {who} was struck by a {what} near {a} Street and {b} Avenue on {day} night police said "


def _text(i):
    words = [f"w{i}x{j}" for j in range(60)]  # distinct bodies: no wire group by accident
    return " ".join(words)


def _corpus(path, rows):
    """rows: (id, outlet, published, [(part, text_source, accident_term, voice, hitter, text)])"""
    con = db.connect(path)
    history._expected(con)
    for i, outlet in enumerate(history.OUTLETS):
        con.execute("INSERT INTO sitemaps_expected VALUES (?,?)", (f"s{i}", outlet))
        con.execute("INSERT INTO sitemaps_done VALUES (?,?)", (f"s{i}", outlet))
    for aid, outlet, published, text, sents in rows:
        url = f"https://x.ca/{published[:4]}/{published[5:7]}/{published[8:]}/pedestrian-{aid}/"
        con.execute(
            "INSERT INTO discovered_urls (url, outlet, url_date, topic_hint, status)"
            " VALUES (?,?,?,'crash','fetched')",
            (url, outlet, published),
        )
        con.execute(
            "INSERT INTO articles (id, outlet, url, published, text, is_crash, is_toronto,"
            " article_type) VALUES (?,?,?,?,?,1,1,'initial')",
            (aid, outlet, url, published, text),
        )
        for n, (part, source, accident, voice, hitter, stext) in enumerate(sents):
            sid = f"{aid}:{part[0]}:{n}"
            con.execute(
                "INSERT INTO sentences (id, article_id, part, idx, text, is_crash, text_source)"
                " VALUES (?,?,?,?,?,1,?)",
                (sid, aid, part, n, stext, source),
            )
            labels = {
                "accident_term": accident,
                "voice": voice,
                "hitter": hitter,
                "driver_reference": "vehicle",  # analysis.aggregate.load needs these columns
                "focus": "vru",
                "vru_as_actor": "false",
            }
            for label, value in labels.items():
                if value is not None:
                    con.execute(
                        "INSERT INTO labels (sentence_id, label, source, value)"
                        " VALUES (?,?,'rule',?)",
                        (sid, label, value),
                    )
    con.commit()
    con.close()
    return path


def _sent(accident="false", source="newsroom", part="body", hitter="vehicle", text="A crash."):
    return (part, source, accident, "active", hitter, text)


@pytest.fixture
def paths(tmp_path):
    wire = "the same wire story ran in both outlets " + _text(99)
    hist = [
        ("h1", "citynews", "2019-02-01", _text(1), [_sent("true", text="An accident."), _sent()]),
        ("h2", "citynews", "2019-05-01", _text(2), [_sent("true", source="quoted")]),
        ("h3", "global", "2019-03-01", wire, [_sent("true")]),
        ("h4", "global", "2022-12-31", _text(4), [_sent(part="headline"), _sent(hitter="unclear")]),
    ]
    main = [
        ("m1", "citynews", "2023-01-01", wire, [_sent(text="It was no accident, he said.")]),
        ("m2", "global", "2025-06-01", _text(6), [_sent(hitter=None)]),
        ("m3", "ctv", "2025-06-01", _text(7), [_sent("true")]),
    ]
    return (
        _corpus(str(tmp_path / "main.sqlite"), main),
        _corpus(str(tmp_path / "history.sqlite"), hist),
    )


def _year(paths):
    arts, sents, docs = t.load_both(*paths)
    wire = t.wire_groups(docs)
    frames = t.unit_frames(arts, sents, wire)
    year, quarter = t.tables(frames)
    return year.set_index(["outlet", "series", "year", "measure"]), quarter, wire, arts


def test_each_period_comes_from_its_own_database_and_other_outlets_are_left_out(paths):
    year, _, _, arts = _year(paths)
    assert set(arts.article_id) == {"h1", "h2", "h3", "h4", "m1", "m2"}
    assert set(year.index.get_level_values("outlet")) == {"citynews", "global"}


def test_series_counts_units_and_leaves_out_quotes(paths):
    year, _, _, _ = _year(paths)
    cell = year.loc[("citynews", "body_with_wire", "2019", "accident_term")]
    # h1 has two newsroom sentences, one with the term; h2's only sentence is quoted
    assert (cell.k, cell.n_units, cell.n_articles, cell.small) == (1, 2, 1, 1)
    assert cell.rate == 0.5 and cell.wilson_lo < 0.5 < cell.wilson_hi


def test_wire_groups_span_both_databases(paths):
    year, _, wire, _ = _year(paths)
    assert wire == {"h3", "m1"}  # the same body in the history and the main corpus
    assert ("global", "body_with_wire", "2019", "accident_term") in year.index
    assert ("global", "body_no_wire", "2019", "accident_term") not in year.index


def test_hitter_measures_leave_out_unclear_and_unset(paths):
    year, _, _, _ = _year(paths)
    assert year.loc[("citynews", "body_with_wire", "2019", "vehicle_word")].n_units == 2
    # h4's body sentence has an unclear hitter and m2's has none: no row at all
    assert ("global", "body_with_wire", "2022", "vehicle_word") not in year.index
    assert ("global", "body_with_wire", "2025", "vehicle_word") not in year.index
    assert year.loc[("global", "headline", "2022", "vehicle_word")].k == 1


def test_bracket_measures_are_per_article(paths):
    year, _, _, _ = _year(paths)
    word = year.loc[("citynews", "article", "2019", "article_any_accident_word")]
    term = year.loc[("citynews", "article", "2019", "article_accident_term")]
    # h1 says "accident" outside quotes; h2 only inside a quote
    assert (word.k, word.n_units) == (1, 2) and (term.k, term.n_units) == (1, 2)
    # m1 has the word in a sentence the rules did not count
    assert year.loc[("citynews", "article", "2023", "article_any_accident_word")].k == 1
    assert year.loc[("citynews", "article", "2023", "article_accident_term")].k == 0


def test_quarter_table_holds_the_primary_series_only(paths):
    _, quarter, _, _ = _year(paths)
    assert set(quarter.series) == {"body_no_wire"}
    assert "2019Q1" in set(quarter.quarter) and "2025Q2" in set(quarter.quarter)


def _cell(year, rate, lo, hi, wlo=None, whi=None, small=0):
    return {
        "year": year,
        "rate": rate,
        "ci_lo": lo,
        "ci_hi": hi,
        "wilson_lo": lo if wlo is None else wlo,
        "wilson_hi": hi if whi is None else whi,
        "small": small,
    }


def test_differs_needs_both_interval_types_apart():
    a = _cell("2019", 0.30, 0.20, 0.40)
    assert t.differs(a, _cell("2025", 0.05, 0.01, 0.10))
    assert not t.differs(a, _cell("2025", 0.15, 0.10, 0.20))  # bounds that touch overlap
    # a zero-width bootstrap interval at 0 is apart, but the Wilson intervals overlap
    assert not t.differs(
        _cell("2019", 0.02, 0.01, 0.03, 0.005, 0.06), _cell("2025", 0, 0, 0, 0, 0.05)
    )
    assert not t.differs(a, _cell("2025", 0.05, float("nan"), float("nan")))


def _cells(*cells):
    return pd.DataFrame([_cell(*c) if isinstance(c, tuple) else c for c in cells])


def test_first_lower_year_after_a_step_down():
    cells = _cells(
        ("2019", 0.30, 0.20, 0.40),
        ("2020", 0.28, 0.18, 0.38),
        ("2021", 0.05, 0.01, 0.10),
        ("2022", 0.04, 0.01, 0.09),
        _cell("2023", 0.50, 0.00, 1.00, small=1),  # a small year is not read
        ("2024", 0.02, 0.00, 0.05),
    )
    assert t.lower_years(cells) == ["2021", "2022", "2024"]
    assert t.first_lower_year(cells) == "2021"


def test_no_fall_and_a_fall_that_does_not_last():
    flat = _cells(("2019", 0.05, 0.01, 0.10), ("2020", 0.04, 0.01, 0.09), ("2021", 0.0, 0.0, 0.02))
    assert t.lower_years(flat) == [] and t.first_lower_year(flat) is None
    back = _cells(
        ("2019", 0.30, 0.20, 0.40), ("2020", 0.05, 0.01, 0.10), ("2021", 0.25, 0.15, 0.35)
    )
    assert t.lower_years(back) == ["2020"] and t.first_lower_year(back) is None


def test_the_seam_year_and_a_small_or_missing_baseline():
    seam = _cells(("2019", 0.30, 0.20, 0.40), ("2022", 0.28, 0.18, 0.38), ("2023", 0.01, 0.0, 0.03))
    assert t.first_lower_year(seam) == "2023"
    small = _cells(_cell("2019", 0.30, 0.20, 0.40, small=1), ("2023", 0.01, 0.0, 0.03))
    assert t.lower_years(small) == [] and t.first_lower_year(small) is None
    assert t.first_lower_year(_cells(("2020", 0.30, 0.20, 0.40), ("2023", 0.01, 0.0, 0.03))) is None


def _quarter_cells(*rows):
    """Figure cells: (outlet, quarter, measure, rate, ci_lo, ci_hi, small)."""
    cols = ["outlet", "quarter", "measure", "rate", "ci_lo", "ci_hi", "small"]
    return pd.DataFrame(rows, columns=cols)


@pytest.mark.parametrize(
    ("high", "top"),
    [(0.03, 0.05), (0.05, 0.05), (0.07, 0.10), (0.11, 0.20), (0.31, 0.50), (0.9, 1.0)],
)
def test_axis_top_is_the_smallest_step_at_or_above_the_highest_bound(high, top):
    cells = _quarter_cells(
        ("citynews", "2019Q1", "accident_term", high / 2, 0.0, high, 0),
        ("global", "2019Q1", "accident_term", 0.01, 0.0, 0.02, 0),
    )
    assert t.axis_top(cells) == top


def test_axis_top_ignores_small_cells_and_falls_back_to_the_lowest_step():
    small = ("citynews", "2019Q1", "accident_term", 0.6, 0.2, 0.9, 1)
    read = ("global", "2019Q2", "accident_term", 0.04, 0.02, 0.08, 0)
    assert t.axis_top(_quarter_cells(small, read)) == 0.10
    assert t.axis_top(_quarter_cells(small)) == 0.05
    assert t.axis_top(_quarter_cells()) == 0.05


def test_svg_scales_each_column_and_marks_a_small_cell_above_the_scale():
    cells = _quarter_cells(
        ("citynews", "2019Q1", "accident_term", 0.04, 0.02, 0.07, 0),
        ("global", "2019Q1", "accident_term", 0.60, 0.20, 0.90, 1),  # small, above 10%
        ("global", "2019Q2", "accident_term", 0.02, 0.00, 0.30, 1),  # small, bar cut at the top
        ("citynews", "2019Q1", "vehicle_word", 0.40, 0.30, 0.50, 0),
    )
    root = ET.fromstring(t.svg(cells))
    texts = [e.text for e in root.iter() if e.tag.endswith("text")]
    assert texts.count("10%") == 2  # accident_term: both rows share the top
    assert texts.count("50%") == 2 and texts.count("25%") == 2  # vehicle_word
    # agentless passive has no cell and takes the lowest step; 5% is also half of 10%
    assert texts.count("2.5%") == 2 and texts.count("5%") == 4
    assert any("The scale differs by column" in (x or "") for x in texts)
    marks = [e for e in root.iter() if e.get("class") == "cell"]
    assert len(marks) == len(cells)
    assert sum(e.tag.endswith("path") for e in marks) == 1  # the one cell above the scale
    top_edge = 76  # y of the panel top in the first row
    ys = [float(e.get(k)) for e in root.iter() if e.tag.endswith("line") for k in ("y1", "y2")]
    assert min(ys) >= top_edge  # no bar leaves its panel


def test_main_writes_the_four_files_when_the_corpus_is_complete(paths, tmp_path):
    main, hist = paths
    out = tmp_path / "out"
    assert t.main(["--main", main, "--history", hist, "--out", str(out)]) == 0
    year = pd.read_csv(out / "analysis" / "tables" / "accident_by_year.csv")
    assert list(year.columns)[:4] == ["outlet", "series", "year", "measure"]
    cov = pd.read_csv(out / "analysis" / "tables" / "history_coverage.csv")
    row = cov[(cov.outlet == "citynews") & (cov.year.astype(str) == "2019")].iloc[0]
    assert (row.fetched, row.articles, row.in_scope, row.initial) == (2, 2, 2, 2)
    assert row.failed == 0  # no URL failed, and the column is still there
    assert row.crash_sentences_per_initial == 1.0  # two non-quoted body sentences, two reports
    svg = ET.parse(out / "analysis" / "figures" / "accident_by_quarter.svg").getroot()
    quarter = pd.read_csv(out / "analysis" / "tables" / "accident_by_quarter.csv")
    shown = quarter[quarter.measure.isin([m for m, _ in t.PANELS])]
    dots = [e for e in svg.iter() if e.get("class") == "cell"]
    assert len(dots) == len(shown)


def test_main_writes_nothing_when_the_corpus_is_not_complete(paths, tmp_path, capsys):
    main, hist = paths
    con = db.connect(hist)
    con.execute("UPDATE discovered_urls SET status='new' WHERE outlet='global'")
    con.commit()
    out = tmp_path / "out"
    assert t.main(["--main", main, "--history", hist, "--out", str(out)]) == 1
    assert not out.exists()
    assert "not fetched yet" in capsys.readouterr().out

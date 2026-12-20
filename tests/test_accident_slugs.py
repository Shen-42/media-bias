"""The accident-only slug sensitivity table and counts, on three small temp databases."""

import hashlib

import pandas as pd
import pytest

from analysis import accident_slugs as a
from analysis import accident_trend as t
from common import db
from tests.test_accident_trend import _corpus, _sent, _text

KEYS = ["outlet", "series", "year", "measure"]


@pytest.fixture
def paths(tmp_path):
    hist = [
        ("h1", "citynews", "2019-02-01", _text(1), [_sent("true"), _sent()]),
        ("h2", "global", "2019-03-01", _text(2), [_sent()]),
    ]
    main = [
        ("m1", "citynews", "2023-01-01", _text(3), [_sent()]),
        ("m2", "global", "2025-06-01", _text(4), [_sent()]),
    ]
    slugs = [
        ("s1", "citynews", "2019-04-01", _text(5), [_sent("true", text="An accident.")]),
        ("s2", "global", "2020-04-01", _text(6), [_sent()]),
    ]
    out = [
        _corpus(str(tmp_path / f"{name}.sqlite"), rows)
        for name, rows in (("main", main), ("history", hist), ("slugs", slugs))
    ]
    con = db.connect(out[2])
    con.execute("UPDATE discovered_urls SET topic_hint='accident_slug'")
    con.commit()
    con.close()
    return out


def _args(paths, out):
    main, hist, slugs = paths
    return ["--main", main, "--history", hist, "--slugs", slugs, "--out", str(out)]


def _sha(path):
    return hashlib.sha256(open(path, "rb").read()).hexdigest()


def test_a_slug_article_enters_only_the_with_slugs_sample(paths):
    s = a.sensitivity(*paths).set_index(["outlet", "sample", "series", "year", "measure"])
    main = s.loc[("citynews", "main", "body_no_wire", "2019", "accident_term")]
    both = s.loc[("citynews", "with_accident_slugs", "body_no_wire", "2019", "accident_term")]
    assert (main.k, main.n_units, main.n_articles) == (1, 2, 1)  # h1 alone
    assert (both.k, both.n_units, both.n_articles) == (2, 3, 2)  # h1 and s1
    assert ("global", "main", "article", "2020", "article_accident_term") not in s.index
    assert ("global", "with_accident_slugs", "article", "2020", "article_accident_term") in s.index
    later = s.xs(("body_no_wire", "2023", "accident_term"), level=["series", "year", "measure"])
    assert later.loc[("citynews", "main")].equals(later.loc[("citynews", "with_accident_slugs")])


def test_main_sample_rows_equal_the_main_table_and_no_database_changes(paths, tmp_path):
    out = tmp_path / "out"
    before = [_sha(p) for p in paths]
    assert t.main(["--main", paths[0], "--history", paths[1], "--out", str(out)]) == 0
    trend = [_sha(p) for p in paths]
    assert a.main(_args(paths, out)) == 0
    assert [_sha(p) for p in paths] == trend and trend[0] == before[0] == _sha(paths[0])
    tables = out / "analysis" / "tables"
    sens = pd.read_csv(tables / "accident_slug_sensitivity.csv", dtype={"year": str})
    year = pd.read_csv(tables / "accident_by_year.csv", dtype={"year": str})
    main = sens[sens["sample"] == "main"].drop(columns="sample")
    joined = main.merge(year, on=KEYS, suffixes=("", "_main_table"))
    assert len(joined) == len(main) > 0
    for col in ("rate", "ci_lo", "ci_hi", "k", "n_units", "n_articles", "small"):
        left, right = joined[col], joined[f"{col}_main_table"]
        assert ((left == right) | (left.isna() & right.isna())).all(), col
    assert set(sens.measure) == {"accident_term", *t.ART_MEASURES}


@pytest.mark.parametrize("which", [1, 2])  # the history corpus, then the slug database
def test_main_writes_nothing_when_a_completeness_check_fails(paths, tmp_path, capsys, which):
    con = db.connect(paths[which])
    con.execute("UPDATE discovered_urls SET status='new' WHERE outlet='global'")
    con.commit()
    con.close()
    out = tmp_path / "out"
    assert a.main(_args(paths, out)) == 1
    assert not out.exists() and "not fetched yet" in capsys.readouterr().out


def test_main_writes_nothing_when_the_slug_database_is_missing(paths, tmp_path, capsys):
    out = tmp_path / "out"
    paths[2] = str(tmp_path / "absent.sqlite")
    assert a.main(_args(paths, out)) == 1
    assert not out.exists() and not (tmp_path / "absent.sqlite").exists()


def test_counts_by_window_and_year(paths):
    con = db.connect(paths[2])
    early_urls = "https://x.ca/2019/01/0{}/accident-{}/"
    rows = [
        (early_urls.format(1, "a"), "citynews", "2019-01-01", None, "failed:http_500"),
        (early_urls.format(2, "b"), "citynews", "2019-01-02", None, "skipped:out_of_window"),
    ]
    con.executemany(
        "INSERT INTO discovered_urls (url, outlet, url_date, lastmod, topic_hint, status)"
        " VALUES (?,?,?,?,'accident_slug',?)",
        rows,
    )
    later = [
        ("https://x.ca/2024/01/01/accident-c/", "citynews", "2024-01-01", None),
        ("https://x.ca/news/1/accident-d/", "global", None, "2025-02-01T00:00:00"),
        ("https://x.ca/news/2/accident-e/", "global", None, "2025-03-01T00:00:00"),
    ]
    con.executemany(
        "INSERT INTO discovered_urls (url, outlet, url_date, lastmod, topic_hint)"
        " VALUES (?,?,?,?,'accident_slug_later')",
        later,
    )
    con.execute("CREATE TABLE later_walk (outlet TEXT PRIMARY KEY, pages_read INTEGER, ended TEXT)")
    con.execute("INSERT INTO later_walk VALUES ('global', 7, 'http_404')")
    con.commit()
    c = a.counts(con).set_index(["outlet", "window", "year"])
    early = c.loc[("citynews", "2019-2022", "all")]
    assert (early.found, early.fetched, early.failed, early.out_of_window) == (3, 1, 1, 1)
    assert (early.articles, early.in_scope, early.initial) == (1, 1, 1)
    assert c.loc[("citynews", "2019-2022", "2019")].articles == 1
    assert c.loc[("citynews", "2019-2022", "2020")].articles == 0
    assert pd.isna(c.loc[("citynews", "2019-2022", "2019")].found)  # URL counts: the all row
    assert c.loc[("citynews", "2023-2026", "2024")].found == 1
    assert c.loc[("citynews", "2023-2026", "all")].walk_ended == "not run"
    g = c.loc[("global", "2023-2026", "all")]
    assert (g.found, g.year_basis, g.pages_read, g.walk_ended) == (2, "lastmod", 7, "http_404")
    assert c.loc[("global", "2023-2026", "2025")].found == 2
    assert c.loc[("global", "2023-2026", "2024")].found == 0

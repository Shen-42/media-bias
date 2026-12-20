"""History-corpus discovery, skip-known, status and the completeness check (no network)."""

import pytest
import requests

from collect import history
from common import db

G = "https://globalnews.ca/sitemap-{}.xml"
C = "https://toronto.citynews.ca/sitemap-pt-post-p{}-2020-01.xml"


def _url(loc, lastmod=None):
    mod = f"<lastmod>{lastmod}</lastmod>" if lastmod else ""
    return f"<url><loc>{loc}</loc>{mod}</url>"


class FakeFetcher:
    """Maps each URL to (status, body). Unlisted URLs return an empty 200 sitemap."""

    def __init__(self, pages):
        self.pages = pages
        self.seen = []

    def get(self, url):
        self.seen.append(url)
        r = requests.Response()
        r.status_code, body = self.pages.get(url, (200, ""))
        r._content = body.encode()
        return r


def _con(tmp_path, name="h.sqlite"):
    return db.connect(str(tmp_path / name))


def _hints(con):
    return {
        r[0].rstrip("/").rsplit("/", 1)[-1]: r[1]
        for r in con.execute("SELECT url, topic_hint FROM discovered_urls")
    }


@pytest.fixture
def band(monkeypatch):
    monkeypatch.setattr(history, "GLOBAL_PAGES", (10, 12))
    return {
        G.format(10): (200, _url("https://globalnews.ca/news/1/old-story/", "2018-10-01")),
        G.format(12): (200, _url("https://globalnews.ca/news/9/new-story/", "2023-04-01")),
    }


def test_accident_only_slug_positive_and_negative():
    assert history.accident_only("https://x.ca/news/1/man-dies-in-highway-accident/")
    assert not history.accident_only("https://x.ca/news/1/pedestrian-killed-in-accident/")
    assert not history.accident_only("https://x.ca/news/1/raptors-win/")


def test_citynews_keeps_urls_dated_in_the_window(tmp_path):
    index = _url(C.format(1)) + _url("https://toronto.citynews.ca/sitemap-pt-page-p1.xml")
    page = (
        _url("https://toronto.citynews.ca/2020/05/01/cyclist-struck-on-bloor/")
        + _url("https://toronto.citynews.ca/2018/05/01/cyclist-struck-on-king/")
        + _url("https://toronto.citynews.ca/2023/05/01/cyclist-struck-on-queen/")
        + _url("https://toronto.citynews.ca/2020/05/02/driver-charged-after-accident/")
        + _url("https://toronto.citynews.ca/2020/05/03/raptors-win/")
    )
    f = FakeFetcher(
        {"https://toronto.citynews.ca/sitemap.xml": (200, index), C.format(1): (200, page)}
    )
    con = _con(tmp_path)
    history.discover_outlet(f, con, "citynews")
    assert _hints(con) == {
        "cyclist-struck-on-bloor": "crash",
        "driver-charged-after-accident": "accident_slug",
    }
    assert f.seen[1:] == [C.format(1)]  # only the post sitemap is walked


def test_global_keeps_news_urls_modified_since_the_start(tmp_path, band):
    band[G.format(11)] = (
        200,
        _url("https://globalnews.ca/news/2/pedestrian-struck/", "2019-03-01T10:00:00Z")
        + _url("https://globalnews.ca/news/3/cyclist-hit-by-car/", "2018-06-01T10:00:00Z")
        + _url("https://globalnews.ca/video/4/pedestrian-struck-video/", "2019-03-01")
        + _url("https://globalnews.ca/news/5/fatal-accident-on-401/", "2020-03-01")
        + _url("https://globalnews.ca/news/6/bike-lane-crash-debate/", "2020-03-01"),
    )
    con = _con(tmp_path)
    history.discover_outlet(FakeFetcher(band), con, "global")
    assert _hints(con) == {"pedestrian-struck": "crash", "fatal-accident-on-401": "accident_slug"}
    assert "global: 1 crash URLs not fetched yet" in history.problems(con, "none.sqlite")


def test_first_band_page_must_reach_before_the_window(tmp_path, band):
    band[G.format(10)] = (200, _url("https://globalnews.ca/news/1/story/", "2019-02-01"))
    con = _con(tmp_path)
    with pytest.raises(history.BandEdge):
        history.discover_outlet(FakeFetcher(band), con, "global")
    done = [r[0] for r in con.execute("SELECT url FROM sitemaps_done")]
    assert G.format(10) not in done  # not recorded as read, so the check stays failed


def test_last_band_page_must_lie_after_the_window(tmp_path, band):
    band[G.format(12)] = (200, _url("https://globalnews.ca/news/9/story/", "2022-12-30"))
    with pytest.raises(history.BandEdge):
        history.discover_outlet(FakeFetcher(band), _con(tmp_path), "global")


def test_a_504_page_is_not_recorded_and_the_rerun_reads_it(tmp_path, band):
    con = _con(tmp_path)
    history.discover_outlet(FakeFetcher(band | {G.format(11): (504, "")}), con, "global")
    assert "global: 1 of 3 sitemap pages not read" in history.problems(con, "none.sqlite")
    f2 = FakeFetcher(band)
    history.discover_outlet(f2, con, "global")
    assert f2.seen == [G.format(11)]
    assert not [p for p in history.problems(con, "none.sqlite") if "sitemap" in p]


def _add_url(con, url, status="new", outlet="global", hint="crash"):
    con.execute(
        "INSERT INTO discovered_urls (url, outlet, topic_hint, status) VALUES (?,?,?,?)",
        (url, outlet, hint, status),
    )
    con.commit()


def test_skip_known_marks_only_urls_the_main_corpus_fetched(tmp_path):
    main, con = _con(tmp_path, "main.sqlite"), _con(tmp_path)
    for name, status in (("a-crash", "fetched"), ("b-crash", "skipped:out_of_window")):
        _add_url(main, f"https://globalnews.ca/news/1/{name}/", status)
        _add_url(con, f"https://globalnews.ca/news/1/{name}/")
    _add_url(con, "https://globalnews.ca/news/1/c-crash/")
    main.close()
    assert history.skip_known(con, str(tmp_path / "main.sqlite")) == 1
    got = dict(con.execute("SELECT url, status FROM discovered_urls"))
    assert got["https://globalnews.ca/news/1/a-crash/"] == "skipped:in_main_corpus"
    # the main database skipped b-crash as outside its window: it may date from 2019 to 2022
    assert got["https://globalnews.ca/news/1/b-crash/"] == "new"
    assert got["https://globalnews.ca/news/1/c-crash/"] == "new"


def test_status_counts_by_kind_and_hours_left(tmp_path):
    con = _con(tmp_path)
    _add_url(con, "https://globalnews.ca/news/1/pedestrian-struck/")
    _add_url(con, "https://globalnews.ca/news/2/prices-hit-record/")  # slug noise: not fetched
    _add_url(con, "https://globalnews.ca/news/3/cyclist-struck/", "failed:blocked:403 at x")
    _add_url(con, "https://globalnews.ca/news/4/fatal-accident/", hint="accident_slug")
    row = next(r for r in history.status(con) if r["outlet"] == "global")
    assert row["urls"] == {"failed:blocked": 1, "new": 2}
    assert row["to_fetch"] == 1
    assert row["hours_left"] == round(2.0 / 3600, 1)
    assert row["accident_only_slugs"] == 1


def _complete(tmp_path):
    """A history database and a main database on which the check passes."""
    main, con = _con(tmp_path, "main.sqlite"), _con(tmp_path)
    history._expected(con)
    for i, outlet in enumerate(history.OUTLETS):
        con.execute("INSERT INTO sitemaps_expected VALUES (?,?)", (f"s{i}", outlet))
        con.execute("INSERT INTO sitemaps_done VALUES (?,?)", (f"s{i}", outlet))
        _add_url(con, f"https://x.ca/{outlet}/pedestrian-struck/", "fetched", outlet)
        for c in (con, main):
            c.execute(
                "INSERT INTO articles (id, outlet, url, published, is_crash, is_toronto)"
                " VALUES (?,?,?, '2020-01-01', 1, 1)",
                (f"a{i}", outlet, f"https://x.ca/{outlet}/pedestrian-struck/"),
            )
        con.execute(
            "INSERT INTO sentences (id, article_id, part, idx, text, is_crash, text_source)"
            " VALUES (?,?, 'body', 0, 'x', 1, 'newsroom')",
            (f"a{i}:b:0", f"a{i}"),
        )
    con.commit()
    main.commit()
    main.close()
    return con, str(tmp_path / "main.sqlite")


def test_problems_is_empty_on_a_complete_corpus(tmp_path):
    con, main = _complete(tmp_path)
    assert history.problems(con, main) == []


@pytest.mark.parametrize(
    ("sql", "want"),
    [
        (
            "DELETE FROM sitemaps_done WHERE outlet='global'",
            "global: 1 of 1 sitemap pages not read",
        ),
        ("DELETE FROM sitemaps_expected WHERE outlet='global'", "global: discovery has not run"),
        ("UPDATE discovered_urls SET status='new' WHERE outlet='global'", "not fetched yet"),
        (
            "UPDATE discovered_urls SET status='failed:blocked:403' WHERE outlet='global'",
            "refused (failed:blocked)",
        ),
        ("UPDATE discovered_urls SET status='failed:http_404' WHERE outlet='global'", "over 5%"),
        ("UPDATE articles SET is_crash=NULL WHERE outlet='global'", "without the crash filter"),
        ("DELETE FROM sentences WHERE article_id='a1'", "without sentences"),
        ("UPDATE sentences SET text_source=NULL WHERE article_id='a1'", "without text_source"),
    ],
)
def test_problems_names_each_failed_condition(tmp_path, sql, want):
    con, main = _complete(tmp_path)
    con.execute(sql)
    con.commit()
    assert any(want in p for p in history.problems(con, main))


def test_problems_reports_a_missing_or_empty_main_corpus(tmp_path):
    con, main = _complete(tmp_path)
    assert any("main corpus" in p for p in history.problems(con, str(tmp_path / "absent.sqlite")))
    assert not (tmp_path / "absent.sqlite").exists()  # opened read-only, so not created
    _con(tmp_path, "empty.sqlite").close()
    got = history.problems(con, str(tmp_path / "empty.sqlite"))
    assert "main corpus has no in-scope citynews article" in got

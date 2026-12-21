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


def test_problems_output_is_pinned_on_a_fixture(tmp_path):
    con, main = _complete(tmp_path)  # a1 is Global's article
    con.execute("DELETE FROM sitemaps_done WHERE outlet='global'")
    con.execute("UPDATE discovered_urls SET status='new' WHERE outlet='global'")
    con.execute("UPDATE sentences SET text_source=NULL WHERE article_id='a1'")
    con.commit()
    assert history.problems(con, main) == [
        "global: 1 of 1 sitemap pages not read",
        "global: 1 crash URLs not fetched yet",
        "global: 1 in-scope articles without text_source (run label)",
    ]


def _history_with_slugs(tmp_path):
    con = _con(tmp_path, "history.sqlite")
    _add_url(con, "https://globalnews.ca/news/1/pedestrian-struck/", "fetched")
    _add_url(con, "https://globalnews.ca/news/2/highway-accident/", hint="accident_slug")
    _add_url(con, "https://x.ca/2020/05/02/accident-on-401/", "new", "citynews", "accident_slug")
    con.close()
    return str(tmp_path / "history.sqlite")


def test_slugs_init_copies_only_accident_slugs_and_leaves_the_history_corpus_alone(tmp_path):
    hist = _history_with_slugs(tmp_path)
    before = (tmp_path / "history.sqlite").read_bytes()
    slugs = _con(tmp_path, "slugs.sqlite")
    assert history.slugs_init(slugs, hist) == 2
    assert history.slugs_init(slugs, hist) == 0  # a second call adds nothing
    rows = slugs.execute("SELECT url, topic_hint, status FROM discovered_urls").fetchall()
    assert sorted(tuple(r) for r in rows) == [
        ("https://globalnews.ca/news/2/highway-accident/", "accident_slug", "new"),
        ("https://x.ca/2020/05/02/accident-on-401/", "accident_slug", "new"),
    ]
    assert (tmp_path / "history.sqlite").read_bytes() == before


def _slug_db(tmp_path):
    """A slug database on which the check passes: one fetched, labelled article per outlet."""
    con = _con(tmp_path, "slugs.sqlite")
    for i, outlet in enumerate(history.OUTLETS):
        url = f"https://x.ca/{outlet}/highway-accident/"
        _add_url(con, url, "fetched", outlet, "accident_slug")
        con.execute(
            "INSERT INTO articles (id, outlet, url, published, is_crash, is_toronto)"
            " VALUES (?,?,?, '2020-01-01', 1, 1)",
            (f"a{i}", outlet, url),
        )
        con.execute(
            "INSERT INTO sentences (id, article_id, part, idx, text, is_crash, text_source)"
            " VALUES (?,?, 'body', 0, 'x', 1, 'newsroom')",
            (f"a{i}:b:0", f"a{i}"),
        )
    con.commit()
    return con


def test_slug_problems_is_empty_on_a_complete_slug_database(tmp_path):
    con = _slug_db(tmp_path)
    _add_url(con, "https://x.ca/later/", "new", "global", "accident_slug_later")  # never fetched
    assert history.slug_problems(con) == []


@pytest.mark.parametrize(
    ("sql", "want"),
    [
        ("UPDATE discovered_urls SET status='new' WHERE outlet='global'", "not fetched yet"),
        ("UPDATE discovered_urls SET status='failed:blocked:403' WHERE outlet='global'", "refused"),
        ("UPDATE discovered_urls SET status='failed:http_404' WHERE outlet='global'", "over 5%"),
        ("DELETE FROM discovered_urls WHERE outlet='global'", "run slugs-init"),
        ("UPDATE articles SET is_crash=NULL WHERE outlet='global'", "without the crash filter"),
        ("UPDATE sentences SET text_source=NULL WHERE article_id='a1'", "without text_source"),
    ],
)
def test_slug_problems_names_each_failed_condition(tmp_path, sql, want):
    con = _slug_db(tmp_path)
    con.execute(sql)
    con.commit()
    left = history.slug_problems(con)
    assert any(want in p for p in left) and all(p.startswith("global") for p in left)


def test_slugs_later_citynews_keeps_accident_only_slugs_dated_in_the_later_window(tmp_path):
    index = _url(C.format(1))
    page = (
        _url("https://toronto.citynews.ca/2024/05/01/driver-charged-after-accident/")
        + _url("https://toronto.citynews.ca/2020/05/01/highway-accident/")  # before the window
        + _url("https://toronto.citynews.ca/2026/11/01/highway-accident/")  # after it
        + _url("https://toronto.citynews.ca/2024/05/02/pedestrian-hurt-in-accident/")  # crash
        + _url("https://toronto.citynews.ca/2024/05/03/raptors-win/")
    )
    f = FakeFetcher(
        {"https://toronto.citynews.ca/sitemap.xml": (200, index), C.format(1): (200, page)}
    )
    con = _con(tmp_path)
    assert history.slugs_later(f, con, "citynews") == (1, "ok")
    rows = con.execute("SELECT topic_hint, status, url_date FROM discovered_urls").fetchall()
    assert [tuple(r) for r in rows] == [("accident_slug_later", "new", "2024-05-01")]
    assert tuple(con.execute("SELECT * FROM later_walk").fetchone()) == ("citynews", 1, "ok")


def test_slugs_later_global_reads_pages_after_the_band_until_the_first_404(tmp_path, band):
    news = "https://globalnews.ca/news/{}/"
    page = (
        _url(news.format("5/highway-accident"), "2024-03-01")
        + _url(news.format("6/another-accident"), "2026-12-01")  # modified after the window
        + _url("https://globalnews.ca/video/7/accident-video/", "2024-03-01")  # not /news/
        + _url(news.format("8/cyclist-hurt-in-accident"), "2024-03-01")  # a crash slug
    )
    f = FakeFetcher({G.format(13): (200, page), G.format(14): (404, ""), G.format(15): (200, page)})
    con = _con(tmp_path)
    assert history.slugs_later(f, con, "global") == (1, "http_404")
    assert f.seen == [G.format(13), G.format(14)]  # nothing in the band, nothing past the end
    assert _hints(con) == {"highway-accident": "accident_slug_later"}
    f2 = FakeFetcher({G.format(14): (404, "")})
    assert history.slugs_later(f2, con, "global") == (1, "http_404")
    assert f2.seen == [G.format(14)]  # a rerun does not read a finished page again


def test_slugs_later_stops_at_the_page_cap_and_on_a_refusal(tmp_path, band, monkeypatch):
    monkeypatch.setattr(history, "LAST_PAGE", 13)
    f = FakeFetcher({G.format(13): (200, _url("https://globalnews.ca/news/1/x/", "2024-01-01"))})
    assert history.slugs_later(f, _con(tmp_path), "global") == (1, "cap")
    assert f.seen == [G.format(13)]

    class Refusing:
        def get(self, url):
            raise history.Blocked("403")

    con = _con(tmp_path, "b.sqlite")
    assert history.slugs_later(Refusing(), con, "global") == (0, "blocked")
    assert history.slugs_later(Refusing(), con, "citynews") == (0, "blocked")
    assert con.execute("SELECT count(*) FROM discovered_urls").fetchone()[0] == 0


def _run_script(tmp_path, command, lock_pid=None):
    """Run run_history.sh with stub programs: no Python step and no network."""
    import os
    import subprocess
    from pathlib import Path

    bin_dir = tmp_path / "bin"
    bin_dir.mkdir(exist_ok=True)
    for name, body in (("caffeinate", 'shift\nexec "$@"\n'), ("py", "exit 0\n")):
        (bin_dir / name).write_text("#!/bin/sh\n" + body)
        (bin_dir / name).chmod(0o755)
    lock = tmp_path / "lock"
    if lock_pid:
        lock.mkdir()
        (lock / "pid").write_text(str(lock_pid))
    env = os.environ | {
        "PATH": f"{bin_dir}:{os.environ['PATH']}",
        "PY": str(bin_dir / "py"),
        "HISTORY_LOCK": str(lock),
    }
    script = Path(__file__).resolve().parent.parent / "run_history.sh"
    r = subprocess.run(["bash", str(script), command], env=env, capture_output=True, text=True)
    return r, lock


@pytest.mark.parametrize("command", ["collect", "slugs"])
def test_run_history_refuses_to_start_while_a_crawl_holds_the_lock(tmp_path, command):
    import os

    r, lock = _run_script(tmp_path, command, lock_pid=os.getpid())
    assert r.returncode == 1 and "already running" in r.stdout
    assert "==" not in r.stdout  # no step ran
    assert (lock / "pid").read_text() == str(os.getpid())  # the holder's lock is left alone


def test_run_history_slugs_runs_its_steps_in_order_on_the_slug_database(tmp_path):
    r, lock = _run_script(tmp_path, "slugs")
    steps = [line.split()[1:4] for line in r.stdout.splitlines() if line.startswith("== ")]
    assert r.returncode == 0 and not lock.exists()
    assert [" ".join(s[:2]) for s in steps] == [
        "collect.history slugs-init",
        "collect.fetch global",
        "collect.fetch citynews",
        "nlp.sentences --db",
        "collect.crash --db",
        "collect.dedupe --db",
        "nlp.overlap --db",
        "collect.history slugs-later",
        "collect.history slugs-later",
        "collect.history slugs-status",
    ]
    lines = [line for line in r.stdout.splitlines() if line.startswith("== ")]
    assert all("data/history_slugs.sqlite" in line for line in lines)
    assert all("--topic accident_slug" in x for x in lines if "collect.fetch" in x)


def test_slugs_later_global_date_edges_and_a_missing_date(tmp_path, band):
    news = "https://globalnews.ca/news/{}/an-accident/"
    days = ["2022-12-31", "2023-01-01", "2026-10-31", "2026-11-01", None]
    page = "".join(_url(news.format(i), d) for i, d in enumerate(days))
    f = FakeFetcher({G.format(13): (200, page), G.format(14): (404, "")})
    con = _con(tmp_path)
    history.slugs_later(f, con, "global")
    kept = {r[0] for r in con.execute("SELECT lastmod FROM discovered_urls")}
    assert kept == {"2023-01-01", "2026-10-31", None}


def test_slugs_later_global_stops_on_a_200_that_lists_nothing_and_leaves_it_unread(tmp_path, band):
    f = FakeFetcher({})  # every page answers 200 with no URL
    con = _con(tmp_path)
    assert history.slugs_later(f, con, "global") == (0, "empty")
    assert f.seen == [G.format(13)]
    assert con.execute("SELECT count(*) FROM sitemaps_done").fetchone()[0] == 0


def test_slugs_later_reports_unread_pages_and_errors(tmp_path, band):
    index = _url(C.format(1))
    f = FakeFetcher(
        {"https://toronto.citynews.ca/sitemap.xml": (200, index), C.format(1): (504, "")}
    )
    assert history.slugs_later(f, _con(tmp_path), "citynews") == (0, "unread:1")
    f = FakeFetcher({"https://toronto.citynews.ca/sitemap.xml": (500, "")})
    pages, ended = history.slugs_later(f, _con(tmp_path, "b.sqlite"), "citynews")
    assert pages == 0 and ended.startswith("error:RuntimeError")

    class Offline:
        def get(self, url):
            raise requests.ConnectionError("no network")

    con = _con(tmp_path, "c.sqlite")
    pages, ended = history.slugs_later(Offline(), con, "global")
    assert pages == 0 and ended.startswith("error:ConnectionError")
    assert con.execute("SELECT ended FROM later_walk").fetchone()[0] == ended


def test_slug_status_counts_urls_by_kind_and_the_later_slugs(tmp_path):
    con = _slug_db(tmp_path)
    _add_url(con, "https://x.ca/b-accident/", "failed:http_500 x", "global", "accident_slug")
    _add_url(con, "https://x.ca/later/", "new", "global", "accident_slug_later")
    rows = {r["outlet"]: r for r in history.slug_status(con)}
    assert rows["global"] == {
        "outlet": "global",
        "urls": {"failed:http_500 x": 1, "fetched": 1},
        "later_found": 1,
    }
    assert rows["citynews"]["urls"] == {"fetched": 1} and rows["citynews"]["later_found"] == 0


@pytest.mark.parametrize(
    ("argv", "want"),
    [
        (["status"], history.DB),
        (["slugs-status"], history.SLUG_DB),
        (["slugs-init"], history.SLUG_DB),
        (["slugs-later", "global"], history.SLUG_DB),
        (["slugs-status", "--db", "elsewhere.sqlite"], "elsewhere.sqlite"),
    ],
)
def test_main_opens_the_slug_database_for_slug_commands(tmp_path, monkeypatch, argv, want):
    opened = []

    class Refusing:
        def __init__(self, delays):
            pass

        def get(self, url):
            raise history.Blocked("403")

    real = _con(tmp_path, "opened.sqlite")

    def connect(path):
        opened.append(path)
        return real

    monkeypatch.setattr(history.db, "connect", connect)
    monkeypatch.setattr(history, "Fetcher", Refusing)
    monkeypatch.setattr(history, "slugs_init", lambda con, path: 0)
    monkeypatch.setattr("sys.argv", ["history", *argv])
    if argv[0] == "slugs-later":
        with pytest.raises(SystemExit) as stop:  # a refusal ends the command with status 3
            history.main()
        assert stop.value.code == 3
    else:
        history.main()
    assert opened == [want]

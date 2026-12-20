"""collect.fetch window flags and --stop-on-blocked (no network: the fetcher is faked)."""

import sys

import pytest
import requests

from collect import fetch
from collect.http import Blocked
from common import db

URLS = [f"https://a.ca/2020/01/0{i}/pedestrian-struck-{i}/" for i in range(1, 8)]


class FakeFetcher:
    blocked: set = set()

    def __init__(self, delays=None):
        pass

    def get(self, url):
        if url in self.blocked:
            raise Blocked(f"403 challenge/forbidden at {url}")
        r = requests.Response()
        r.status_code, r._content = 200, b"<html></html>"
        return r


def _run(monkeypatch, tmp_path, argv, published, blocked=()):
    path = str(tmp_path / "h.sqlite")
    con = db.connect(path)
    con.executemany(
        "INSERT OR IGNORE INTO discovered_urls (url, outlet, url_date, topic_hint)"
        " VALUES (?, 'citynews', ?, 'crash')",
        [(u, u[13:23].replace("/", "-")) for u in URLS],
    )
    con.commit()
    FakeFetcher.blocked = set(blocked)
    monkeypatch.setattr(fetch, "Fetcher", FakeFetcher)
    monkeypatch.setattr(
        fetch, "extract", lambda html, url: {"title": "t", "published": published, "text": "x"}
    )
    monkeypatch.setattr(fetch, "save_raw", lambda url, html: "raw")
    monkeypatch.setattr(sys, "argv", ["fetch", "citynews", "--db", path, *argv])
    fetch.main()
    return con


def _statuses(con):
    return [r[0] for r in con.execute("SELECT status FROM discovered_urls ORDER BY url")]


def test_start_and_end_replace_the_config_window(monkeypatch, tmp_path):
    argv = ["--start", "2019-01-01", "--end", "2022-12-31"]
    con = _run(monkeypatch, tmp_path, argv, published="2020-01-05")
    assert set(_statuses(con)) == {"fetched"}
    assert con.execute("SELECT count(*) FROM articles").fetchone()[0] == len(URLS)


def test_without_the_flags_the_config_window_applies(monkeypatch, tmp_path):
    con = _run(monkeypatch, tmp_path, [], published="2020-01-05")
    assert set(_statuses(con)) == {"skipped:out_of_window"}


def test_article_outside_the_given_window_is_skipped(monkeypatch, tmp_path):
    argv = ["--start", "2019-01-01", "--end", "2022-12-31"]
    con = _run(monkeypatch, tmp_path, argv, published="2018-12-31")
    assert set(_statuses(con)) == {"skipped:out_of_window"}


def test_refusals_in_a_row_stop_the_run_and_stay_new(monkeypatch, tmp_path):
    argv = ["--start", "2019-01-01", "--end", "2022-12-31", "--stop-on-blocked", "3"]
    with pytest.raises(SystemExit) as stop:
        _run(monkeypatch, tmp_path, argv, published="2020-01-05", blocked=URLS[1:])
    assert stop.value.code == 3
    con = db.connect(str(tmp_path / "h.sqlite"))
    # the first URL was fetched; the three refused ones and the rest wait for the next run
    assert _statuses(con) == ["fetched"] + ["new"] * 6


def test_a_fetched_url_between_refusals_resets_the_count(monkeypatch, tmp_path):
    argv = ["--start", "2019-01-01", "--end", "2022-12-31", "--stop-on-blocked", "3"]
    blocked = [URLS[0], URLS[1], URLS[3], URLS[4]]
    con = _run(monkeypatch, tmp_path, argv, published="2020-01-05", blocked=blocked)
    assert sum(s.startswith("failed:blocked") for s in _statuses(con)) == 4


def test_without_the_flag_a_refusal_is_recorded_and_the_run_goes_on(monkeypatch, tmp_path):
    con = _run(monkeypatch, tmp_path, [], published="2024-01-05", blocked=URLS[:5])
    st = _statuses(con)
    assert sum(s.startswith("failed:blocked") for s in st) == 5
    assert st.count("fetched") == 2

"""History corpus, 2019 to 2022, for the "accident" trend (docs/designs/accident-decline.md).

It lives in its own database, data/history.sqlite, so the main corpus and its tables do not
change. Discovery reuses collect.discover._walk. Fetching is collect.fetch with --start/--end.
The slugs-* commands work on a third database, data/history_slugs.sqlite (D-156).
"""

import argparse
import re
import sqlite3
import sys

import requests

from collect import discover
from collect.http import Blocked, Fetcher
from common import config, db

DB = "data/history.sqlite"
# Accident-only slugs (D-142) are fetched into their own database for a sensitivity table, so
# the main series cannot change (D-156).
SLUG_DB = "data/history_slugs.sqlite"
LATER = (config.load()["corpus"]["start"], config.load()["corpus"]["end"])  # the main corpus
LAST_PAGE = 1500  # slugs-later never reads a Global page numbered past this
WINDOW = ("2019-01-01", "2022-12-31")
OUTLETS = ("citynews", "global")
# Global's sitemap index is gone and its numbered pages are in article-ID order. On 2026-12-20
# page 660 held late December 2018 and page 900 began in January 2023. keep() checks both edges.
GLOBAL_PAGES = (645, 915)
ACCIDENT_SLUG = re.compile(r"accident")
MAX_FAILED_SHARE = 0.05
PAGE_RE = re.compile(r"/sitemap-(\d+)\.xml$")


class BandEdge(Exception):
    """Global's page band no longer brackets the window."""


def accident_only(url: str) -> bool:
    """The slug says "accident" and has no word of CRASH_SLUG, so the main filter drops it."""
    slug = url.lower().rstrip("/").rsplit("/", 1)[-1]
    return bool(ACCIDENT_SLUG.search(slug)) and not discover.CRASH_SLUG.search(slug)


def expected_maps(f, outlet: str) -> list[str]:
    if outlet == "global":
        first, last = GLOBAL_PAGES
        return [f"https://globalnews.ca/sitemap-{n}.xml" for n in range(first, last + 1)]
    r = f.get("https://toronto.citynews.ca/sitemap.xml")
    if r.status_code != 200:
        raise RuntimeError(f"citynews sitemap index: http_{r.status_code}")
    maps = [u for u, _ in discover.parse_sitemap(r.text) if "sitemap-pt-post-p" in u]
    if not maps:
        raise RuntimeError("citynews sitemap index lists no post sitemap")
    return maps


def _in_window(url: str, lastmod: str | None) -> bool:
    """The date test of discover._store: URL date inside the window, else lastmod not before."""
    ud = discover.url_date(url)
    if ud:
        return WINDOW[0] <= ud <= WINDOW[1]
    return not (lastmod and lastmod[:10] < WINDOW[0])


def keep(con, outlet: str):
    """Per-page filter for _walk: crash candidates go on to _store; accident-only slugs are
    stored here with their own hint, counted and never fetched."""

    def _keep(sm: str, entries):
        m = PAGE_RE.search(sm)
        if outlet == "global" and m:
            page, mods = int(m.group(1)), [lm[:10] for _, lm in entries if lm]
            if page == GLOBAL_PAGES[0] and not any(d < WINDOW[0] for d in mods):
                raise BandEdge(f"page {page} holds nothing last modified before {WINDOW[0]}")
            if page == GLOBAL_PAGES[1] and any(d <= WINDOW[1] for d in mods):
                raise BandEdge(f"page {page} holds a URL last modified before 2023")
            entries = [(u, lm) for u, lm in entries if "/news/" in u]
        con.executemany(
            "INSERT OR IGNORE INTO discovered_urls (url, outlet, lastmod, url_date, source,"
            " topic_hint) VALUES (?,?,?,?,?,'accident_slug')",
            [
                (u, outlet, lm, discover.url_date(u), sm)
                for u, lm in entries
                if accident_only(u) and _in_window(u, lm)
            ],
        )
        return [(u, lm) for u, lm in entries if discover.topic_hint(u) == "crash"]

    return _keep


def _expected(con) -> None:
    con.execute("CREATE TABLE IF NOT EXISTS sitemaps_expected (url TEXT PRIMARY KEY, outlet TEXT)")
    con.execute("CREATE TABLE IF NOT EXISTS sitemaps_done (url TEXT PRIMARY KEY, outlet TEXT)")


def discover_outlet(f, con, outlet: str) -> None:
    _expected(con)
    maps = expected_maps(f, outlet)
    con.executemany(
        "INSERT OR IGNORE INTO sitemaps_expected VALUES (?,?)", [(m, outlet) for m in maps]
    )
    con.commit()
    discover._walk(f, con, outlet, maps, *WINDOW, keep(con, outlet))


def read_only(path: str) -> sqlite3.Connection:
    """Open a database without writing to it. A missing file is an error."""
    con = sqlite3.connect(f"file:{config.ROOT / path}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    return con


def skip_known(con, main_path: str) -> int:
    """Mark history URLs the main corpus already fetched, so they are not requested again."""
    main = read_only(main_path)
    q = "SELECT url FROM discovered_urls WHERE status='fetched'"
    known = [(r[0],) for r in main.execute(q)]
    main.close()
    n = con.executemany(
        "UPDATE discovered_urls SET status='skipped:in_main_corpus' WHERE url=? AND status='new'",
        known,
    ).rowcount
    con.commit()
    return n


def _kind(status: str) -> str:
    """ "failed:blocked:403 ..." -> "failed:blocked"; "fetched" -> "fetched"."""
    return ":".join(status.split(":")[:2])


def status(con) -> list[dict]:
    _expected(con)
    delays = {o: config.load()["outlets"][o]["crawl_delay_s"] for o in OUTLETS}
    rows = []
    for outlet in OUTLETS:
        row = {"outlet": outlet}
        for table in ("sitemaps_expected", "sitemaps_done"):
            q = f"SELECT count(*) FROM {table} WHERE outlet=?"
            row[table.replace("sitemaps_", "pages_")] = con.execute(q, (outlet,)).fetchone()[0]
        urls = con.execute(
            "SELECT url, status FROM discovered_urls WHERE outlet=? AND topic_hint='crash'",
            (outlet,),
        ).fetchall()
        kinds: dict[str, int] = {}
        for _, st in urls:
            kinds[_kind(st)] = kinds.get(_kind(st), 0) + 1
        to_fetch = sum(1 for u, st in urls if st == "new" and discover.fetch_tier(u))
        row |= {"urls": dict(sorted(kinds.items())), "to_fetch": to_fetch}
        row["hours_left"] = round(to_fetch * delays[outlet] / 3600, 1)
        row["accident_only_slugs"] = con.execute(
            "SELECT count(*) FROM discovered_urls WHERE outlet=? AND topic_hint='accident_slug'",
            (outlet,),
        ).fetchone()[0]
        rows.append(row)
    return rows


def _one(con, q: str, *a) -> int:
    return con.execute(q, a).fetchone()[0]


def _url_problems(con, outlet: str, hint: str, noun: str) -> list[str]:
    """The fetch part of a completeness check, for the URLs of one topic hint."""
    out = []
    urls = f"FROM discovered_urls WHERE outlet=? AND topic_hint='{hint}'"
    if n := _one(con, f"SELECT count(*) {urls} AND status='new'", outlet):
        out.append(f"{outlet}: {n} {noun} URLs not fetched yet")
    if n := _one(con, f"SELECT count(*) {urls} AND status LIKE 'failed:blocked%'", outlet):
        out.append(f"{outlet}: {n} {noun} URLs refused (failed:blocked)")
    failed = _one(con, f"SELECT count(*) {urls} AND status LIKE 'failed:%'", outlet)
    fetched = _one(con, f"SELECT count(*) {urls} AND status='fetched'", outlet)
    if failed > MAX_FAILED_SHARE * (fetched + failed):
        out.append(f"{outlet}: {failed} failed against {fetched} fetched, over 5%")
    return out


def _label_problems(con, outlet: str) -> list[str]:
    """The label part of a completeness check, for the stored articles of one outlet."""
    out = []
    art = "FROM articles a WHERE a.outlet=?"
    if n := _one(
        con,
        f"SELECT count(*) {art} AND coalesce(a.published, '') != '' AND a.is_crash IS NULL",
        outlet,
    ):
        out.append(f"{outlet}: {n} articles without the crash filter (run label)")
    scope = f"{art} AND a.is_crash=1 AND a.is_toronto=1"
    if n := _one(
        con,
        f"SELECT count(*) {scope} AND NOT EXISTS"
        " (SELECT 1 FROM sentences s WHERE s.article_id=a.id)",
        outlet,
    ):
        out.append(f"{outlet}: {n} in-scope articles without sentences (run label)")
    if n := _one(
        con,
        f"SELECT count(*) {scope} AND EXISTS (SELECT 1 FROM sentences s WHERE"
        " s.article_id=a.id AND s.is_crash=1 AND s.text_source IS NULL)",
        outlet,
    ):
        out.append(f"{outlet}: {n} in-scope articles without text_source (run label)")
    return out


def problems(con, main_path: str) -> list[str]:
    """The completeness check. Tables are written only when this list is empty."""
    _expected(con)
    out = []
    for outlet in OUTLETS:
        expected = _one(con, "SELECT count(*) FROM sitemaps_expected WHERE outlet=?", outlet)
        unread = _one(
            con,
            "SELECT count(*) FROM sitemaps_expected WHERE outlet=? AND url NOT IN"
            " (SELECT url FROM sitemaps_done)",
            outlet,
        )
        if not expected:
            out.append(f"{outlet}: discovery has not run")
        elif unread:
            out.append(f"{outlet}: {unread} of {expected} sitemap pages not read")
        out += _url_problems(con, outlet, "crash", "crash")
        out += _label_problems(con, outlet)
    try:
        main = read_only(main_path)
        q = "SELECT count(*) FROM articles WHERE outlet=? AND is_crash=1 AND is_toronto=1"
        out += [
            f"main corpus has no in-scope {o} article"
            for o in OUTLETS
            if not main.execute(q, (o,)).fetchone()[0]
        ]
        main.close()
    except sqlite3.OperationalError as e:
        out.append(f"main corpus {main_path}: {e}")
    return out


def slugs_init(con, history_path: str) -> int:
    """Copy the accident-only slug URLs of the history corpus into the slug database. The
    history corpus is opened read-only, and a second call adds nothing."""
    src = read_only(history_path)
    rows = src.execute(
        "SELECT url, outlet, lastmod, url_date, source FROM discovered_urls"
        " WHERE topic_hint='accident_slug'"
    ).fetchall()
    src.close()
    n = con.executemany(
        "INSERT OR IGNORE INTO discovered_urls (url, outlet, lastmod, url_date, source,"
        " topic_hint) VALUES (?,?,?,?,?,'accident_slug')",
        [tuple(r) for r in rows],
    ).rowcount
    con.commit()
    return n


def _later(con, outlet: str, sm: str, entries) -> None:
    """Store the accident-only slugs of one sitemap page that fall in the main corpus window:
    CityNews by the date in the URL, Global by last-modified date. They are never fetched."""
    rows = []
    for u, lm in entries:
        if not accident_only(u):
            continue
        ud = discover.url_date(u)
        if outlet == "global":
            if "/news/" not in u or (lm and not LATER[0] <= lm[:10] <= LATER[1]):
                continue
        elif not (ud and LATER[0] <= ud <= LATER[1]):
            continue
        rows.append((u, outlet, lm, ud, sm))
    con.executemany(
        "INSERT OR IGNORE INTO discovered_urls (url, outlet, lastmod, url_date, source,"
        " topic_hint) VALUES (?,?,?,?,?,'accident_slug_later')",
        rows,
    )


def slugs_later(f, con, outlet: str) -> tuple[int, str]:
    """Count accident-only slugs of 2023 to 2026 from the sitemaps. Returns the pages read and
    how the walk ended: "ok" (every CityNews post sitemap read), "http_404" (Global's pages
    ran out), or a reason the count is not complete."""
    _expected(con)
    con.execute(
        "CREATE TABLE IF NOT EXISTS later_walk (outlet TEXT PRIMARY KEY, pages_read INTEGER,"
        " ended TEXT)"
    )
    pages, ended = 0, "cap"
    try:
        if outlet == "citynews":
            maps = expected_maps(f, outlet)

            def keep(sm, entries):
                _later(con, outlet, sm, entries)
                return []

            discover._walk(f, con, outlet, maps, *LATER, keep)
            pages = len(discover._sitemaps_done(con) & set(maps))
            ended = "ok" if pages == len(maps) else f"unread:{len(maps) - pages}"
        else:
            done = discover._sitemaps_done(con)
            for n in range(GLOBAL_PAGES[1] + 1, LAST_PAGE + 1):
                sm = f"https://globalnews.ca/sitemap-{n}.xml"
                if sm not in done:
                    r = f.get(sm)
                    if r.status_code != 200:
                        ended = f"http_{r.status_code}"
                        break
                    entries = discover.parse_sitemap(r.text)
                    if not entries:  # a 200 that is no sitemap page: stop, leave it unread
                        ended = "empty"
                        break
                    _later(con, outlet, sm, entries)
                    con.execute("INSERT OR IGNORE INTO sitemaps_done VALUES (?,?)", (sm, outlet))
                    con.commit()
                pages += 1
    except Blocked:
        ended = "blocked"
    except (RuntimeError, requests.RequestException) as e:  # index unread, or the network
        ended = f"error:{type(e).__name__}: {e}"[:80]
    con.execute("INSERT OR REPLACE INTO later_walk VALUES (?,?,?)", (outlet, pages, ended))
    con.commit()
    return pages, ended


def slug_problems(con) -> list[str]:
    """The completeness check of the slug database: the fetch and label parts of `problems`,
    on the accident-only slug URLs."""
    out = []
    for outlet in OUTLETS:
        q = "SELECT count(*) FROM discovered_urls WHERE outlet=? AND topic_hint='accident_slug'"
        if not _one(con, q, outlet):
            out.append(f"{outlet}: no accident-only slug stored (run slugs-init)")
        out += _url_problems(con, outlet, "accident_slug", "accident-only slug")
        out += _label_problems(con, outlet)
    return out


def slug_status(con) -> list[dict]:
    rows = []
    for outlet in OUTLETS:
        kinds: dict[str, int] = {}
        q = "SELECT status FROM discovered_urls WHERE outlet=? AND topic_hint='accident_slug'"
        for (st,) in con.execute(q, (outlet,)):
            kinds[_kind(st)] = kinds.get(_kind(st), 0) + 1
        later = _one(
            con,
            "SELECT count(*) FROM discovered_urls WHERE outlet=? AND"
            " topic_hint='accident_slug_later'",
            outlet,
        )
        rows.append({"outlet": outlet, "urls": dict(sorted(kinds.items())), "later_found": later})
    return rows


def main() -> None:
    ap = argparse.ArgumentParser()
    commands = ["discover", "skip-known", "status", "slugs-init", "slugs-later", "slugs-status"]
    ap.add_argument("command", choices=commands)
    ap.add_argument("outlet", nargs="?", choices=OUTLETS)
    ap.add_argument("--db", default=None, help=f"default {DB}; {SLUG_DB} for slug commands")
    ap.add_argument("--main", default=config.load()["corpus"]["db"])
    ap.add_argument("--history", default=DB, help="slugs-init: the history corpus to copy from")
    args = ap.parse_args()
    slug_command = args.command.startswith("slugs-")
    con = db.connect(args.db or (SLUG_DB if slug_command else DB))
    if args.command in ("discover", "slugs-later") and not args.outlet:
        ap.error(f"{args.command} needs an outlet")
    if args.outlet:
        o = config.load()["outlets"][args.outlet]
        fetcher = Fetcher(delays={o["domain"]: o["crawl_delay_s"]})
    if args.command == "discover":
        try:
            discover_outlet(fetcher, con, args.outlet)
        except (Blocked, BandEdge, RuntimeError) as e:
            print(f"STOPPED {args.outlet}: {type(e).__name__}: {e}", flush=True)
            sys.exit(3)
        unread = con.execute(
            "SELECT count(*) FROM sitemaps_expected WHERE outlet=? AND url NOT IN"
            " (SELECT url FROM sitemaps_done)",
            (args.outlet,),
        ).fetchone()[0]
        if unread:  # failed pages are read on the next run; the completeness check waits
            print(f"{args.outlet}: {unread} sitemap pages not read yet", flush=True)
    elif args.command == "skip-known":
        print(f"skipped as already in the main corpus: {skip_known(con, args.main)}", flush=True)
    elif args.command == "slugs-init":
        print(f"accident-only slug URLs copied: {slugs_init(con, args.history)}", flush=True)
    elif args.command == "slugs-later":
        pages, ended = slugs_later(fetcher, con, args.outlet)
        print(f"{args.outlet}: {pages} pages read, walk ended: {ended}", flush=True)
        if ended == "blocked":  # not retried; the count is reported as incomplete
            sys.exit(3)
    elif args.command == "slugs-status":
        for row in slug_status(con):
            print(row, flush=True)
        left = slug_problems(con)
        print("complete" if not left else "not complete:\n  " + "\n  ".join(left), flush=True)
    else:
        for row in status(con):
            print(row, flush=True)
        left = problems(con, args.main)
        print("complete" if not left else "not complete:\n  " + "\n  ".join(left), flush=True)


if __name__ == "__main__":
    main()

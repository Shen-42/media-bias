"""Write the labels and rates that may leave the workbench. No article text.

    python -m tdm.export --work <work.sqlite> --out <export.sqlite>

Every value is checked against its column's allowed set before it is written, and a value
outside it stops the export (docs/designs/tdm-studio-bundle.md, "Allowed values"). The
output is a plain SQLite file with none of the main schema's text columns.
"""

import argparse
import json
import platform
import re
import sqlite3
import sys
from importlib import metadata
from pathlib import Path

import pandas as pd

from analysis import aggregate, compare, hitter_measures
from common import config, db
from nlp.score import patterns

SCHEMA = """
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
"""
TABLES = ("meta", "counts", "articles", "sentences", "labels", "rates")
MAX_MB = 15.0  # the lower of the two export limits found (15 and 30 MB a week)

TRUE_FALSE = {"true", "false"}
LABEL_VALUES = {
    "voice": {"active", "passive_with_agent", "agentless_passive", "intransitive", "nominal"},
    "driver_reference": {"person", "vehicle", "absent"},
    "focus": {"driver", "vehicle", "vru", "other"},
    "hitter": {"driver", "vehicle", "person", "vru", "other", "none", "unclear"},
    "hitter_other": {"it", "make", "other"},
    "vru_as_actor": TRUE_FALSE,
    "accident_term": TRUE_FALSE,
    "driver_mention": TRUE_FALSE,
    "occupant_cue": TRUE_FALSE,
}
HITTER = ["vehicle_word", "vehicle_broad", "driver"]
MEASURES = [*aggregate.SENT_MEASURES, "driver_not_agent", *HITTER]
ROAD_USERS = {"pedestrian", "cyclist", "driver", "transit_vehicle"}


def _count(v) -> bool:
    return type(v) is int and v >= 0


def _flag(v) -> bool:
    return type(v) is int and v in (0, 1)


def _share(v) -> bool:
    return v is None or (isinstance(v, float) and 0.0 <= v <= 1.0)


def _road_users(v) -> bool:
    try:
        users = json.loads(v)
    except (TypeError, ValueError):
        return False
    return isinstance(users, list) and all(isinstance(u, str) and u in ROAD_USERS for u in users)


def _pattern(regex: str, null: bool = False):
    def ok(v) -> bool:
        return (null and v is None) or (isinstance(v, str) and re.fullmatch(regex, v) is not None)

    return ok


def _one_of(*values):
    return lambda v: isinstance(v, str) and v in values


OUTLET = _one_of("star", "sun", "globe")
GOID = _pattern(r"[0-9]{1,20}")
YEAR = _pattern(r"[0-9]{4}")
PART = _one_of("headline", "body")
# One check per exported column, in column order. Nothing is written without passing its check.
ALLOWED = {
    "meta": {
        "key": _one_of(
            "bundle_commit", "python", "spacy", "parser", "parser_version", "fast", "fast_version"
        ),
        "value": _pattern(r"[A-Za-z0-9_.+-]{1,64}"),
    },
    "counts": {
        "outlet": OUTLET,
        "year": YEAR,
        "documents": _count,
        "crash_articles": _count,
        "in_scope": _count,
    },
    "articles": {
        "goid": GOID,
        "outlet": OUTLET,
        "published": _pattern(r"[0-9]{4}-[0-9]{2}-[0-9]{2}"),
        "is_toronto": _flag,
        "severity": _one_of("fatal", "injury", "no_injury", "unknown"),
        "road_users": _road_users,
        "hit_and_run": _flag,
        "article_type": _one_of("initial", "follow_up", "roundup"),
        "crash_id": _pattern(r"c[0-9]{1,8}", null=True),
        "wire_group": _pattern(r"[0-9]{1,20}", null=True),
        "is_canonical": _flag,
    },
    "sentences": {
        "goid": GOID,
        "part": PART,
        "idx": _count,
        "quoted": _flag,
        "attributed": _flag,
    },
    "labels": {
        "goid": GOID,
        "part": PART,
        "idx": _count,
        "label": lambda v: isinstance(v, str) and v in LABEL_VALUES,
        "value": lambda v: isinstance(v, str),  # checked against its label in `check`
    },
    "rates": {
        "outlet": OUTLET,
        "year": YEAR,
        "measure": lambda v: isinstance(v, str) and v in MEASURES,
        "rate": _share,
        "ci_lo": _share,
        "ci_hi": _share,
        "n_units": _count,
        "n_articles": _count,
    },
}


class ExportError(ValueError):
    """A value is outside its column's allowed set. The message never holds the value."""


def check(table: str, row: tuple) -> None:
    columns = ALLOWED[table]
    if len(row) != len(columns):
        raise ExportError(f"{table}: {len(row)} values for {len(columns)} columns")
    for (column, ok), value in zip(columns.items(), row, strict=True):
        if not ok(value):
            raise ExportError(
                f"{table}.{column}: a value of {len(str(value))} characters is not allowed"
            )
    if table == "labels" and row[4] not in LABEL_VALUES[row[3]]:
        raise ExportError(f"labels.value: not a value of {row[3]} ({len(row[4])} characters)")


def _version(package: str) -> str:
    try:
        return metadata.version(package)
    except metadata.PackageNotFoundError:
        return "unknown"


def meta() -> list[tuple]:
    commit = config.ROOT / "BUNDLE_COMMIT"  # written by tdm.build; absent in a checkout
    spacy = config.load()["models"]["spacy"]
    return [
        ("bundle_commit", commit.read_text().strip() if commit.exists() else "unknown"),
        ("python", platform.python_version()),
        ("spacy", _version("spacy")),
        ("parser", spacy["parser"]),
        ("parser_version", _version(spacy["parser"])),
        ("fast", spacy["fast"]),
        ("fast_version", _version(spacy["fast"])),
    ]


def hitter_other(evidence: str | None) -> str:
    phrase = hitter_measures.hitter_phrase(evidence)
    if hitter_measures.is_it(phrase):
        return "it"
    return "make" if hitter_measures.is_make(phrase) else "other"


def rates(con) -> pd.DataFrame:
    """Rates by outlet and year on the §10 population (`analysis.compare.comparable`)."""
    columns = ["outlet", "year", "measure", "rate", "ci_lo", "ci_hi", "n_units", "n_articles"]
    in_scope = con.execute(
        "SELECT COUNT(*) FROM labels l JOIN sentences s ON s.id = l.sentence_id"
        " JOIN articles a ON a.id = s.article_id"
        " WHERE a.is_crash = 1 AND a.is_toronto = 1 AND s.is_crash = 1 AND l.source = 'rule'"
    ).fetchone()[0]
    if not in_scope:
        return pd.DataFrame(columns=columns)
    _, sents = aggregate.load(con)
    ev = pd.read_sql(
        "SELECT sentence_id AS id, evidence AS hitter_evidence FROM labels"
        " WHERE label = 'hitter' AND source = 'rule'",
        con,
    )
    s = compare.comparable(sents.merge(ev, on="id", how="left")).copy()
    if s.empty:
        return pd.DataFrame(columns=columns)
    if "hitter" not in s:
        s["hitter"] = None
    s["driver_not_agent"] = [
        float(
            patterns(
                {
                    "hitter": ("" if pd.isna(h) else h,),
                    "vru_as_actor": ("true" if actor == 1 else "false",),
                    "voice": (voice,),
                    "driver_reference": (ref,),
                }
            )["driver_not_agent"]
        )
        for h, actor, voice, ref in zip(
            s.hitter, s.vru_as_actor, s.voice, s.driver_reference, strict=True
        )
    ]
    by = ["outlet", "year"]
    out = [aggregate.rates(s, by, [*aggregate.SENT_MEASURES, "driver_not_agent"])]
    out.append(aggregate.rates(hitter_measures.add_measures(s), by, HITTER))
    out = pd.concat(out, ignore_index=True)
    return out[out.n_units > 0][columns]


def tables(con) -> dict[str, list[tuple]]:
    """Every exported row, by table. Reads the work database; writes nothing."""
    t: dict[str, list[tuple]] = {"meta": meta()}
    t["counts"] = [
        tuple(r)
        for r in con.execute(
            "SELECT outlet, substr(published, 1, 4), COUNT(*), COALESCE(SUM(is_crash = 1), 0),"
            " COALESCE(SUM(is_crash = 1 AND is_toronto = 1), 0) FROM articles GROUP BY 1, 2"
            " ORDER BY 1, 2"
        )
    ]
    t["articles"] = [
        tuple(r)
        for r in con.execute(
            "SELECT id, outlet, published, is_toronto, severity, road_users, hit_and_run,"
            " article_type, crash_id, wire_group, is_canonical FROM articles WHERE is_crash = 1"
            " ORDER BY id"
        )
    ]
    crash_sentences = (
        " FROM sentences s JOIN articles a ON a.id = s.article_id"
        " WHERE a.is_crash = 1 AND a.is_toronto = 1 AND s.is_crash = 1"
    )
    t["sentences"] = [
        tuple(r)
        for r in con.execute(
            "SELECT s.article_id, s.part, s.idx, s.quoted, s.attributed"
            + crash_sentences
            + " ORDER BY 1, 2, 3"
        )
    ]
    t["labels"] = []
    rows = con.execute(
        "SELECT s.article_id, s.part, s.idx, l.label, l.value, l.evidence"
        + crash_sentences.replace(" WHERE", " JOIN labels l ON l.sentence_id = s.id WHERE")
        + " AND l.source = 'rule' AND l.value IS NOT NULL ORDER BY 1, 2, 3, 4"
    )
    for goid, part, idx, label, value, evidence in rows:
        t["labels"].append((goid, part, idx, label, value))
        if label == "hitter" and value == "other":
            t["labels"].append((goid, part, idx, "hitter_other", hitter_other(evidence)))
    r = rates(con)
    t["rates"] = [
        (o, y, m, *(None if pd.isna(v) else float(v) for v in (rate, lo, hi)), int(n), int(n_art))
        for o, y, m, rate, lo, hi, n, n_art in r.itertuples(index=False)
    ]
    return t


def write(out: Path, rows: dict[str, list[tuple]], names=TABLES) -> None:
    """Check every row, then write the named tables. Nothing is written if a check fails."""
    for name in names:
        for row in rows[name]:
            check(name, row)
    con = sqlite3.connect(out)
    con.executescript(SCHEMA)
    for name in TABLES:
        if name not in names:
            con.execute(f"DROP TABLE {name}")
            continue
        marks = ",".join("?" * len(ALLOWED[name]))
        con.executemany(f"INSERT INTO {name} VALUES ({marks})", rows[name])
    con.commit()
    con.close()


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--max-mb", type=float, default=MAX_MB)
    ap.add_argument("--tables", nargs="+", choices=TABLES, default=list(TABLES))
    args = ap.parse_args(argv)
    work, out = Path(args.work).resolve(), Path(args.out).resolve()
    if not work.exists():
        print(f"no work database at {work}")
        return 2
    if out.exists():
        print(f"{out} exists; remove it or choose another name")
        return 2
    con = db.connect(str(work))
    try:
        write(out, tables(con), args.tables)
    except ExportError as e:
        out.unlink(missing_ok=True)
        print(f"export stopped, nothing written: {e}")
        return 2
    finally:
        con.close()
    mb = out.stat().st_size / 1e6
    print(f"{out}: {mb:.2f} MB (limit set to {args.max_mb:g} MB)")
    if mb > args.max_mb:
        print("over the limit: do not request this export; try --tables rates counts meta")
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main())

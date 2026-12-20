"""Label a TDM Studio dataset folder into a work database (stays in the workbench).

    python -m tdm.run <dataset folder> --work <work.sqlite>

Ingests the documents, then runs the unchanged pipeline steps on the work database. Each
step is started as `python -m <module> --db <work>`: their `main()` functions read
`sys.argv`, and without `--db` they would open the main corpus.
"""

import argparse
import subprocess
import sys
from pathlib import Path

from common import config, db
from nlp.overlap import apply_text_source
from tdm.ingest import ingest

STEPS = ("nlp.sentences", "collect.crash", "collect.dedupe")


def same_outlet_groups(con) -> int:
    """Wire groups with two or more copies in one outlet (one article held as two records)."""
    return con.execute(
        "SELECT COUNT(*) FROM (SELECT 1 FROM articles WHERE wire_group IS NOT NULL"
        " GROUP BY wire_group, outlet HAVING COUNT(*) > 1)"
    ).fetchone()[0]


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("folder", help="TDM Studio dataset folder of XML files")
    ap.add_argument("--work", required=True, help="work database; holds article text")
    args = ap.parse_args(argv)
    folder, work = Path(args.folder).resolve(), Path(args.work).resolve()
    if work == config.path(config.load()["corpus"]["db"]).resolve():
        print("--work is the main corpus database; choose another file")
        return 2
    if not folder.is_dir():
        print(f"not a folder: {folder}")
        return 2
    work.parent.mkdir(parents=True, exist_ok=True)
    con = db.connect(str(work))
    counts = ingest(folder, con)
    con.close()
    for key in sorted(counts):
        print(f"{key}: {counts[key]}")
    for step in STEPS:
        subprocess.run([sys.executable, "-m", step, "--db", str(work)], cwd=config.ROOT, check=True)
    con = db.connect(str(work))
    apply_text_source(con, config.load()["matching"])
    print(f"wire groups inside one outlet: {same_outlet_groups(con)}")
    con.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())

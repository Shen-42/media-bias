"""Check the charge-name exclusions (D-69, D-108) on the 2019 to 2022 text (issue #8).

The population is every non-quoted sentence of an in-scope initial report in the history
corpus that holds the word "accident". A fixed-seed sample of two strata (what the rules
counted, and what they left out as a charge name) is read by an LLM annotator, not a human,
that sees the sentence and codebook sections 1.1 and 2.5 only. Measurement only: the rules
stay as they are whatever it finds (docs/designs/accident-decline.md).

    python -m eval.history_accident_check sample   # draw the sample, write the packet
    python -m eval.history_accident_check merge    # annotator answers -> labels CSV
    python -m eval.history_accident_check report   # eval/reports/history_accident_check.csv

Everything with sentence text is written under data/eval/history_accident/ (never
committed). The committed files hold sentence IDs, strata and labels only.
"""

import argparse
import csv
import json
import random
import sys
from pathlib import Path

from analysis.accident_trend import ACCIDENT_WORD
from collect import history
from common import config, db
from nlp import lexicons as lx
from nlp.score import wilson

SEED = 20261220
PER_STRATUM = 100
STRATA = ("counted", "charge_excluded")
ANSWERS = ("yes", "no")
LOCAL = config.ROOT / "data" / "eval" / "history_accident"
LABELS = config.ROOT / "eval" / "history_accident_check_labels.csv"
REPORT = config.ROOT / "eval" / "reports" / "history_accident_check.csv"


def in_charge_pattern(text: str) -> bool:
    """The D-69 and D-108 patterns of `nlp.rules._in_charge_name`, on the sentence text."""
    if lx.CHARGE_ACCIDENT_RE.search(text):
        return True
    return any(lx.CHARGE_CUE_RE.search(text[: m.start()]) for m in lx.LEAVE_SCENE_RE.finditer(text))


def stratum(text: str, counted: bool) -> str:
    """`counted`: the rules set `accident_term`. `charge_excluded`: they did not, and the
    sentence holds a charge-name pattern. `neither`: the rest, counted but not sampled."""
    if counted:
        return "counted"
    return "charge_excluded" if in_charge_pattern(text) else "neither"


def population(con) -> list[tuple[str, str, str]]:
    """(sentence ID, text, stratum) for the population, one copy of each wire story."""
    rows = con.execute(
        "SELECT s.id, s.text,"
        " EXISTS (SELECT 1 FROM labels l WHERE l.sentence_id = s.id AND l.source = 'rule'"
        "         AND l.label = 'accident_term' AND l.value = 'true')"
        " FROM sentences s JOIN articles a ON a.id = s.article_id"
        " WHERE a.is_crash = 1 AND a.is_toronto = 1 AND a.article_type = 'initial'"
        " AND (a.wire_group IS NULL OR a.is_canonical = 1)"
        " AND s.text_source != 'quoted' ORDER BY s.id"
    )
    return [
        (sid, text, stratum(text, bool(c))) for sid, text, c in rows if ACCIDENT_WORD.search(text)
    ]


def draw(pop: list[tuple[str, str, str]]) -> list[tuple[str, str, str]]:
    """Up to PER_STRATUM sentences of each sampled stratum, shuffled together."""
    rng = random.Random(SEED)
    picked = []
    for name in STRATA:
        rows = sorted(r for r in pop if r[2] == name)
        picked += rng.sample(rows, min(PER_STRATUM, len(rows)))
    rng.shuffle(picked)
    return picked


def sample(history_path: str, main_path: str, local: Path = LOCAL) -> int:
    con = db.connect(history_path)
    left = history.problems(con, main_path)
    if left:
        print("history corpus is not complete; no sample drawn:\n  " + "\n  ".join(left))
        return 1
    pop = population(con)
    picked = draw(pop)
    local.mkdir(parents=True, exist_ok=True)
    with open(local / "packet.jsonl", "w") as f:  # what the annotator sees
        for item, (_, text, _) in enumerate(picked, 1):
            f.write(json.dumps({"item": item, "text": text}) + "\n")
    with open(local / "key.csv", "w", newline="") as f:  # never shown to the annotator
        w = csv.writer(f)
        w.writerow(["item", "sentence_id", "stratum"])
        w.writerows((item, sid, name) for item, (sid, _, name) in enumerate(picked, 1))
    with open(local / "population.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["stratum", "size"])
        w.writerows((n, sum(r[2] == n for r in pop)) for n in (*STRATA, "neither"))
    print(f"{len(pop)} sentences in the population, {len(picked)} drawn -> {local}")
    return 0


def merge(local: Path = LOCAL, labels: Path = LABELS, answers: Path | None = None) -> int:
    """`answers` is the annotator's file when it is kept outside `local` (D-157)."""
    with open(local / "key.csv") as f:
        key = {int(r["item"]): r for r in csv.DictReader(f)}
    with open(answers or local / "annot.jsonl") as f:
        answers = {int(a["item"]): a for a in map(json.loads, f)}
    if set(answers) != set(key):
        raise ValueError("annot.jsonl must answer every item in key.csv once and no others")
    rows = []
    for item in sorted(key):
        a = answers[item]
        if a.get("charge_name") not in ANSWERS or a.get("accident_for_crash") not in ANSWERS:
            raise ValueError(f"item {item}: each answer must be yes or no")
        rows.append(
            [
                key[item]["sentence_id"],
                key[item]["stratum"],
                a["charge_name"],
                a["accident_for_crash"],
                "claude-subagent",
            ]
        )
    with open(labels, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["sentence_id", "stratum", "charge_name", "accident_for_crash", "annotator"])
        w.writerows(sorted(rows))
    print(f"{len(rows)} labels -> {labels}")
    return 0


def is_error(row: dict) -> bool:
    """`counted`: the annotator calls it a charge name, or not a word for a road crash.
    `charge_excluded`: the annotator says it is no charge name and does name a crash."""
    if row["stratum"] == "counted":
        return row["charge_name"] == "yes" or row["accident_for_crash"] == "no"
    return row["charge_name"] == "no" and row["accident_for_crash"] == "yes"


def report(local: Path = LOCAL, labels: Path = LABELS, out: Path = REPORT) -> int:
    with open(local / "population.csv") as f:
        size = {r["stratum"]: int(r["size"]) for r in csv.DictReader(f)}
    with open(labels) as f:
        rows = list(csv.DictReader(f))
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(
            ["stratum", "size", "sampled", "errors", "share", "wilson_lo", "wilson_hi", "implied"]
        )
        for name in STRATA:
            mine = [r for r in rows if r["stratum"] == name]
            n, k = len(mine), sum(map(is_error, mine))
            if n == 0:
                w.writerow([name, size[name], 0, 0, "", "", "", ""])
                continue
            lo, hi = wilson(k, n)
            w.writerow(
                [name, size[name], n, k, f"{k / n:.4f}", f"{lo:.4f}", f"{hi:.4f}"]
                + [f"{size[name] * k / n:.1f}"]
            )
        w.writerow(["neither", size["neither"], 0, "", "", "", "", ""])
    print(out.read_text())
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("step", choices=["sample", "merge", "report"])
    ap.add_argument("--history", default=history.DB)
    ap.add_argument("--main", default=config.load()["corpus"]["db"])
    ap.add_argument("--answers", default=None, help="merge: the annotator's answers file")
    args = ap.parse_args(argv)
    if args.step == "sample":
        return sample(args.history, args.main)
    if args.step == "merge":
        return merge(answers=Path(args.answers) if args.answers else None)
    return report()


if __name__ == "__main__":
    sys.exit(main())

"""Retrain the SetFit end models once from the stored Snorkel scores, and save them (D-132).

The first labeling run trained each model in memory and did not save it. This script
rebuilds the same training set from the stored Snorkel scores of the fixed `context` pool,
trains with the same settings, saves the model under data/models/, and compares its labels
with the stored ones. It reads the database and never writes to it.

    python -m nlp.labeling.retrain --db data/corpus.sqlite
"""

import argparse
import json
import sqlite3

from common import config
from nlp.labeling import setfit_train
from nlp.labeling.run import FUZZY

# The model is accepted for a label only if it passes all three (author's decision).
MIN_SAME, MIN_YES_FOUND, MAX_RATE_MOVE = 0.99, 0.95, 0.5


def compare(stored: list[bool], new: list[bool]) -> dict:
    n = len(stored)
    yes = sum(stored)
    out = {
        "n": n,
        "same": sum(a == b for a, b in zip(stored, new, strict=True)) / n,
        "yes_found": sum(a and b for a, b in zip(stored, new, strict=True)) / yes if yes else 1.0,
        "stored_rate": 100 * yes / n,
        "new_rate": 100 * sum(new) / n,
    }
    out["accepted"] = (
        out["same"] >= MIN_SAME
        and out["yes_found"] >= MIN_YES_FOUND
        and abs(out["new_rate"] - out["stored_rate"]) <= MAX_RATE_MOVE
    )
    return out


def model_dir(label: str):
    return config.path("data/models") / f"setfit_{label}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default="data/corpus.sqlite")
    args = ap.parse_args()
    con = sqlite3.connect(f"file:{config.path(args.db)}?mode=ro", uri=True)
    text = dict(con.execute("SELECT id, text FROM sentences"))
    pool = [r[0] for r in con.execute("SELECT sentence_id FROM pools WHERE pool='context'")]
    report = {}
    for label in FUZZY:
        score = dict(
            con.execute(
                "SELECT sentence_id, score FROM labels WHERE label=? AND source='snorkel'", (label,)
            )
        )
        texts, y = setfit_train.training_set([text[s] for s in pool], [score[s] for s in pool])
        model = setfit_train.train(texts, y)
        model.save_pretrained(str(model_dir(label)))
        stored = dict(
            con.execute(
                "SELECT sentence_id, value FROM labels WHERE label=? AND source='setfit'", (label,)
            )
        )
        ids = sorted(stored)
        probs = setfit_train.predict(model, [text[s] for s in ids])
        del model
        report[label] = {
            "train_pos": sum(y),
            "train_neg": len(y) - sum(y),
            **compare([stored[s] == "true" for s in ids], [p >= 0.5 for p in probs]),
        }
        print(label, json.dumps(report[label]), flush=True)
    out = config.path("data/models") / "retrain_report.json"
    out.write_text(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()

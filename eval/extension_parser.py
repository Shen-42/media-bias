"""Rule labels with the extension's parser (en_core_web_sm) vs the study's (D-105).

The browser extension runs the same rules on spaCy's small model, because the transformer
model does not fit in a browser. This scores both parsers on the random crash rows of the
test and dev sets. Measurement only: nothing is tuned on it.

    python -m eval.extension_parser   # writes eval/reports/extension_parser.csv
"""

import csv

import numpy as np
import pandas as pd
import spacy

from common import config, db
from eval.score import bootstrap_ci, macro_f1, norm
from nlp import rules
from nlp.sentences import CANDIDATE_RE

LABELS = ["voice", "driver_reference", "focus", "vru_as_actor", "accident_term"]
PARSERS = {"study": "parser", "extension": "fast"}


def rule_output(nlp, text: str) -> dict | None:
    """Rule labels for one sentence, or None if it is not a crash sentence."""
    if not CANDIDATE_RE.search(text):
        return None
    sent = nlp(text)[:]
    ok, _ = rules.is_crash_sentence(sent)
    if not ok:
        return None
    return {k: str(v).lower() for k, (v, _e) in rules.label_crash_sentence(sent).items()}


def main() -> None:
    cfg = config.load()["models"]["spacy"]
    con = db.connect()
    gold = {}
    for split in ("test", "dev"):
        with open(config.ROOT / "eval" / f"{split}_crash.csv") as f:
            gold[split] = [
                g for g in csv.DictReader(f) if g["set"] == "crash" and g["sample"] == "random"
            ]
    ids = sorted({g["sentence_id"] for rows in gold.values() for g in rows})
    marks = ",".join("?" * len(ids))
    text = dict(con.execute(f"SELECT id, text FROM sentences WHERE id IN ({marks})", ids))

    preds = {}
    for name, key in PARSERS.items():
        nlp = spacy.load(cfg[key])  # one model in memory at a time
        preds[name] = {i: rule_output(nlp, t) for i, t in text.items()}
        del nlp

    rows = []
    for split, sub0 in gold.items():
        y = [norm(g["voice"]) is not None for g in sub0]
        for name in PARSERS:
            yh = [preds[name][g["sentence_id"]] is not None for g in sub0]
            tp = sum(a and b for a, b in zip(y, yh, strict=True))
            prec, rec = tp / max(sum(yh), 1), tp / max(sum(y), 1)
            for metric, val in (("precision", prec), ("recall", rec)):
                rows.append(
                    {"split": split, "label": "is_crash", "parser": name, "n": len(sub0),
                     "metric": metric, "value": val, "lo": np.nan, "hi": np.nan}
                )  # fmt: skip
        for lab in LABELS:
            sub = [g for g in sub0 if norm(g[lab])]
            yt = [norm(g[lab]) for g in sub]
            for name in PARSERS:
                yp = [(preds[name][g["sentence_id"]] or {}).get(lab, "abstain") for g in sub]
                lo, hi = bootstrap_ci(yt, yp, macro_f1)
                acc = float(np.mean([a == b for a, b in zip(yt, yp, strict=True)]))
                rows.append(
                    {"split": split, "label": lab, "parser": name, "n": len(sub),
                     "metric": "accuracy", "value": acc, "lo": np.nan, "hi": np.nan}
                )  # fmt: skip
                rows.append(
                    {"split": split, "label": lab, "parser": name, "n": len(sub),
                     "metric": "macro_f1", "value": macro_f1(yt, yp), "lo": lo, "hi": hi}
                )  # fmt: skip
    out = pd.DataFrame(rows).round(3)
    path = config.ROOT / "eval" / "reports" / "extension_parser.csv"
    out.to_csv(path, index=False)
    same = sum(preds["study"][i] == preds["extension"][i] for i in text)
    print(out[out.metric.isin(["accuracy", "precision", "recall"])].to_string(index=False))
    print(f"identical rule output on {same}/{len(text)} sentences; wrote {path}")


if __name__ == "__main__":
    main()

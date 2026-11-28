"""Score one article's text with the rule-based labeler (used by the browser extension, D-102).

Returns each crash sentence with its labels, the evidence for each label, whether it is
quoted, and rewrite suggestions for non-quoted sentences. Nothing is stored. There is no
article score or grade (CLAUDE.md presentation rules); `summarize` gives sentence counts
with a pattern breakdown instead (docs/scoring.md, D-106).
"""

import csv
import math

from common import config
from nlp import quotes, rewrite, rules, rules_fr
from nlp.sentences import CANDIDATE_RE, clean_body, split

REFERENCE = config.ROOT / "analysis" / "tables" / "score_reference.csv"
# voice values that name no agent; `nominal` counts (author's choice, D-106)
NO_AGENT = {"agentless_passive", "intransitive", "nominal"}
# below this many sentences a rate is not shown, only the count (docs/scoring.md)
MIN_N_FOR_RATE = 3
PATTERNS = ("driver_not_agent", "no_agent", "driver_as_vehicle", "vru_as_actor", "accident_term")


def score_article(nlp_sm, nlp_trf, title: str, text: str, lang: str = "en") -> list[dict]:
    R, cand = (rules_fr, rules_fr.CANDIDATE_RE) if lang == "fr" else (rules, CANDIDATE_RE)
    body = clean_body(title, text)
    spans = {"headline": quotes.quote_spans(title or ""), "body": quotes.quote_spans(body)}
    out = []
    for s in split(nlp_sm, title, body):
        if not cand.search(s["text"]):
            continue
        sent = nlp_trf(s["text"])[:]
        ok, why = R.is_crash_sentence(sent)
        if not ok:
            continue
        start, end = (0, len(s["text"])) if s["part"] == "headline" else (s["start"], s["end"])
        quoted = quotes.is_quoted(start, end, spans[s["part"]])
        labels = {k: [str(v).lower(), ev] for k, (v, ev) in R.label_crash_sentence(sent).items()}
        out.append(
            {
                "part": s["part"],
                "text": s["text"],
                "why": why,
                "quoted": quoted,
                "labels": labels,
                # rewrites are English-only and never offered for a source's own words
                "suggestions": [] if quoted or lang != "en" else rewrite.suggest(sent),
            }
        )
    return out


def patterns(labels: dict) -> dict[str, bool]:
    """Pattern flags for one crash sentence, from its rule labels (value, evidence) pairs."""

    def val(name: str) -> str:
        return str(labels.get(name, [""])[0]).lower()

    p = {
        "no_agent": val("voice") in NO_AGENT,
        "driver_as_vehicle": val("driver_reference") == "vehicle",
        "vru_as_actor": val("vru_as_actor") == "true",
    }
    # the counted group: no human driver is presented as the one who acted
    p["driver_not_agent"] = any(p.values())
    # shown on its own line, never folded into the group (D-106)
    p["accident_term"] = val("accident_term") == "true"
    return p


def wilson(k: int, n: int, z: float = 1.96) -> tuple[float, float]:
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return max(0.0, c - h), min(1.0, c + h)


def load_reference(path=REFERENCE) -> dict[str, dict[str, float]]:
    """Toronto reference rates per part and pattern (analysis/score_reference.py).

    Non-quoted text of initial reports, as the extension counts it. {} if not built.
    """
    out: dict[str, dict[str, float]] = {}
    try:
        with open(path, newline="") as f:
            for r in csv.DictReader(f):
                if r["text_source"] == "non_quoted":
                    out.setdefault(r["part"], {})[r["measure"]] = float(r["rate"])
    except FileNotFoundError:
        pass
    return out


def summarize(sentences: list[dict], reference: dict | None = None) -> dict:
    """Counts of crash sentences by pattern, body and headline separately, quotes excluded.

    No weights and no combined score. A rate and 95% Wilson interval are given only when a
    part has at least MIN_N_FOR_RATE non-quoted crash sentences.
    """
    out = {"quoted": sum(1 for s in sentences if s["quoted"])}
    for part in ("body", "headline"):
        flags = [patterns(s["labels"]) for s in sentences if s["part"] == part and not s["quoted"]]
        n = len(flags)
        counts = {name: sum(f[name] for f in flags) for name in PATTERNS}
        k = counts["driver_not_agent"]
        rate = None
        if n >= MIN_N_FOR_RATE:
            lo, hi = wilson(k, n)
            rate = {"value": k / n, "lo": lo, "hi": hi}
        out[part] = {"n": n, "k": k, "counts": counts, "rate": rate}
    out["reference"] = load_reference() if reference is None else reference
    return out

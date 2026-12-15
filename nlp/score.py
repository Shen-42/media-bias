"""Score one article's text with the rule-based labeler (used by the browser extension, D-102).

Returns each crash sentence with its labels, the evidence for each label, whether it is
quoted, and rewrite suggestions for non-quoted sentences. Nothing is stored. There is no
article score or grade (CLAUDE.md presentation rules); `summarize` gives sentence counts
with a pattern breakdown instead (docs/scoring.md, D-106).
"""

import csv
import math
import re

from common import config
from nlp import lexicons, quotes, rewrite, rules, rules_fr
from nlp.sentences import CANDIDATE_RE, clean_body, split

REFERENCE = config.ROOT / "analysis" / "tables" / "score_reference.csv"
# voice values that name no agent; `nominal` counts (author's choice, D-106)
NO_AGENT = {"agentless_passive", "intransitive", "nominal"}
# below this many sentences a rate is not shown, only the count (docs/scoring.md)
MIN_N_FOR_RATE = 3
HIT_AND_RUN = re.compile(r"hit[- ]and[- ]run", re.I)
PATTERNS = (
    "driver_not_agent",
    "driver_not_agent_people",
    "no_agent",
    "driver_as_vehicle",
    "other_agent",
    "person_not_driver",
    "vru_as_actor",
    "accident_term",
)
# The patterns that make up the counted group. The popup must have a row for each
# (extension/src/releaseCheck.test.ts).
COUNTED = ["no_agent", "driver_as_vehicle", "other_agent", "person_not_driver", "vru_as_actor"]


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
        flags = patterns(labels)
        out.append(
            {
                "part": s["part"],
                "text": s["text"],
                "why": why,
                "quoted": quoted,
                "labels": labels,
                # rewrites are English-only and never offered for a source's own words
                "suggestions": [] if quoted or lang != "en" else rewrite.suggest(sent),
                # where each matched pattern sits in the sentence, for in-page highlights
                "spans": phrase_spans(sent, flags) if lang == "en" else [],
            }
        )
    return out


def _token_span(pattern: str, toks) -> dict | None:
    toks = [t for t in toks if t is not None]
    if not toks:
        return None
    # the scorer parses each sentence as its own doc, so token offsets are sentence-local
    start, end = min(t.idx for t in toks), max(t.idx + len(t.text) for t in toks)
    return {"pattern": pattern, "start": start, "end": end}


def phrase_spans(sent, flags: dict[str, bool]) -> list[dict]:
    """Character spans of the phrase each matched pattern rests on (English rules).

    Uses the tokens the rules themselves find: the impact verb with its auxiliaries or the
    collision noun (no agent), the first vehicle noun in the impact clause (vehicle named),
    the struck-by subject (cyclist or pedestrian as actor) and the word "accident".
    """
    out = []
    imp = rules.find_impact(sent)
    if flags["no_agent"]:
        if imp.verb is not None:
            v = imp.verb
            aux = [c for c in v.children if c.dep_ in ("aux", "auxpass") and c.i < v.i]
            out.append(_token_span("no_agent", [*aux, v]))
        else:
            noun = rules.has_collision_noun(sent)
            # has_collision_noun returns the first token as a stand-in for a split
            # "hit-and-run"; mark the phrase itself
            m = HIT_AND_RUN.search(sent.text)
            if m and (noun is None or noun.lower_ not in lexicons.COLLISION_NOUNS):
                out.append({"pattern": "no_agent", "start": m.start(), "end": m.end()})
            else:
                out.append(_token_span("no_agent", [noun]))
    if flags["driver_as_vehicle"]:
        veh = next((t for t in imp.tokens if rules.category(t) == "vehicle"), None)
        out.append(_token_span("driver_as_vehicle", [veh]))
    if flags["vru_as_actor"]:
        head = next(
            (
                t.head
                for t in sent
                if t.lower_ == "in"
                and t.i + 1 < len(t.doc)
                and t.doc[t.i + 1].lower_ == "collision"
            ),
            None,
        )
        out.append(_token_span("vru_as_actor", [head or rules._subject(imp, sent)]))
    if flags["accident_term"]:
        acc = next(
            (
                t
                for t in sent
                if t.lemma_.lower() == "accident"
                and t.pos_ == "NOUN"
                and not rules._in_charge_name(t)
            ),
            None,
        )
        out.append(_token_span("accident_term", [acc]))
    return [s for s in out if s is not None]


def patterns(labels: dict) -> dict[str, bool]:
    """Pattern flags for one crash sentence, from its rule labels (value, evidence) pairs.

    Keyed on `hitter` (codebook §3.2, §4.9, D-109). Sentences without a `hitter` label (the
    French rules) use the v1.7 rule on `voice` and `driver_reference` (D-106).
    """

    def val(name: str) -> str:
        return str(labels.get(name, [""])[0]).lower()

    actor = val("vru_as_actor") == "true"
    h = val("hitter")
    if h:
        p = {
            "no_agent": h == "none",
            "driver_as_vehicle": h == "vehicle",
            "other_agent": h == "other",
            "person_not_driver": h == "person",
            "vru_as_actor": actor or h == "vru",
        }
        unclear = h == "unclear"
    else:
        p = {
            "no_agent": val("voice") in NO_AGENT,
            "driver_as_vehicle": val("driver_reference") == "vehicle",
            "other_agent": False,
            "person_not_driver": False,
            "vru_as_actor": actor,
        }
        unclear = False
    # the counted group: the sentence does not show a driver doing the hitting
    p["driver_not_agent"] = not unclear and any(p[name] for name in COUNTED)
    # people against objects (for comparison with earlier studies): bare persons count as drivers
    p["driver_not_agent_people"] = p["driver_not_agent"] and not (
        p["person_not_driver"] and not p["vru_as_actor"]
    )
    # shown on its own line, never folded into the group (D-106)
    p["accident_term"] = val("accident_term") == "true"
    # a hitter slot the rules could not fill: left out of k and n (§3.2)
    p["unclear"] = unclear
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
    part has at least MIN_N_FOR_RATE non-quoted crash sentences. Sentences whose hitter is
    `unclear` are left out of k and n and counted separately.
    """
    out = {"quoted": sum(1 for s in sentences if s["quoted"])}
    for part in ("body", "headline"):
        all_flags = [
            patterns(s["labels"]) for s in sentences if s["part"] == part and not s["quoted"]
        ]
        flags = [f for f in all_flags if not f["unclear"]]
        n = len(flags)
        counts = {name: sum(f[name] for f in flags) for name in PATTERNS}
        k = counts["driver_not_agent"]
        rate = None
        if n >= MIN_N_FOR_RATE:
            lo, hi = wilson(k, n)
            rate = {"value": k / n, "lo": lo, "hi": hi}
        out[part] = {
            "n": n,
            "k": k,
            "counts": counts,
            "rate": rate,
            "unclear": len(all_flags) - n,
        }
    out["counted"] = list(COUNTED)
    out["reference"] = load_reference() if reference is None else reference
    return out

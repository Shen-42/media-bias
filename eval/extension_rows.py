"""How often each statement the extension makes is false (docs/designs/extension-newcomer.md 2g).

The study's crash articles are scored as the extension scores a page (`score_page`, small
parser). The counted sentences (article text, outside quotation marks, not unclear) fall
into six groups: the popup's five tags for a sentence that shows no driver, and
"Driver shown hitting". A fixed-seed sample
of each group is judged by an annotator subagent that sees only the sentence and its
neighbours. Measurement only: nothing is tuned on it.

    python -m eval.extension_rows sample   # score, draw the sample, write the packet
    python -m eval.extension_rows merge    # annotator answers -> eval/reports/extension_rows.csv
    python -m eval.extension_rows report   # print the figures and the stop rule

The main count includes the headline since D-138, and the figures above cover article
text only. `sample-headlines` draws 60 counted headlines at random (not by group) and
`merge-headlines` writes eval/reports/extension_headlines.csv, reported as its own figure.

After a rule change (D-131): `sample2` scores again and draws a new sample for every group
whose sentences changed, leaving out every sentence checked before; `merge2` replaces those
groups' rows and keeps the others.

Everything with sentence text is written under data/eval/extension_rows/ (never committed).
The committed files hold sentence IDs, groups and labels only.
"""

import argparse
import csv
import json
import math
import random
import re
from collections import Counter

from common import config
from nlp import score

SEED = 20261218
PER_GROUP = 60
GROUPS = [*score.COUNTED, "driver"]
# Release stops above these (R3): false statements by what the wording claims, and the
# same with every miss in the no-hitter row counted as false.
STOP_CLAIMS, STOP_WITH_MISSES = 0.05, 0.10

REPORTS = config.ROOT / "eval" / "reports"
ROWS = REPORTS / "extension_rows.csv"
POPULATION = REPORTS / "extension_rows_population.csv"
ACCURACY = config.ROOT / "extension" / "src" / "accuracy.json"
LOCAL = config.ROOT / "data" / "eval" / "extension_rows"
SCORED = LOCAL / "scored.jsonl"  # the scorer's output, kept so `sample` can be rerun
SAMPLE = LOCAL / "sample.jsonl"
PACKET = LOCAL / "packet.jsonl"  # what the annotator sees
KEY = LOCAL / "key.jsonl"  # item -> sentence ID and groups; never shown to the annotator
ANSWERS = LOCAL / "annot.jsonl"
ROUND2 = LOCAL / "round2"  # the same files for the second draw
HEADLINES = REPORTS / "extension_headlines.csv"
HEADLINE_LOCAL = LOCAL / "headlines"
HEADLINE_SAMPLE = 60
# One row above this share of false statements carries a warning in the popup; above the
# second, its sentences are shown as unclear and not counted (author's decision, D-131).
ROW_WARN, ROW_UNCLEAR = 0.20, 0.40

# Sentences used in the earlier hitter checks are left out, matched by text.
EARLIER = config.ROOT / "data" / "eval" / "hitter_check"
EARLIER_FILES = [
    "stratified.jsonl",
    "annot_stratified.jsonl",
    "driver_check.jsonl",
    "annot_driver.jsonl",
    "noone_check.jsonl",
    "annot_noone.jsonl",
    "person_check.jsonl",
    "annot_person.jsonl",
    "police_check.jsonl",
    "annot_police.jsonl",
]

HITTERS = {"driver", "vehicle", "other", "person", "vru", "none", "unclear"}
# the annotator's `hitter` that makes each group's statement true (2g, step 6)
TRUE_HITTER = {
    "no_agent": "none",
    "driver_as_vehicle": "vehicle",
    "other_agent": "other",
    "person_not_driver": "person",
    "driver": "driver",
}


def norm(text: str) -> str:
    return re.sub(r"\W+", " ", text).strip().lower()


def groups_of(flags: dict[str, bool]) -> list[str]:
    """The statements the popup makes about a counted sentence: its rows, or the driver tag
    when it is in no row (extension/src/marks.ts, tagsFor)."""
    if not flags["driver_not_agent"]:
        return ["driver"]
    return [g for g in score.COUNTED if flags[g]]


def counted(article_id: str, page: dict, body_sentences: list[dict]) -> list[dict]:
    """The counted sentences of one scored page, each with its neighbours and groups."""
    if page["page"] != "report":
        return []
    order = {s["start"]: i for i, s in enumerate(body_sentences)}
    out = []
    for s in page["sentences"]:
        if s["part"] != "body" or s["quoted"] or s["patterns"]["unclear"]:
            continue
        i = order[s["start"]]
        out.append(
            {
                "sentence_id": f"{article_id}:b:{s['start']}",
                "groups": groups_of(s["patterns"]),
                "sentence": s["text"],
                "before": body_sentences[i - 1]["text"] if i else "",
                "after": body_sentences[i + 1]["text"] if i + 1 < len(body_sentences) else "",
            }
        )
    return out


def score_articles(cache=SCORED) -> list[dict]:
    """Every counted sentence of the study's crash articles. Slow (the parser runs on every
    article), so the result is cached in data/."""
    if cache.exists():
        with open(cache) as f:
            return [json.loads(line) for line in f]
    import spacy

    from common import db
    from nlp.sentences import clean_body, split

    con = db.connect()
    nlp = spacy.load(config.load()["models"]["spacy"]["fast"])
    rows = []
    arts = con.execute("SELECT id, title, text FROM articles WHERE is_crash = 1 ORDER BY id")
    for a in arts:
        title, text = (a["title"] or "")[:500], (a["text"] or "")[:200_000]
        page = score.score_page(nlp, nlp, title, text)
        if page["page"] != "report":
            continue
        body = [s for s in split(nlp, title, clean_body(title, text)) if s["part"] == "body"]
        rows += counted(a["id"], page, body)
    cache.parent.mkdir(parents=True, exist_ok=True)
    with open(cache, "w") as f:
        f.writelines(json.dumps(r) + "\n" for r in rows)
    return rows


def counted_headlines(article_id: str, page: dict) -> list[dict]:
    """The counted headline sentences of one scored page, with their groups."""
    if page["page"] != "report":
        return []
    heads = [s for s in page["sentences"] if s["part"] == "headline"]
    return [
        {
            "sentence_id": f"{article_id}:h:{i}",
            "groups": groups_of(s["patterns"]),
            "sentence": s["text"],
            "before": "",
            "after": "",
        }
        for i, s in enumerate(heads)
        if not s["quoted"] and not s["patterns"]["unclear"]
    ]


def score_headlines(cache=None) -> list[dict]:
    """Every counted headline of the study's crash articles (cached in data/)."""
    cache = cache or HEADLINE_LOCAL / "scored.jsonl"
    if cache.exists():
        with open(cache) as f:
            return [json.loads(line) for line in f]
    import spacy

    from common import db

    con = db.connect()
    nlp = spacy.load(config.load()["models"]["spacy"]["fast"])
    rows = []
    arts = con.execute("SELECT id, title, text FROM articles WHERE is_crash = 1 ORDER BY id")
    for a in arts:
        title, text = (a["title"] or "")[:500], (a["text"] or "")[:200_000]
        rows += counted_headlines(a["id"], score.score_page(nlp, nlp, title, text))
    cache.parent.mkdir(parents=True, exist_ok=True)
    write_jsonl(cache, rows)
    return rows


def checked_texts() -> set[str]:
    """Every sentence an annotator has already seen in this check, in any round."""
    texts = set()
    for path in LOCAL.rglob("packet.jsonl"):
        with open(path) as f:
            texts |= {norm(json.loads(line)["sentence"]) for line in f}
    return texts


def draw_headlines(rows: list[dict], excluded: set[str], seed: int = SEED + 200) -> list[dict]:
    """HEADLINE_SAMPLE headlines at random, whatever their group. One text is one headline."""
    eligible, seen = [], set()
    for r in sorted(rows, key=lambda r: r["sentence_id"]):
        text = norm(r["sentence"])
        if text in excluded or text in seen:
            continue
        seen.add(text)
        eligible.append(r)
    return random.Random(seed).sample(eligible, min(HEADLINE_SAMPLE, len(eligible)))


def headline_figures(rows: list[dict]) -> dict:
    """The headline figure of accuracy.json: over the tags of the sampled headlines, how
    many were false by the literal verdict, a miss in the no-hitter row counted as false."""
    n = len(rows)
    false = sum(1 for r in rows if r["literally_true"] == "no")
    lo, hi = score.wilson(false, n)
    by_group = {
        g: {
            "n": sum(1 for r in rows if r["group"] == g),
            "false": sum(1 for r in rows if r["group"] == g and r["literally_true"] == "no"),
        }
        for g in GROUPS
    }
    return {
        "headlines": len({r["sentence_id"] for r in rows}),
        "n": n,
        "false": false,
        "lo": lo,
        "hi": hi,
        "groups": by_group,
    }


def changed_groups(old: list[dict], new: list[dict]) -> list[str]:
    """The groups whose set of sentences differs between two scorings."""

    def ids(rows, g):
        return {r["sentence_id"] for r in rows if g in r["groups"]}

    return [g for g in GROUPS if ids(old, g) != ids(new, g)]


def excluded_texts() -> set[str]:
    """Texts that may not be sampled: the test and dev sets, eval/excluded_ids.txt, and
    every sentence used in an earlier hitter check."""
    from common import db

    ids = set()
    for name in ("test_crash.csv", "dev_crash.csv"):
        with open(config.ROOT / "eval" / name) as f:
            ids |= {r["sentence_id"] for r in csv.DictReader(f)}
    with open(config.ROOT / "eval" / "excluded_ids.txt") as f:
        ids |= {line.strip() for line in f if line.strip() and not line.startswith("#")}
    con = db.connect()
    texts = set()
    ids = sorted(ids)
    for i in range(0, len(ids), 500):
        chunk = ids[i : i + 500]
        marks = ",".join("?" * len(chunk))
        found = con.execute(f"SELECT text FROM sentences WHERE id IN ({marks})", chunk)
        texts |= {norm(r["text"]) for r in found}
    for name in EARLIER_FILES:
        with open(EARLIER / name) as f:
            for line in f:
                row = json.loads(line)
                if "sentence" in row:
                    texts.add(norm(row["sentence"]))
    return texts


def population(rows: list[dict]) -> dict[str, int]:
    """Statements per group among all counted sentences (the weights)."""
    n = Counter(g for r in rows for g in r["groups"])
    return {g: n[g] for g in GROUPS}


def draw(
    rows: list[dict], excluded: set[str], seed: int = SEED, groups: list[str] | None = None
) -> dict[str, list[dict]]:
    """Up to PER_GROUP sentences per group. One text is one sentence: wire copy that several
    outlets ran is drawn once."""
    eligible, seen = [], set()
    for r in sorted(rows, key=lambda r: r["sentence_id"]):
        text = norm(r["sentence"])
        if text in excluded or text in seen:
            continue
        seen.add(text)
        eligible.append(r)
    rng = random.Random(seed)
    out = {}
    for g in GROUPS:
        pool = [r for r in eligible if g in r["groups"]]
        out[g] = rng.sample(pool, min(PER_GROUP, len(pool)))
        if groups is not None and g not in groups:
            out[g] = []
    return out


def packet(sample: dict[str, list[dict]], seed: int = SEED) -> tuple[list[dict], list[dict]]:
    """The annotator's packet and its private key. A sentence drawn for two groups is one
    item. The packet has no group, no tool label and no sentence ID."""
    by_id: dict[str, dict] = {}
    for g in GROUPS:
        for r in sample[g]:
            by_id.setdefault(r["sentence_id"], {**r, "groups": []})["groups"].append(g)
    items = sorted(by_id.values(), key=lambda r: r["sentence_id"])
    random.Random(seed + 1).shuffle(items)
    pack = [
        {"item": i, "before": r["before"], "sentence": r["sentence"], "after": r["after"]}
        for i, r in enumerate(items, 1)
    ]
    key = [
        {"item": i, "sentence_id": r["sentence_id"], "groups": r["groups"]}
        for i, r in enumerate(items, 1)
    ]
    return pack, key


def statement_true(group: str, hitter: str, vru_as_actor: bool) -> bool:
    """Whether the group's statement holds, given the annotator's labels. `unclear` is
    false for every group."""
    if group == "vru_as_actor":
        return vru_as_actor or hitter == "vru"
    return hitter == TRUE_HITTER[group]


# Imprecise but true is not false (D-133, the rule of the earlier hitter checks): the
# annotator's labels that make a row's statement literally true, beyond the exact one.
# "Something other than a person" is true of a vehicle (the "it" of "the SUV … when it
# struck"); "a person … not called a driver" is true of a scooter rider; and "we didn't
# find anyone shown hitting" is true of a sentence the annotator says shows no collision.
ALSO_TRUE = {
    "no_agent": {"unclear"},
    "other_agent": {"vehicle"},
    "person_not_driver": {"vru"},
}


def literally_true(group: str, hitter: str, vru_as_actor: bool) -> bool:
    return statement_true(group, hitter, vru_as_actor) or hitter in ALSO_TRUE.get(group, ())


def merge(key: list[dict], answers: list[dict]) -> list[dict]:
    """One row per sampled statement: (sentence, group) with the annotator's labels."""
    by_item = {a["item"]: a for a in answers}
    missing = [k["item"] for k in key if k["item"] not in by_item]
    if missing:
        raise SystemExit(f"{len(missing)} items have no answer, e.g. item {missing[0]}")
    rows = []
    for k in key:
        a = by_item[k["item"]]
        hitter = str(a["hitter"]).lower()
        if hitter not in HITTERS:
            raise SystemExit(f"item {k['item']}: hitter {a['hitter']!r} is not a codebook value")
        acting = str(a["vru_as_actor"]).lower() in ("yes", "true")
        for g in k["groups"]:
            rows.append(
                {
                    "sentence_id": k["sentence_id"],
                    "group": g,
                    "annotator_hitter": hitter,
                    "annotator_vru_as_actor": "yes" if acting else "no",
                    "statement_true": "yes" if statement_true(g, hitter, acting) else "no",
                    "literally_true": "yes" if literally_true(g, hitter, acting) else "no",
                }
            )
    return sorted(rows, key=lambda r: (GROUPS.index(r["group"]), r["sentence_id"]))


def _weighted(false: dict[str, int], n: dict[str, int], pop: dict[str, int]) -> dict:
    """False share over all statements: each group's share weighted by its part of the
    population, with a normal-approximation interval for a stratified sample."""
    total = sum(pop[g] for g in GROUPS if n[g])
    p = var = 0.0
    for g in GROUPS:
        if not n[g]:
            continue
        w, share = pop[g] / total, false[g] / n[g]
        p += w * share
        var += w * w * share * (1 - share) / n[g]
    half = 1.96 * math.sqrt(var)
    lo, hi = max(0.0, p - half), min(1.0, p + half)
    return {"value": p, "pct": round(100 * p), "lo": round(100 * lo), "hi": round(100 * hi)}


def figures(rows: list[dict], pop: dict[str, int], drawn: dict[str, int] | None = None) -> dict:
    """What extension/src/accuracy.json holds: per group the number checked, the number
    false and a Wilson interval; and the weighted false share on two measures."""
    n = {g: sum(1 for r in rows if r["group"] == g) for g in GROUPS}
    # a row was exhausted when its draw came up short, however many rows moved afterwards
    drawn = n if drawn is None else drawn
    # `false` is by the literal verdict; `exact_false` needs the annotator's label to be
    # the row's own (the figures before D-133), kept so both can be reported
    exact = {
        g: sum(1 for r in rows if r["group"] == g and r["statement_true"] == "no") for g in GROUPS
    }
    false = {
        g: sum(
            1
            for r in rows
            if r["group"] == g and r.get("literally_true", r["statement_true"]) == "no"
        )
        for g in GROUPS
    }
    groups = {}
    for g in GROUPS:
        groups[g] = {
            "n": n[g],
            "false": false[g],
            "exact_false": exact[g],
            "all_checked": 0 < drawn.get(g, n[g]) < PER_GROUP,
        }
        if n[g]:
            groups[g]["lo"], groups[g]["hi"] = score.wilson(false[g], n[g])
    # "We didn't find anyone shown hitting" is true of the tool even when the sentence
    # shows one, so by what the wording claims a miss in that row is not a false statement
    claims = {**false, "no_agent": 0}
    return {
        "total": len({r["sentence_id"] for r in rows}),
        # the study's crash articles cover every city the three outlets report on
        "toronto": len({r["sentence_id"] for r in rows if r.get("toronto") == "yes"}),
        "groups": groups,
        "weighted": _weighted(claims, n, pop),
        "weighted_with_misses": _weighted(false, n, pop),
        "exact": {
            "weighted": _weighted({**exact, "no_agent": 0}, n, pop),
            "weighted_with_misses": _weighted(exact, n, pop),
        },
    }


def accuracy() -> dict:
    """The contents of accuracy.json: a placeholder until the check has been merged."""
    if not ROWS.exists():
        return {"pending": True}
    with open(ROWS) as f:
        rows = list(csv.DictReader(f))
    with open(POPULATION) as f:
        table = list(csv.DictReader(f))
    pop = {r["group"]: int(r["statements"]) for r in table}
    drawn = {r["group"]: int(r["drawn"]) for r in table if r.get("drawn")}
    out = figures(rows, pop, drawn)
    if HEADLINES.exists():
        with open(HEADLINES) as f:
            out["headline"] = headline_figures(list(csv.DictReader(f)))
    return out


def write_jsonl(path, rows) -> None:
    with open(path, "w") as f:
        f.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in rows)


def cmd_sample() -> None:
    rows = score_articles()
    sample = draw(rows, excluded_texts())
    pack, key = packet(sample)
    LOCAL.mkdir(parents=True, exist_ok=True)
    write_jsonl(SAMPLE, [{**r, "group": g} for g in GROUPS for r in sample[g]])
    write_jsonl(PACKET, pack)
    write_jsonl(KEY, key)
    pop = population(rows)
    with open(POPULATION, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["group", "statements", "sampled"])
        w.writerows([g, pop[g], len(sample[g])] for g in GROUPS)
    print(f"counted sentences: {len(rows)}; packet items: {len(pack)} (seed {SEED})")
    for g in GROUPS:
        print(f"  {g}: {pop[g]} statements, {len(sample[g])} sampled")


def cmd_sample2() -> None:
    with open(SCORED) as f:
        old = [json.loads(line) for line in f]
    rows = score_articles(ROUND2 / "scored.jsonl")
    groups = changed_groups(old, rows)
    with open(SAMPLE) as f:
        checked = {norm(json.loads(line)["sentence"]) for line in f}
    sample = draw(rows, excluded_texts() | checked, SEED + 100, groups)
    pack, key = packet(sample, SEED + 100)
    write_jsonl(ROUND2 / "sample.jsonl", [{**r, "group": g} for g in GROUPS for r in sample[g]])
    write_jsonl(ROUND2 / "packet.jsonl", pack)
    write_jsonl(ROUND2 / "key.jsonl", key)
    pop = population(rows)
    with open(POPULATION) as f:
        before = {r["group"]: r["sampled"] for r in csv.DictReader(f)}
    with open(POPULATION, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["group", "statements", "sampled"])
        w.writerows([g, pop[g], len(sample[g]) if g in groups else before[g]] for g in GROUPS)
    print(f"counted sentences: {len(rows)}; changed groups: {groups}; items: {len(pack)}")
    for g in GROUPS:
        print(f"  {g}: {pop[g]} statements, {len(sample[g])} newly sampled")


def cmd_merge2() -> None:
    with open(ROUND2 / "key.jsonl") as f:
        key = [json.loads(line) for line in f]
    with open(ROUND2 / "annot.jsonl") as f:
        answers = [json.loads(line) for line in f]
    # Rows are taken from the scoring of the code that ships: rule fixes made after the draw
    # (D-131, and the shared joined-verb rule merged in D-135) moved a few sampled sentences
    # to another row, and a sentence no longer counted is left out.
    final = {r["sentence_id"]: r["groups"] for r in score_articles(ROUND2 / "merged.jsonl")}
    redone = {g for k in key for g in k["groups"]}
    at_draw = [k["groups"] for k in key]
    key = [{**k, "groups": final[k["sentence_id"]]} for k in key if k["sentence_id"] in final]
    new = merge(key, answers)
    pop = population(score_articles(ROUND2 / "merged.jsonl"))
    with open(POPULATION, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["group", "statements", "sampled", "drawn"])
        w.writerows(
            [g, pop[g], sum(1 for r in new if r["group"] == g), sum(g in k for k in at_draw)]
            for g in GROUPS
        )
    with open(ROWS) as f:
        kept = [r for r in csv.DictReader(f) if r["group"] not in redone]
    _write_rows(sorted(kept + new, key=lambda r: (GROUPS.index(r["group"]), r["sentence_id"])))


def cmd_sample_headlines() -> None:
    rows = score_headlines()
    sample = draw_headlines(rows, excluded_texts() | checked_texts())
    pack, key = packet({g: (sample if g == GROUPS[0] else []) for g in GROUPS}, SEED + 200)
    by_id = {r["sentence_id"]: r["groups"] for r in sample}
    key = [{**k, "groups": by_id[k["sentence_id"]]} for k in key]
    write_jsonl(
        HEADLINE_LOCAL / "packet.jsonl",
        [{"item": p["item"], "sentence": p["sentence"]} for p in pack],
    )
    write_jsonl(HEADLINE_LOCAL / "key.jsonl", key)
    print(f"counted headlines: {len(rows)}; sampled: {len(sample)} (seed {SEED + 200})")


def cmd_merge_headlines() -> None:
    with open(HEADLINE_LOCAL / "key.jsonl") as f:
        key = [json.loads(line) for line in f]
    with open(HEADLINE_LOCAL / "annot.jsonl") as f:
        answers = [json.loads(line) for line in f]
    _write_rows(merge(key, answers), HEADLINES)


def cmd_merge() -> None:
    with open(KEY) as f:
        key = [json.loads(line) for line in f]
    with open(ANSWERS) as f:
        answers = [json.loads(line) for line in f]
    _write_rows(merge(key, answers))


def _write_rows(rows: list[dict], path=ROWS) -> None:
    from common import db

    con = db.connect()
    toronto = {r["id"] for r in con.execute("SELECT id FROM articles WHERE is_toronto = 1")}
    for r in rows:
        r["toronto"] = "yes" if r["sentence_id"].split(":")[0] in toronto else "no"
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=[*[k for k in rows[0] if k != "toronto"], "toronto"])
        w.writeheader()
        w.writerows(rows)
    print(f"{len(rows)} statements written to {path.relative_to(config.ROOT)}")
    print("UPDATE_FIXTURE=1 pytest tests/test_extension_accuracy.py writes accuracy.json")


def cmd_report() -> None:
    a = accuracy()
    if a.get("pending"):
        raise SystemExit("not measured yet: eval/reports/extension_rows.csv is missing")
    print(
        f"sentences checked: {a['total']}, {a['toronto']} of them about Toronto"
        " (LLM annotator, not a human)"
    )
    for g in GROUPS:
        s = a["groups"][g]
        if not s["n"]:
            print(f"  {g}: no sentences to check")
            continue
        print(
            f"  {g}: {s['false']} of {s['n']} false (exact match: {s['exact_false']}),"
            f" 95% interval {s['lo']:.3f}-{s['hi']:.3f}"
        )
    w, v = a["weighted"], a["weighted_with_misses"]
    print(f"weighted, by what the wording claims: {w['value']:.3f} ({w['lo']}-{w['hi']}%)")
    print(f"weighted, counting misses: {v['value']:.3f} ({v['lo']}-{v['hi']}%)")
    e = a["exact"]
    print(
        f"exact match only: {e['weighted']['value']:.3f} and"
        f" {e['weighted_with_misses']['value']:.3f} counting misses"
    )
    h = a.get("headline")
    if h:
        print(
            f"headlines (own sample of {h['headlines']}): {h['false']} of {h['n']} tags false,"
            f" 95% interval {h['lo']:.3f}-{h['hi']:.3f}"
        )
    stop = w["value"] > STOP_CLAIMS or v["value"] > STOP_WITH_MISSES
    verdict = "STOP" if stop else "pass"
    print(f"stop rule (above {STOP_CLAIMS:.0%} or {STOP_WITH_MISSES:.0%}): {verdict}")


def main() -> None:
    ap = argparse.ArgumentParser()
    commands = {
        "sample": cmd_sample,
        "merge": cmd_merge,
        "report": cmd_report,
        "sample2": cmd_sample2,
        "merge2": cmd_merge2,
        "sample-headlines": cmd_sample_headlines,
        "merge-headlines": cmd_merge_headlines,
    }
    ap.add_argument("command", choices=list(commands))
    commands[ap.parse_args().command]()


if __name__ == "__main__":
    main()

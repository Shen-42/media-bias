"""The extension's page check on the study's articles (docs/designs/extension-newcomer.md 1a).

The extension keeps fewer sentences than the study (a party to the collision is required,
near misses and weapon attacks are dropped) and passes only those to the study's article
filter. This measures what that costs, with the extension's parser. Measurement only:
nothing is tuned on it.

    python -m eval.extension_pages   # writes eval/reports/extension_page_check.csv

Examples with article text are written under data/ (never committed).
"""

import csv
import random
import re
from collections import Counter

import spacy

from common import config, db
from eval.score import norm
from nlp import rules, score
from nlp.sentences import CANDIDATE_RE

SEED = 20261216
N_REJECTED = 500
SEED_2 = 20261217  # a second draw, after the sentence check was widened (D-115)
REPORT = config.ROOT / "eval" / "reports" / "extension_page_check.csv"
LOCAL = config.ROOT / "data" / "eval" / "extension_pages"


def page(nlp, a) -> str:
    return score.score_page(nlp, nlp, (a["title"] or "")[:500], (a["text"] or "")[:200_000])["page"]


def kept_texts(nlp, a) -> list[str]:
    """Sentences the extension keeps, whatever the page result."""
    title, text = (a["title"] or "")[:500], (a["text"] or "")[:200_000]
    return [
        d["text"]
        for d, sent, imp in score._scored(nlp, nlp, title, text, "en", recase=True)
        if score.is_party_sentence(sent, imp) and not score.is_near_miss(sent, imp)
    ]


def dev_recall(nlp, con) -> tuple[int, int, int, list[str]]:
    """Gold crash sentences in the dev set: how many the rules find, how many are still
    kept after the extension's sentence check and near-miss filter, and the IDs dropped."""
    with open(config.ROOT / "eval" / "dev_crash.csv") as f:
        gold = [g for g in csv.DictReader(f) if g["set"] == "crash" and g["sample"] == "random"]
    pos = [g["sentence_id"] for g in gold if norm(g["voice"]) is not None]
    marks = ",".join("?" * len(pos))
    text = dict(con.execute(f"SELECT id, text FROM sentences WHERE id IN ({marks})", pos))
    found = kept = 0
    dropped = []
    for i in pos:
        t = text[i]
        if not CANDIDATE_RE.search(t):
            continue
        sent = nlp(t)[:]
        if not rules.is_crash_sentence(sent)[0]:
            continue
        found += 1
        imp = rules.find_impact(sent)
        if score.is_party_sentence(sent, imp) and not score.is_near_miss(sent, imp):
            kept += 1
        else:
            dropped.append(i)
    return len(pos), found, kept, dropped


def main() -> None:
    con = db.connect()
    nlp = spacy.load(config.load()["models"]["spacy"]["fast"])
    arts = list(con.execute("SELECT id, title, text, is_crash, is_toronto FROM articles"))
    crash = [a for a in arts if a["is_crash"] == 1]
    rejected = [a for a in arts if a["is_crash"] == 0]
    sample = random.Random(SEED).sample(sorted(rejected, key=lambda a: a["id"]), N_REJECTED)

    LOCAL.mkdir(parents=True, exist_ok=True)
    rows, lines = [], []
    res = {a["id"]: page(nlp, a) for a in crash}
    rows += [(i, "study_crash", r) for i, r in res.items()]
    lost = [a for a in crash if res[a["id"]] != "report"]
    tor = [a for a in crash if a["is_toronto"] == 1]
    lost_tor = [a for a in tor if res[a["id"]] != "report"]
    lines.append(
        f"study crash articles: {len(crash)}; no report: {len(lost)} "
        f"({len(lost) / len(crash):.1%}) {dict(Counter(res[a['id']] for a in lost))}"
    )
    lines.append(
        f"  of which Toronto: {len(tor)}; no report: {len(lost_tor)} "
        f"({len(lost_tor) / len(tor):.1%})"
    )

    res_r = {a["id"]: page(nlp, a) for a in sample}
    rows += [(i, "study_rejected_sample", r) for i, r in res_r.items()]
    gained = [a for a in sample if res_r[a["id"]] == "report"]
    lines.append(
        f"rejected articles sampled: {len(sample)} (seed {SEED}); report: {len(gained)} "
        f"({len(gained) / len(sample):.1%}) {dict(Counter(res_r.values()))}"
    )

    first = {a["id"] for a in sample}
    rest = sorted((a for a in rejected if a["id"] not in first), key=lambda a: a["id"])
    sample_2 = random.Random(SEED_2).sample(rest, N_REJECTED)
    res_2 = {a["id"]: page(nlp, a) for a in sample_2}
    rows += [(i, "study_rejected_sample_2", r) for i, r in res_2.items()]
    gained_2 = [a for a in sample_2 if res_2[a["id"]] == "report"]
    lines.append(
        f"second rejected sample: {len(sample_2)} (seed {SEED_2}, none from the first); "
        f"report: {len(gained_2)} ({len(gained_2) / len(sample_2):.1%}) "
        f"{dict(Counter(res_2.values()))}"
    )

    # the "driver of" rule: rejected articles that get a report only because of it
    real = score.DRIVER_OF
    cand = [a for a in rejected if real.search(f"{a['title']} {a['text']}")]
    with_rule = {a["id"] for a in cand if page(nlp, a) == "report"}
    score.DRIVER_OF = re.compile(r"(?!x)x()")  # never matches
    without = {a["id"] for a in cand if page(nlp, a) == "report"}
    score.DRIVER_OF = real
    affected = sorted(with_rule - without)
    rows += [(i, "driver_of_rule", "report") for i in affected]
    lines.append(
        f'"driver of" rule: {len(rejected)} rejected articles, {len(cand)} contain '
        f'"driver of", {len(affected)} get a report only with the rule'
    )

    n, found, kept, dropped = dev_recall(nlp, con)
    lines.append(
        f"dev set: {n} gold crash sentences; rules find {found} ({found / n:.3f}); "
        f"kept after the sentence check and near-miss filter {kept} ({kept / n:.3f}); "
        f"dropped: {', '.join(dropped) or 'none'}"
    )

    with open(REPORT, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["article_id", "group", "page"])
        w.writerows(sorted(rows, key=lambda r: (r[1], r[0])))
    (LOCAL / "summary.txt").write_text("\n".join(lines) + "\n")
    print("\n".join(lines))

    # examples for the author, with text: local only
    by_id = {a["id"]: a for a in arts}
    with open(LOCAL / "examples.txt", "w") as f:
        for title, group in (
            ("STUDY CRASH ARTICLES WITH NO REPORT", [a["id"] for a in lost]),
            ("REJECTED ARTICLES THAT GET A REPORT", [a["id"] for a in gained]),
            ("SECOND REJECTED SAMPLE: REPORT", [a["id"] for a in gained_2]),
            ('REPORT ONLY BECAUSE OF THE "DRIVER OF" RULE', affected),
        ):
            f.write(f"\n===== {title} ({len(group)}) =====\n")
            for i in group:
                a = by_id[i]
                got = res.get(i) or res_r.get(i) or res_2.get(i) or "report"
                f.write(f"\n[{i}] {got} | {a['title']}\n")
                crash_s = [
                    r["text"]
                    for r in con.execute(
                        "SELECT text FROM sentences WHERE article_id=? AND is_crash=1", (i,)
                    )
                ]
                f.write("  study crash sentences:\n" + "".join(f"    - {t}\n" for t in crash_s[:6]))
                kept_s = kept_texts(nlp, a)
                f.write("  extension keeps:\n" + "".join(f"    - {t}\n" for t in kept_s[:6]))


if __name__ == "__main__":
    main()

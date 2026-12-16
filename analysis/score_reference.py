"""Reference rates and article-level distribution for the extension's sentence counts (D-106).

Uses `nlp.score.patterns`, so the pipeline and the extension share one definition.
Initial reports only. Body: canonical copies (wire deduped). Headlines: every outlet's
headline, not deduped, because each outlet writes its own. Rates are given for
non-quoted text (what the extension counts, newsroom + police-matched pooled) and for each text source separately.

Writes analysis/tables/score_reference.csv (sentence rates; the extension ships this file)
and analysis/tables/score_articles.csv (how often articles are fully flagged).
"""

import argparse

import pandas as pd

from analysis.aggregate import TABLES, load, rate_ci
from common import db
from nlp.score import PATTERNS, patterns

LABELS = ("voice", "driver_reference", "vru_as_actor", "accident_term", "hitter")
SOURCES = {
    "non_quoted": ["newsroom", "police_matched"],
    "newsroom": ["newsroom"],
    "police_matched": ["police_matched"],
    "quoted": ["quoted"],
}


def add_patterns(sents: pd.DataFrame) -> pd.DataFrame:
    # aggregate.load turns vru_as_actor / accident_term into 0/1 floats; map back to labels
    raw = sents.assign(
        vru_as_actor=sents["vru_as_actor"].map({1.0: "true", 0.0: "false"}),
        accident_term=sents["accident_term"].map({1.0: "true", 0.0: "false"}),
    )
    raw = raw.assign(hitter=raw["hitter"].fillna("") if "hitter" in raw else "")
    flags = raw.apply(lambda r: patterns({k: [r[k], ""] for k in LABELS}), axis=1)
    flags = pd.DataFrame(list(flags), index=sents.index).astype(float)
    return sents.drop(columns=["vru_as_actor", "accident_term"]).join(flags)


def units(sents: pd.DataFrame) -> dict[str, pd.DataFrame]:
    init = sents[sents["article_type"] == "initial"]
    return {
        "body": init[(init["part"] == "body") & (init["is_canonical"] == 1)],
        "headline": init[init["part"] == "headline"],
    }


def reference_rates(sents: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for part, df in units(sents).items():
        for source, keep in SOURCES.items():
            sub = df[df["text_source"].isin(keep)]
            for m in PATTERNS:
                est, lo, hi, n, n_art = rate_ci(sub, m)
                rows.append(
                    dict(
                        part=part,
                        text_source=source,
                        measure=m,
                        rate=est,
                        ci_lo=lo,
                        ci_hi=hi,
                        n_units=n,
                        n_articles=n_art,
                    )
                )
    return pd.DataFrame(rows)


def article_distribution(sents: pd.DataFrame) -> pd.DataFrame:
    """Per article k/n of `driver_not_agent`, body text, by text source."""
    rows = []
    body = units(sents)["body"]
    for source, keep in SOURCES.items():
        if source == "quoted":
            continue
        g = (
            body[body["text_source"].isin(keep)]
            .groupby("article_id")["driver_not_agent"]
            .agg(k="sum", n="count")
            .reset_index()
        )
        g["all_flagged"] = (g["k"] == g["n"]).astype(float)
        g["none_flagged"] = (g["k"] == 0).astype(float)
        g["n_le_2"] = (g["n"] <= 2).astype(float)
        for m in ("all_flagged", "none_flagged", "n_le_2"):
            est, lo, hi, _, n_art = rate_ci(g, m)
            rows.append(
                dict(
                    text_source=source,
                    measure=m,
                    rate=est,
                    ci_lo=lo,
                    ci_hi=hi,
                    n_articles=n_art,
                    median_n=g["n"].median(),
                )
            )
    return pd.DataFrame(rows)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=None)
    args = ap.parse_args()
    _, sents = load(db.connect(args.db))
    sents = add_patterns(sents)
    # `hitter = unclear` leaves k and n (codebook §3.2, D-109)
    sents = sents[sents["unclear"] == 0].drop(columns=["unclear"])
    TABLES.mkdir(parents=True, exist_ok=True)
    reference_rates(sents).round(4).to_csv(TABLES / "score_reference.csv", index=False)
    article_distribution(sents).round(4).to_csv(TABLES / "score_articles.csv", index=False)
    print(f"score reference: {len(sents)} crash sentences -> {TABLES}")


if __name__ == "__main__":
    main()

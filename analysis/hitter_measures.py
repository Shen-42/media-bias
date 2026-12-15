"""Who is shown hitting, measured two ways, for the comparisons in the write-up (D-109).

`vehicle_word`: `hitter = vehicle` (codebook §3.2).
`vehicle_broad`: a vehicle word, "it", or a car named by make or model ("the Volvo struck
him"). The makes and models are the fixed list below. It is used only here, never in the
labeling rules or the extension. A make that is not on the list is missed.

The list was written by hand: makes and models commonly sold in Canada, plus those seen in
the hitter phrases of the Toronto and comparison-city crash sentences. The table counts the
`other` hitter phrases the list does not match (`n_other_unmatched`). Those in the Toronto
and city sets were read, and none was a make.

Writes analysis/tables/hitter_measures.csv. Populations match the published tables
(analysis/aggregate.py, analysis/compare.py). Sentences whose hitter is `unclear` are left
out. French has no hitter yet.
"""

import argparse
import re

import pandas as pd

from analysis import compare
from analysis.aggregate import TABLES, common_window, in_window, load, rate_ci
from common import config, db

MAKES = (
    "toyota honda ford mercedes bmw audi kia hyundai nissan mazda volkswagen vw volvo tesla "
    "subaru dodge ram chevrolet chevy gmc lexus acura infiniti mitsubishi porsche lamborghini "
    "maserati ferrari cadillac buick chrysler pontiac lincoln jaguar fiat rivian saturn suzuki "
    "bentley genesis mini rover "
    "civic corolla camry mustang silverado escalade caravan crv cr-v rav4 rav tundra f-150 f150 "
    "atlas sienna accord elantra jetta sonata altima sentra rogue tacoma explorer escape charger "
    "challenger wrangler cherokee tiguan golf impreza outback forester optima sorento tucson "
    "urus edge prius"
).split()
MAKE_RE = re.compile(r"\b(?:" + "|".join(re.escape(m) for m in MAKES) + r")\b", re.I)
PHRASE_RE = re.compile(r"^'(.*)' is shown hitting$", re.S)
NO_AGENT = {"agentless_passive", "intransitive", "nominal"}
MEASURES = ("vehicle_word", "vehicle_broad", "driver", "driver_or_person", "v17_count")


def hitter_phrase(evidence: str | None) -> str:
    m = PHRASE_RE.match(evidence or "")
    return m.group(1) if m else ""


def is_it(phrase: str) -> bool:
    return bool(re.match(r"it\b", phrase, re.I))


def is_make(phrase: str) -> bool:
    return bool(MAKE_RE.search(phrase))


def add_measures(sents: pd.DataFrame) -> pd.DataFrame:
    """0/1 measure columns; needs `hitter`, `hitter_evidence` and the rule label columns."""
    s = sents[sents["hitter"].notna() & (sents["hitter"] != "unclear")].copy()
    phrase = s["hitter_evidence"].map(hitter_phrase)
    other = s["hitter"] == "other"
    s["hitter_it"] = (other & phrase.map(is_it)).astype(float)
    s["hitter_make"] = (other & ~phrase.map(is_it) & phrase.map(is_make)).astype(float)
    s["vehicle_word"] = (s["hitter"] == "vehicle").astype(float)
    s["vehicle_broad"] = s[["vehicle_word", "hitter_it", "hitter_make"]].max(axis=1)
    s["driver"] = (s["hitter"] == "driver").astype(float)
    s["driver_or_person"] = s["hitter"].isin(["driver", "person"]).astype(float)
    # the codebook v1.7 count (D-106) on the current labels, for the correction note
    s["v17_count"] = (
        s["voice"].isin(NO_AGENT) | (s["driver_reference"] == "vehicle") | (s["vru_as_actor"] == 1)
    ).astype(float)
    s["hitter_phrase"] = phrase
    return s


def frame(path: str | None) -> tuple[pd.DataFrame, pd.DataFrame]:
    con = db.connect(path)
    arts, sents = load(con)
    ev = pd.read_sql(
        "SELECT sentence_id AS id, evidence AS hitter_evidence FROM labels"
        " WHERE label = 'hitter' AND source = 'rule'",
        con,
    )
    return arts, add_measures(sents.merge(ev, on="id", how="left"))


def rows(comparison: str, groups: dict[str, pd.DataFrame]) -> list[dict]:
    out = []
    for group, df in groups.items():
        for m in MEASURES:
            rate, lo, hi, n, n_art = rate_ci(df, m)
            out.append(
                {
                    "comparison": comparison,
                    "group": group,
                    "measure": m,
                    "rate": rate,
                    "ci_lo": lo,
                    "ci_hi": hi,
                    "n_units": n,
                    "n_articles": n_art,
                    "n_it": int(df["hitter_it"].sum()),
                    "n_make": int(df["hitter_make"].sum()),
                    "n_other_unmatched": int(
                        ((df["hitter"] == "other") & (df["vehicle_broad"] == 0)).sum()
                    ),
                }
            )
    return out


def build(main_db: str | None, cities_db: str) -> pd.DataFrame:
    arts, s = frame(main_db)
    init = s[s["article_type"] == "initial"]
    canon = init[(init["part"] == "body") & (init["is_canonical"] == 1)]
    reporter = canon[canon["text_source"] != "quoted"]
    body_w = in_window(init[(init["part"] == "body") & (init["text_source"] != "quoted")],
                       common_window(arts))  # fmt: skip
    no_wire = body_w[~body_w["wire"]]
    fu = s[
        (s["part"] == "body")
        & (s["is_canonical"] == 1)
        & (s["text_source"] != "quoted")
        & s["article_type"].isin(["initial", "follow_up"])
    ]
    news = canon[canon["text_source"] == "newsroom"]
    out = rows("all_non_quoted", {"toronto": reporter})
    out += rows(
        "text_source",
        {k: canon[canon["text_source"] == k] for k in ("newsroom", "police_matched")},
    )
    out += rows(
        "newsroom_passive_with_agent", {"newsroom": news[news["voice"] == "passive_with_agent"]}
    )
    out += rows(
        "outlet_without_wire",
        {k: no_wire[no_wire["outlet"] == k] for k in ("citynews", "ctv", "global")},
    )
    out += rows("article_type", {k: fu[fu["article_type"] == k] for k in ("initial", "follow_up")})
    fatal = reporter["fatal"].astype(bool)
    out += rows("fatal", {"fatal": reporter[fatal], "non_fatal": reporter[~fatal]})
    outlets = config.load()["outlets"]

    def city(o):
        c = outlets.get(o, {})
        if c.get("group") != "city" or c.get("language", "en") != "en":
            return None
        return f"{c.get('city')}_en"

    _, cs = frame(cities_db)
    cs = compare.comparable(cs)
    cs = cs.assign(group=cs["outlet"].map(city)).dropna(subset=["group"])
    groups = {"toronto_en": compare.comparable(s)}
    groups.update({g: cs[cs["group"] == g] for g in sorted(cs["group"].unique())})
    out += rows("cities", groups)
    return pd.DataFrame(out)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--main", default=None)
    ap.add_argument("--cities", default="data/cities.sqlite")
    args = ap.parse_args()
    t = build(args.main, args.cities)
    TABLES.mkdir(parents=True, exist_ok=True)
    t.round(4).to_csv(TABLES / "hitter_measures.csv", index=False)
    print(t[t["measure"].isin(["vehicle_word", "vehicle_broad"])].round(3).to_string(index=False))


if __name__ == "__main__":
    main()

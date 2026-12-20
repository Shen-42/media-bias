"""Which KSI collisions got a CityNews report: one logistic regression (D-146 to D-149).

The unit is a pedestrian or cyclist KSI collision in the corpus window whose record has a first
street and a cross street. The outcome is at least one linked CityNews initial report, by the
link rule of analysis.ksi_link (D-95), which is not changed here. The sample, the terms, the
model and the reading rule were fixed before results (docs/designs/ksi-coverage-model.md).

Outputs (aggregates only):
  analysis/tables/ksi_coverage_model.csv          odds ratios with 95% bootstrap intervals
  analysis/tables/ksi_coverage_model_sample.csv   counts, settings and input hashes

    python -m analysis.ksi_model
    python -m analysis.ksi_model --age0-known   # sensitivity check (D-155): the _age0 pair
"""

import argparse
import sqlite3
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
import sklearn
from sklearn.exceptions import ConvergenceWarning
from sklearn.linear_model import LogisticRegression

from analysis.ksi_link import KSI, ROOT, collisions, crash_articles, link, street_pattern
from analysis.nbhd_income import OUT as INCOME
from analysis.nbhd_income import sha
from common import config

TABLES = ROOT / "analysis" / "tables"
OUTLET = "citynews"
YEARS = ["year_2024", "year_2025", "year_2026"]  # 2023 is the reference
YES_NO = ["fatal", "cyclist", "victim_under_18", "victim_65_plus", "evening", "overnight"]
TERMS = [*YES_NO, "income_log2", *YEARS]
N_BOOT = 2000
SEED = 0
MIN_CELL = 10  # a yes/no term with fewer covered or uncovered "yes" collisions is not read
PER_PARAMETER = 10  # covered collisions needed per parameter
MAX_ITER = 1000


def predictors(ksi: pd.DataFrame, age0_known: bool = False) -> pd.DataFrame:
    """One row per collision from the person rows: victim ages, hour and neighbourhood.

    A victim is a person whose road_user is pedestrian or cyclist. Age 0 and blank are unknown.
    With age0_known, age 0 is a real age (the sensitivity check, D-155); blank stays unknown."""
    k = ksi[["collision_id"]].copy()
    age = pd.to_numeric(ksi.invage, errors="coerce")
    known = (age >= 0) if age0_known else (age > 0)
    age = age.where(ksi.road_user.isin(["pedestrian", "cyclist"]) & known)
    k["age_known"] = age.notna()
    k["victim_under_18"] = age < 18
    k["victim_65_plus"] = age >= 65
    k["hour"] = pd.to_datetime(ksi.accdate, errors="coerce").dt.hour
    k["neighbourhood"] = ksi.neighbourhood.fillna("").astype(str).str.strip()
    return (
        k.groupby("collision_id")
        .agg(
            age_known=("age_known", "any"),
            victim_under_18=("victim_under_18", "any"),
            victim_65_plus=("victim_65_plus", "any"),
            hour=("hour", "first"),
            neighbourhood=("neighbourhood", "first"),
        )
        .reset_index()
    )


def _two_streets(row) -> bool:
    cross = street_pattern(row.st2) or street_pattern(row.st3)
    return street_pattern(row.st1) is not None and cross is not None


def frame(cols: pd.DataFrame, pred: pd.DataFrame, income: pd.DataFrame, covered_ids):
    """The fitted rows and the counts for the sample table.

    cols is the output of ksi_link.collisions. Rules, in order: two usable street names, a
    known victim age, a neighbourhood with an income. Every collision in cols has a clock
    time: one whose accdate cannot be read has no date and is outside the window."""
    df = cols.merge(pred, on="collision_id", how="left")
    df["covered"] = df.collision_id.isin(set(covered_ids))
    counts = {"n_window": len(df), "covered_window": int(df.covered.sum())}
    keep = df.apply(_two_streets, axis=1).astype(bool)
    counts["left_out_streets"] = int((~keep).sum())
    df = df[keep]
    keep = df.age_known.eq(True)
    counts["left_out_age"] = int((~keep).sum())
    df = df[keep]
    inc = income.set_index("name").median_household_income_2020
    df = df.assign(income=df.neighbourhood.map(inc))
    keep = df.income.notna()
    counts["left_out_neighbourhood"] = int((~keep).sum())
    df = df[keep].reset_index(drop=True)
    counts |= {"n_fitted": len(df), "covered_fitted": int(df.covered.sum())}
    return df, counts


def design(df: pd.DataFrame) -> pd.DataFrame:
    """The model columns, in TERMS order. Reference: a serious-injury pedestrian collision in
    2023, 06:00 to 17:59, no victim known to be under 18 or 65 or over, at the mean log income."""
    log_income = np.log2(df.income.astype(float))
    x = pd.DataFrame(
        {
            "fatal": df.fatal,
            "cyclist": ~df.ped,  # a collision with a pedestrian counts as pedestrian
            "victim_under_18": df.victim_under_18,
            "victim_65_plus": df.victim_65_plus,
            "evening": df.hour >= 18,
            "overnight": df.hour < 6,
            "income_log2": log_income - log_income.mean(),
        }
    )
    for y in YEARS:
        x[y] = df.date.dt.year == int(y[-4:])
    return x[TERMS].astype(float)


def fit(X: np.ndarray, y: np.ndarray) -> tuple[np.ndarray, bool]:
    """Coefficients with the intercept last, and whether the fit converged. No penalty."""
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", ConvergenceWarning)
        m = LogisticRegression(C=np.inf, solver="lbfgs", max_iter=MAX_ITER, tol=1e-8).fit(X, y)
    return np.append(m.coef_[0], m.intercept_[0]), bool(m.n_iter_[0] < MAX_ITER)


def resample(groups, rng) -> np.ndarray:
    """Row positions for one draw of whole groups with replacement."""
    codes, uniq = pd.factorize(np.asarray(groups))
    rows = [np.flatnonzero(codes == g) for g in range(len(uniq))]
    return np.concatenate([rows[g] for g in rng.integers(0, len(uniq), len(uniq))])


def bootstrap(X: pd.DataFrame, y, groups, n: int = N_BOOT, seed: int = SEED):
    """Refit on n resamples of whole groups (neighbourhoods).

    Returns the n by (terms + 1) coefficients, the number of fits that did not converge, and
    per 0/1 term the number of resamples whose "yes" side had no covered or no uncovered row."""
    rng = np.random.default_rng(seed)
    xs, ys = X.to_numpy(float), np.asarray(y, bool)
    dummies = [c for c in X.columns if set(np.unique(X[c])) <= {0.0, 1.0}]
    coefs = np.full((n, xs.shape[1] + 1), np.nan)
    unestimable = dict.fromkeys(dummies, 0)
    not_converged = 0
    for b in range(n):
        idx = resample(groups, rng)
        xb, yb = xs[idx], ys[idx]
        for c in dummies:
            yes = yb[xb[:, X.columns.get_loc(c)] == 1]
            unestimable[c] += int(yes.sum() == 0 or (~yes).sum() == 0)
        if yb.all() or not yb.any():  # one class only: nothing to fit
            not_converged += 1
            continue
        coefs[b], ok = fit(xb, yb)
        not_converged += int(not ok)
    return coefs, not_converged, unestimable


def table(X: pd.DataFrame, y, coef: np.ndarray, boot: np.ndarray, unestimable: dict):
    """One row per term and the intercept: odds ratio, 95% interval and how it is read."""
    y = np.asarray(y, bool)
    if len(X.columns) > int(y.sum()) // PER_PARAMETER:
        raise ValueError(f"{len(X.columns)} parameters need more than {int(y.sum())} covered")
    lo, hi = np.exp(np.nanpercentile(boot, [2.5, 97.5], axis=0))
    rows = []
    for j, term in enumerate([*X.columns, "intercept"]):
        row = {"term": term, "n_yes": None, "covered_yes": None}
        row |= {"odds_ratio": float(np.exp(coef[j])), "ci_lo": lo[j], "ci_hi": hi[j]}
        row |= {"sparse": False, "reading": "not_read", "n_unestimable": unestimable.get(term)}
        if term in unestimable:  # a 0/1 term
            yes = X[term].to_numpy() == 1
            row |= {"n_yes": int(yes.sum()), "covered_yes": int(y[yes].sum())}
            row["sparse"] = min(row["covered_yes"], row["n_yes"] - row["covered_yes"]) < MIN_CELL
        if term in YES_NO or term == "income_log2":
            excludes = row["ci_lo"] > 1 or row["ci_hi"] < 1
            row["reading"] = (
                "sparse" if row["sparse"] else ("excludes_1" if excludes else "includes_1")
            )
        rows.append(row)
    out = pd.DataFrame(rows)
    return out.astype({"n_yes": "Int64", "covered_yes": "Int64", "n_unestimable": "Int64"})


def sample_row(counts: dict, n_boot: int, not_converged: int, hashes: dict) -> pd.DataFrame:
    row = counts | {"parameters": len(TERMS), "resamples": n_boot, "not_converged": not_converged}
    return pd.DataFrame([row | {"sklearn_version": sklearn.__version__} | hashes])


def outputs(out: Path, age0_known: bool) -> tuple[Path, Path]:
    """The table and sample paths: the main pair, or the _age0 pair for the sensitivity check."""
    stem = "ksi_coverage_model_age0" if age0_known else "ksi_coverage_model"
    return out / f"{stem}.csv", out / f"{stem}_sample.csv"


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--age0-known", action="store_true", help="read a victim age of 0 as real")
    ap.add_argument("--out", default=str(TABLES), help="directory to write the two tables to")
    args = ap.parse_args(argv)
    table_path, sample_path = outputs(Path(args.out), args.age0_known)
    ksi = pd.read_csv(KSI, low_memory=False)
    cols = collisions(ksi)
    db_path = config.ROOT / config.load()["corpus"]["db"]
    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)  # read-only; must exist
    arts = crash_articles(con)
    outlet = dict(con.execute("SELECT id, outlet FROM articles").fetchall())
    con.close()
    linked = link(arts, cols)
    covered = linked[linked.article_id.map(outlet) == OUTLET].collision_id
    income = pd.read_csv(INCOME)
    pred = predictors(ksi, args.age0_known)
    unknown = set(cols.merge(pred, on="collision_id").neighbourhood) - set(income.name) - {""}
    if unknown:
        print("KSI neighbourhood names with no income row:", sorted(unknown))
    df, counts = frame(cols, pred, income, covered)
    X, y = design(df), df.covered.to_numpy()
    coef, ok = fit(X.to_numpy(), y)
    if not ok:
        raise SystemExit("the fit on the real rows did not converge")
    boot, not_converged, unestimable = bootstrap(X, y, df.neighbourhood)
    t = table(X, y, coef, boot, unestimable)
    s = sample_row(
        counts, N_BOOT, not_converged, {"ksi_sha256": sha(KSI), "nbhd_income_sha256": sha(INCOME)}
    )
    t.to_csv(table_path, index=False)
    s.to_csv(sample_path, index=False)
    print(s.T.to_string(header=False))
    print(t.round(3).to_string(index=False))


if __name__ == "__main__":
    main()

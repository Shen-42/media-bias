"""KSI coverage model on synthetic DataFrames (no corpus, no KSI file)."""

import numpy as np
import pandas as pd
import pytest

from analysis import ksi_model as km
from analysis.ksi_link import collisions


def _person(cid, road_user="pedestrian", age=30, when="2024-05-01T10:00:00", nb="Annex", **kw):
    row = {
        "collision_id": cid,
        "accdate": when,
        "stname1": "BATHURST ST",
        "stname2": "BLOOR ST W",
        "stname3": None,
        "road_user": road_user,
        "pedestrian": road_user == "pedestrian",
        "cyclist": road_user == "cyclist",
        "injury": "Major",
        "acclass": "Non-Fatal Injury",
        "invage": age,
        "neighbourhood": nb,
    }
    return row | kw


def _pred(rows):
    return km.predictors(pd.DataFrame(rows)).set_index("collision_id")


def test_age_zero_and_blank_are_unknown_and_a_driver_is_not_a_victim():
    p = _pred(
        [
            _person("zero", age=0),
            _person("blank", age=None),
            _person("driver_only_age", age=None),
            _person("driver_only_age", road_user="driver", age=70),
            _person("known", age=40),
        ]
    )
    assert p.age_known.to_dict() == {
        "zero": False,
        "blank": False,
        "driver_only_age": False,
        "known": True,
    }
    assert not p.loc["driver_only_age", "victim_65_plus"]


@pytest.mark.parametrize(
    ("age", "under_18", "over_65"),
    [
        (1, True, False),
        (17, True, False),
        (18, False, False),
        (64, False, False),
        (65, False, True),
    ],
)
def test_age_cuts(age, under_18, over_65):
    p = _pred([_person("c", age=age)])
    assert (p.victim_under_18["c"], p.victim_65_plus["c"]) == (under_18, over_65)


def test_two_victims_set_both_age_terms_and_a_known_age_beats_an_unknown_one():
    p = _pred(
        [_person("c", age=10), _person("c", age=70), _person("d", age=0), _person("d", age=8)]
    )
    assert p.victim_under_18["c"] and p.victim_65_plus["c"]
    assert p.age_known["d"] and p.victim_under_18["d"]


def _fitted(rows, covered=(), income=None):
    ksi = pd.DataFrame(rows)
    if income is None:
        income = pd.DataFrame(
            {"name": ["Annex", "Rexdale"], "median_household_income_2020": [80000, 40000]}
        )
    return km.frame(collisions(ksi), km.predictors(ksi), income, covered)


@pytest.mark.parametrize(
    ("clock", "evening", "overnight"),
    [
        ("05:59", False, True),
        ("06:00", False, False),
        ("17:59", False, False),
        ("18:00", True, False),
        ("23:59", True, False),
        ("00:00", False, True),
    ],
)
def test_hour_bands(clock, evening, overnight):
    df, _ = _fitted([_person("c", when=f"2024-05-01T{clock}:00")])
    x = km.design(df)
    assert (bool(x.evening[0]), bool(x.overnight[0])) == (evening, overnight)


def test_age_zero_is_a_real_age_only_with_the_flag():
    rows = [
        _person("zero", age=0),
        _person("blank", age=None),
        _person("driver_zero", age=None),
        _person("driver_zero", road_user="driver", age=0),
        _person("mixed", age=0),
        _person("mixed", age=70),
        _person("negative", age=-1),
    ]
    with_flag = km.predictors(pd.DataFrame(rows), age0_known=True).set_index("collision_id")
    assert with_flag.age_known.to_dict() == {
        "zero": True,
        "blank": False,
        "driver_zero": False,  # a driver aged 0 is still no victim age
        "mixed": True,
        "negative": False,  # only 0 changes; a negative age stays unknown
    }
    assert with_flag.victim_under_18["zero"] and not with_flag.victim_65_plus["zero"]
    assert with_flag.victim_under_18["mixed"] and with_flag.victim_65_plus["mixed"]
    default = _pred(rows)
    assert not default.age_known["zero"] and not default.victim_under_18["zero"]
    assert default.victim_65_plus["mixed"] and not default.victim_under_18["mixed"]


def test_frame_keeps_an_age_zero_collision_only_with_the_flag():
    rows = [_person("ok"), _person("zero", age=0), _person("blank", age=None)]
    ksi = pd.DataFrame(rows)
    income = pd.DataFrame({"name": ["Annex"], "median_household_income_2020": [90000]})
    kept = {}
    for flag in (False, True):
        pred = km.predictors(ksi, age0_known=flag)
        df, counts = km.frame(collisions(ksi), pred, income, [])
        kept[flag] = (sorted(df.collision_id), counts["left_out_age"])
    assert kept == {False: (["ok"], 2), True: (["ok", "zero"], 1)}


def test_outputs_main_pair_by_default_and_age0_pair_with_the_flag(tmp_path):
    assert [p.name for p in km.outputs(tmp_path, False)] == [
        "ksi_coverage_model.csv",
        "ksi_coverage_model_sample.csv",
    ]
    assert [p.name for p in km.outputs(tmp_path, True)] == [
        "ksi_coverage_model_age0.csv",
        "ksi_coverage_model_age0_sample.csv",
    ]


class _Stop(Exception):
    pass


@pytest.mark.parametrize("flag", [False, True])
def test_main_passes_the_flag_to_the_predictors_and_to_the_output_paths(
    flag, tmp_path, monkeypatch
):
    """main() runs on synthetic inputs up to frame(), which records what it was given."""
    import sqlite3
    from types import SimpleNamespace

    ksi = tmp_path / "ksi.csv"
    pd.DataFrame([_person("zero", age=0), _person("known", age=40)]).to_csv(ksi, index=False)
    income = tmp_path / "income.csv"
    pd.DataFrame({"name": ["Annex"], "median_household_income_2020": [90000]}).to_csv(
        income, index=False
    )
    con = sqlite3.connect(tmp_path / "c.sqlite")
    con.execute("CREATE TABLE articles (id TEXT, outlet TEXT)")
    con.close()
    seen = {}

    def frame(cols, pred, income, covered):
        seen["age_known"] = pred.set_index("collision_id").age_known.to_dict()
        raise _Stop

    def outputs(out, age0_known):
        seen["outputs"] = (out, age0_known)
        return km_outputs(out, age0_known)

    km_outputs = km.outputs
    monkeypatch.setattr(km, "KSI", ksi)
    monkeypatch.setattr(km, "INCOME", income)
    cfg = SimpleNamespace(ROOT=tmp_path, load=lambda: {"corpus": {"db": "c.sqlite"}})
    monkeypatch.setattr(km, "config", cfg)
    monkeypatch.setattr(km, "crash_articles", lambda con: pd.DataFrame())
    empty = pd.DataFrame({"article_id": [], "collision_id": []})
    monkeypatch.setattr(km, "link", lambda arts, cols: empty)
    monkeypatch.setattr(km, "frame", frame)
    monkeypatch.setattr(km, "outputs", outputs)
    with pytest.raises(_Stop):
        km.main(["--age0-known"] if flag else [])
    assert seen["age_known"] == {"zero": flag, "known": True}
    assert seen["outputs"] == (km.TABLES, flag)  # the default --out is the tables directory


def test_frame_leaves_out_and_counts_each_kind_of_record():
    rows = [
        _person("ok"),
        _person("no_street", stname1=None),
        _person("one_street", stname2=None),
        _person("age_unknown", age=0),
        _person("blank_nb", nb=None),
        _person("unmatched_nb", nb="Nowhere"),
    ]
    df, counts = _fitted(rows, covered=["ok", "one_street"])
    assert counts == {
        "n_window": 6,
        "covered_window": 2,
        "left_out_streets": 2,
        "left_out_age": 1,
        "left_out_neighbourhood": 2,
        "n_fitted": 1,
        "covered_fitted": 1,
    }
    assert list(df.collision_id) == ["ok"]


def test_design_columns():
    rows = [
        _person("ped_2023", when="2023-03-01T10:00:00", nb="Rexdale"),
        _person("both_2024", when="2024-03-01T10:00:00"),
        _person("both_2024", road_user="cyclist"),
        _person("cyc_2026", road_user="cyclist", when="2026-03-01T10:00:00", injury="Fatal"),
    ]
    df, _ = _fitted(rows)
    x = km.design(df).set_index(df.collision_id)
    assert list(x.columns) == km.TERMS
    # a collision with a pedestrian and a cyclist counts as pedestrian
    assert x.cyclist.to_dict() == {"both_2024": 0.0, "cyc_2026": 1.0, "ped_2023": 0.0}
    assert x.fatal["cyc_2026"] == 1.0
    assert x.loc["both_2024", km.YEARS].tolist() == [1.0, 0.0, 0.0]
    assert x.loc["ped_2023", km.YEARS].tolist() == [0.0, 0.0, 0.0]
    assert abs(x.income_log2.mean()) < 1e-12
    # income doubles from Rexdale (40,000) to the Annex (80,000)
    assert x.income_log2["both_2024"] - x.income_log2["ped_2023"] == pytest.approx(1.0)


def _simulated(n=1500, groups=60, seed=1):
    """Coverage with a true odds ratio of 3 for `strong` and 1 for `none`."""
    rng = np.random.default_rng(seed)
    X = pd.DataFrame({"strong": rng.integers(0, 2, n), "none": rng.integers(0, 2, n)}).astype(float)
    p = 1 / (1 + np.exp(-(-1.5 + np.log(3) * X.strong)))
    return X, rng.random(n) < p, rng.integers(0, groups, n)


def test_fit_and_bootstrap_recover_a_known_odds_ratio():
    X, y, g = _simulated()
    coef, ok = km.fit(X.to_numpy(), y)
    assert ok and np.exp(coef[0]) == pytest.approx(3, rel=0.25)
    boot, not_converged, unestimable = km.bootstrap(X, y, g, n=200, seed=0)
    lo, hi = np.exp(np.percentile(boot, [2.5, 97.5], axis=0))
    assert lo[0] > 1 and lo[0] < 3 < hi[0]  # holds for this seed
    assert lo[1] < 1 < hi[1]
    assert not_converged == 0 and unestimable == {"strong": 0, "none": 0}
    again, _, _ = km.bootstrap(X, y, g, n=200, seed=0)
    assert np.array_equal(boot, again)


def test_resample_draws_whole_groups():
    groups = np.array(["a", "a", "b", "c", "c", "c"])
    idx = km.resample(groups, np.random.default_rng(3))
    counts = pd.Series(groups[idx]).value_counts()
    sizes = {"a": 2, "b": 1, "c": 3}
    assert all(counts[g] % sizes[g] == 0 for g in counts.index)
    # every member of a drawn group comes with it
    assert all((np.bincount(idx, minlength=6)[groups == g]).std() == 0 for g in sizes)


def test_bootstrap_counts_resamples_that_cannot_estimate_a_term():
    X, y, g = _simulated(n=300, groups=30)
    X["rare"] = 0.0
    X.loc[:2, "rare"] = 1.0  # three "yes" rows, all uncovered
    y[:3] = False
    _, _, unestimable = km.bootstrap(X, y, g, n=50, seed=0)
    assert unestimable["rare"] == 50


def _table(lo, hi, covered_yes=40):
    """A table for one yes/no term whose bootstrap interval is (lo, hi)."""
    n = 400
    X = pd.DataFrame(0.0, index=range(n), columns=km.TERMS)
    X.loc[:99, "fatal"] = 1.0
    X["income_log2"] = np.linspace(-1, 1, n)
    y = np.zeros(n, bool)
    y[:covered_yes] = True
    y[100:220] = True
    boot = np.zeros((100, len(km.TERMS) + 1))
    boot[:, 0] = np.linspace(np.log(lo), np.log(hi), 100)
    boot[:, 6] = np.linspace(np.log(0.5), np.log(2), 100)
    unestimable = dict.fromkeys([*km.YES_NO, *km.YEARS], 0)
    return km.table(X, y, np.zeros(len(km.TERMS) + 1), boot, unestimable).set_index("term")


def test_table_reading_for_each_case():
    t = _table(1.5, 4.0)
    assert t.reading["fatal"] == "excludes_1" and not t["sparse"]["fatal"]
    assert (t.n_yes["fatal"], t.covered_yes["fatal"]) == (100, 40)
    assert _table(0.2, 0.8).reading["fatal"] == "excludes_1"
    assert _table(0.7, 2.0).reading["fatal"] == "includes_1"
    assert t.reading["income_log2"] == "includes_1" and pd.isna(t.n_yes["income_log2"])
    assert set(t.reading[km.YEARS]) == {"not_read"} and t.reading["intercept"] == "not_read"
    assert t.reading["cyclist"] == "sparse"  # no "yes" row at all


def test_a_term_with_few_covered_or_few_uncovered_yes_rows_is_sparse():
    assert _table(1.5, 4.0, covered_yes=9).reading["fatal"] == "sparse"  # 9 covered
    assert _table(1.5, 4.0, covered_yes=91).reading["fatal"] == "sparse"  # 9 uncovered
    assert _table(1.5, 4.0, covered_yes=10).reading["fatal"] == "excludes_1"


def test_table_stops_when_the_covered_count_cannot_support_the_terms():
    X = pd.DataFrame(0.0, index=range(200), columns=km.TERMS)
    y = np.zeros(200, bool)
    y[:99] = True  # 99 covered allow 9 parameters, and the model has 10
    with pytest.raises(ValueError, match="parameters"):
        km.table(X, y, np.zeros(11), np.zeros((10, 11)), {})


def test_only_the_named_outlet_counts_as_covered():
    linked = pd.DataFrame({"article_id": ["a1", "a2"], "collision_id": ["c1", "c2"]})
    outlet = {"a1": "citynews", "a2": "global"}
    assert list(linked[linked.article_id.map(outlet) == km.OUTLET].collision_id) == ["c1"]

"""Narrow and broad "vehicle shown hitting" measures (analysis/hitter_measures.py, D-109)."""

import pandas as pd
import pytest

from analysis.hitter_measures import add_measures, hitter_phrase, is_it, is_make


def ev(phrase: str) -> str:
    return f"'{phrase}' is shown hitting"


def test_phrase_is_read_from_the_rule_evidence():
    assert hitter_phrase(ev("a white Honda Civic")) == "a white Honda Civic"
    assert hitter_phrase("no hitter in the grammar (voice nominal)") == ""
    assert hitter_phrase(None) == ""


@pytest.mark.parametrize("phrase", ["the Volvo", "a white Honda Civic", "a Dodge Caravan"])
def test_makes_and_models_match(phrase):
    assert is_make(phrase)


@pytest.mark.parametrize("phrase", ["a train", "a falling light pole", "the bicycle", "debris"])
def test_other_objects_do_not_match(phrase):
    assert not is_make(phrase)


def test_it_matches_only_as_the_first_word():
    assert is_it("it") and is_it("It travelling forward")
    assert not is_it("item") and not is_it("the pole")


def frame() -> pd.DataFrame:
    rows = [
        ("vehicle", ev("a car"), "active", "vehicle"),
        ("other", ev("it"), "active", "absent"),
        ("other", ev("the Volvo"), "active", "absent"),
        ("other", ev("a train"), "active", "absent"),
        ("driver", ev("the driver"), "active", "person"),
        ("person", ev("a man"), "active", "person"),
        ("none", "no hitter in the grammar (voice nominal)", "nominal", "absent"),
        ("unclear", "hitter slot, but no hitter found", "active", "absent"),
    ]
    df = pd.DataFrame(rows, columns=["hitter", "hitter_evidence", "voice", "driver_reference"])
    return df.assign(vru_as_actor=0.0)


def test_narrow_and_broad_measures():
    m = add_measures(frame())
    assert len(m) == 7  # unclear is left out
    assert m["vehicle_word"].sum() == 1
    assert m["vehicle_broad"].sum() == 3  # car, it, the Volvo; not the train
    assert m["driver"].sum() == 1 and m["driver_or_person"].sum() == 2


def test_v17_count_treats_it_and_makes_as_a_driver():
    # the error the correction fixes: only the car and the nominal sentence were counted
    m = add_measures(frame())
    assert m["v17_count"].sum() == 2

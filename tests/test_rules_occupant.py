"""Occupant cues in the article filter (codebook 3.3, D-117). Every sentence is made up.

A cue such as "driver of" or "his car" says the person struck may have been in a vehicle.
It does not count when it sits in the phrase for the one hitting.
"""

import pytest
import spacy

from collect.crash import is_crash_article, road_users
from nlp import rules


@pytest.fixture(scope="module")
def nlp():
    return spacy.load("en_core_web_sm")


def cue(nlp, text):
    return rules.occupant_cue(next(nlp(text).sents))[0]


@pytest.mark.parametrize(
    "text",
    [
        "A man was struck by the driver of a pickup truck.",
        "The driver of a pickup truck struck a man.",
        "A man struck her with his car.",
        "The man behind the wheel struck a woman.",
        "The driver of the car that hit the boy stayed at the scene.",
        "There was one occupant of the pickup truck that struck the woman.",
        "A woman was struck from behind by a passenger car.",
        "A motorcyclist struck a man who was crossing the road.",
        "A man was struck by another car.",  # "another car" is not "her car"
        "A man was struck on Main Street.",
    ],
)
def test_cue_for_the_one_hitting_does_not_count(nlp, text):
    assert cue(nlp, text) is False


@pytest.mark.parametrize(
    "text",
    [
        "The driver of a car and his passenger were hit by a truck.",
        "A truck struck the driver of a pickup who had stopped on the shoulder.",
        "The driver of the vehicle that was struck was taken to hospital.",
        "A motorcyclist was struck by a car.",
        "A woman was a passenger in the car at the time of the collision.",
        "A man was struck as he got out of his car.",
        # no cue word for the struck side, but the party struck is a person's vehicle
        "A man has died after his vehicle was struck by the driver of a stolen Audi.",
        "The driver of a pickup struck her SUV.",
    ],
)
def test_cue_for_the_one_struck_counts(nlp, text):
    assert cue(nlp, text) is True


def test_filter_uses_the_cue_decision():
    sents = ["A man was struck by the driver of a pickup truck."]
    assert is_crash_article(sents, "Man struck", "truck", occupant=False)
    assert not is_crash_article(sents, "Man struck", "truck", occupant=True)
    # without a decision from the rules the filter reads the text, as it does for French
    assert not is_crash_article(sents, "Man struck", "truck")
    # a pedestrian or cyclist word passes whatever the cue
    assert is_crash_article(["A pedestrian and a passenger were hit."], "t", "car", occupant=True)


def test_road_users_uses_the_cue_decision():
    text = "A man was struck by the driver of a pickup truck."
    assert "pedestrian" in road_users(text, "", occupant=False)
    assert "pedestrian" not in road_users(text, "", occupant=True)
    assert "pedestrian" not in road_users(text, "")

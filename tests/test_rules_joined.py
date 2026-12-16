"""Verbs joined to the impact verb: "struck and killed a pedestrian" (D-116).

Both parsers hang the struck party, or the by-phrase, on the last joined verb. Every
sentence here is made up.
"""

import pytest
import spacy

from nlp import rules


@pytest.fixture(scope="module")
def nlp():
    return spacy.load("en_core_web_sm")


def s(nlp, text):
    return next(nlp(text).sents)


@pytest.mark.parametrize(
    ("text", "hitter", "driver_reference"),
    [
        ("A driver struck and killed a pedestrian.", "driver", "person"),
        ("An SUV struck and killed a cyclist.", "vehicle", "vehicle"),
        ("A man hit and seriously injured a woman on Queen Street.", "person", "person"),
        ("He struck and dragged a cyclist for a block.", "person", "person"),
        ("A truck struck, dragged and killed a pedestrian.", "vehicle", "vehicle"),
        ("The driver ran over and killed a man.", "driver", "person"),
        ("A car struck and knocked down a woman.", "vehicle", "vehicle"),
        ("A van hit a pole and injured two people.", "vehicle", "vehicle"),
    ],
)
def test_active_with_the_struck_party_on_a_joined_verb(nlp, text, hitter, driver_reference):
    sent = s(nlp, text)
    assert rules.voice(sent)[0] == "active"
    assert rules.hitter(sent)[0] == hitter
    assert rules.driver_reference(sent)[0] == driver_reference


def test_the_struck_party_joins_the_impact_clause(nlp):
    sent = s(nlp, "A driver struck and killed a pedestrian on Main Street.")
    assert "pedestrian" in [t.text for t in rules.find_impact(sent).tokens]


@pytest.mark.parametrize(
    ("text", "hitter"),
    [
        ("A pedestrian was struck and dragged by a pickup truck.", "vehicle"),
        ("A cyclist was hit and seriously injured by a driver.", "driver"),
        ("A man was hit, thrown and pinned by an SUV.", "vehicle"),
    ],
)
def test_passive_with_the_by_phrase_on_a_joined_verb(nlp, text, hitter):
    sent = s(nlp, text)
    assert rules.voice(sent)[0] == "passive_with_agent"
    assert rules.hitter(sent)[0] == hitter


@pytest.mark.parametrize(
    "text",
    ["A man was struck and killed.", "A woman was struck, dragged and killed on Bloor."],
)
def test_passive_without_a_by_phrase_stays_agentless(nlp, text):
    sent = s(nlp, text)
    assert rules.voice(sent)[0] == "agentless_passive"
    assert rules.hitter(sent)[0] == "none"


def test_a_joined_verb_that_is_not_about_harm_adds_no_struck_party(nlp):
    # "replace them" is not part of a collision
    sent = s(nlp, "Lawyers asked the court to strike down parts of the law and replace them.")
    assert rules.voice(sent)[0] != "active"


def test_a_joined_verb_with_its_own_subject_adds_no_struck_party(nlp):
    sent = s(nlp, "A truck struck a pole and a falling wire injured a cyclist.")
    assert rules.voice(sent)[0] == "intransitive"
    assert rules.hitter(sent)[0] == "none"


@pytest.mark.parametrize(
    "text",
    [
        "A truck struck and killed a deer on Highway 7.",
        "A car struck and knocked down a pole on Main Street.",
        "A car struck and killed Maria Lopez on Main Street.",
        "A truck struck and killed a man on Highway 7.",
    ],
)
def test_a_joined_verb_never_removes_a_crash_sentence(nlp, text):
    # The struck party on a joined verb is read for the hitter and the voice only. The
    # separate-collision rule (D-69) sees the impact verb's own objects, as it did before
    # D-116, so the first two stay crash sentences: a known limit (D-118).
    assert rules.is_crash_sentence(s(nlp, text))[0]


def test_one_verb_and_an_object_is_still_a_separate_collision(nlp):
    assert not rules.is_crash_sentence(s(nlp, "A truck struck a pole on Highway 7."))[0]

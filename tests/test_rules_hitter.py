"""Codebook v1.8: by-agent of a coordinated passive, "semi" and "U-Haul", and `hitter` (§3.2)."""

import pytest
import spacy

from nlp import rules


@pytest.fixture(scope="module")
def nlp():
    return spacy.load("en_core_web_sm")


def s(nlp, text):
    return next(nlp(text).sents)


# --- by-agent passed back from a bare passive conjunct ("struck and killed by X") ---------


def test_conjunct_by_agent_vehicle(nlp):
    sent = s(nlp, "A woman has been struck and killed by a TTC bus.")
    assert rules.voice(sent)[0] == "passive_with_agent"
    assert rules.driver_reference(sent)[0] == "vehicle"
    assert rules.hitter(sent)[0] == "vehicle"


def test_conjunct_by_agent_driver(nlp):
    sent = s(nlp, "A cyclist was struck and killed by a driver in Scarborough.")
    assert rules.voice(sent)[0] == "passive_with_agent"
    assert rules.driver_reference(sent)[0] == "person"
    assert rules.hitter(sent)[0] == "driver"


def test_conjunct_without_agent_stays_agentless(nlp):
    sent = s(nlp, "A woman has been struck and killed in Scarborough.")
    assert rules.voice(sent)[0] == "agentless_passive"
    assert rules.hitter(sent)[0] == "none"


def test_conjunct_with_its_own_subject_is_not_borrowed(nlp):
    # the second verb has its own subject, so its by-phrase is not the impact verb's agent
    sent = s(nlp, "A cyclist was struck on Bloor and the driver was arrested by police.")
    assert rules._agent(rules.find_impact(sent).verb) is None
    assert rules.voice(sent)[0] == "agentless_passive"


# --- vehicle words: "semi" and "U-Haul" ----------------------------------------------------


@pytest.mark.parametrize(
    "text",
    [
        "A pedestrian was struck by a semi on Highway 401.",
        "A cyclist was hit by a semi-truck in Etobicoke.",
        "A cyclist was hit by a U-Haul on Queen Street.",
    ],
)
def test_semi_and_uhaul_are_vehicles(nlp, text):
    sent = s(nlp, text)
    assert rules.driver_reference(sent)[0] == "vehicle"
    assert rules.hitter(sent)[0] == "vehicle"


@pytest.mark.parametrize("word", ["semi-final", "semi-automatic", "semi-retired"])
def test_other_semi_words_are_not_vehicles(nlp, word):
    doc = nlp(f"The {word} was on Tuesday.")
    assert all(rules.category(t) != "vehicle" for t in doc)


# --- hitter (§3.2) --------------------------------------------------------------------------


@pytest.mark.parametrize(
    "text,value",
    [
        ("A driver struck a cyclist on Queen Street.", "driver"),
        ("A cyclist was hit by a man driving a van.", "driver"),
        ("A man struck a woman at the crosswalk.", "person"),
        ("A car hit a pedestrian on Bloor.", "vehicle"),
        ("It struck a woman on Bloor.", "other"),
        ("A pedestrian was struck by a Honda Civic.", "other"),
        ("A cyclist was struck near Spadina.", "none"),
        ("The collision happened at noon on Bloor.", "none"),
    ],
)
def test_hitter_values(nlp, text, value):
    assert rules.hitter(s(nlp, text))[0] == value


def test_pronoun_after_a_driver_noun_is_the_driver(nlp):
    sent = s(nlp, "Police said the driver was travelling north when they struck a pedestrian.")
    assert rules.hitter(sent)[0] == "driver"
    # without a driver noun earlier in the sentence the pronoun stays a person
    assert rules.hitter(s(nlp, "Police said they struck a pedestrian on Bloor."))[0] == "person"


@pytest.mark.parametrize("word", ["motorcyclist", "suspect", "officer"])
def test_motorcyclist_suspect_officer_are_persons(nlp, word):
    sent = s(nlp, f"Police say the {word} struck a cyclist on Bloor.")
    assert rules.hitter(sent)[0] == "person"


def test_suspect_is_not_a_road_user_elsewhere(nlp):
    # suspect/accused/officer count only in hitter, not in the person-noun lexicon
    doc = nlp("The suspect fled.")
    assert rules.category(doc[1]) is None


def test_person_with_cycling_context_is_vru(nlp):
    sent = s(nlp, "A man on a bike struck a pedestrian on the sidewalk.")
    assert rules.hitter(sent)[0] == "vru"


def test_vehicle_named_by_relative_clause(nlp):
    sent = s(nlp, "Police are looking for the vehicle that struck a cyclist.")
    assert rules.hitter(sent)[0] in ("vehicle", "unclear")
    assert rules.hitter(sent)[0] != "none"


def test_hitter_is_a_crash_sentence_label(nlp):
    labels = rules.label_crash_sentence(s(nlp, "A car hit a pedestrian on Bloor."))
    assert labels["hitter"][0] == "vehicle"
    assert "car" in labels["hitter"][1]

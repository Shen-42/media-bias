"""`hitter` (codebook 3.2) when the sentence itself says what the person hitting was doing:
driving, or riding a bike, e-bike or e-scooter (D-130). Also vehicle words, a part of a
vehicle, and "someone". Every sentence here is made up.
"""

import pytest
import spacy

from nlp import rules


@pytest.fixture(scope="module")
def nlp():
    return spacy.load("en_core_web_sm")


def hit(nlp, text):
    return rules.hitter(next(nlp(text).sents))[0]


@pytest.mark.parametrize(
    "text",
    [
        "A man was driving an SUV when he struck a woman on Main Street.",
        "Police say a 40-year-old woman was driving a van when she hit a cyclist.",
        "The officer was driving a cruiser when they struck a pedestrian.",
        "He drove a truck down the path, running over two cyclists.",
        "A man hit a pedestrian while driving on King Street.",
        "The woman driving the bus was turning left when she struck a pedestrian.",
        "A man was driving his car in the rain and struck two pedestrians.",
    ],
)
def test_a_person_the_sentence_says_was_driving_is_a_driver(nlp, text):
    assert hit(nlp, text) == "driver"


@pytest.mark.parametrize(
    "text",
    [
        "A man struck a woman on Main Street.",
        "A man was walking his dog when he struck a pedestrian.",
        # the one driving is the one struck
        "A woman was driving a van when a man struck her.",
    ],
)
def test_a_person_not_said_to_be_driving_stays_a_person(nlp, text):
    assert hit(nlp, text) == "person"


@pytest.mark.parametrize(
    "text",
    [
        "A man was riding an e-scooter when he collided with a van.",
        "A cyclist was riding on Stone Road when he collided with an SUV.",
        "A man collided with an SUV while riding his e-bike.",
        "A youth collided with a car while on a bicycle.",
        "A boy was riding a bike and collided with a car.",
        "The e-bike he was riding collided with a car.",
        "A cyclist was killed when the bike collided with a car.",
    ],
)
def test_a_person_the_sentence_says_was_riding_a_bike_is_the_cyclist(nlp, text):
    assert hit(nlp, text) == "vru"


@pytest.mark.parametrize(
    "text",
    [
        "A man was riding a motorcycle when he struck a pedestrian.",
        "A teen riding a dirt bike collided with a pedestrian.",
        "The motorcycle rider hit a pedestrian.",
        "A motorcyclist struck a pedestrian.",
    ],
)
def test_a_motorcyclist_stays_a_person(nlp, text):
    assert hit(nlp, text) == "person"


@pytest.mark.parametrize(
    "text",
    [
        "A man was hit by a side-by-side on the highway.",
        "A robotaxi struck a pedestrian.",
        "A pedestrian was struck by a tractor unit.",
        "A dirt bike collided with a pedestrian.",
        "A pedestrian was hit by an ATV.",
        "The pedestrian was struck by the front driver's side of the truck.",
        "A cyclist was hit by the mirror of a passing bus.",
    ],
)
def test_general_vehicle_words_and_parts_of_a_vehicle(nlp, text):
    assert hit(nlp, text) == "vehicle"


def test_a_side_that_is_not_part_of_a_vehicle_is_not_a_vehicle(nlp):
    assert hit(nlp, "A pedestrian was struck by a falling tree branch.") == "other"
    assert hit(nlp, "A pedestrian was hit by the side of a building.") == "other"


def test_someone_is_a_person(nlp):
    assert hit(nlp, "Someone struck a cyclist on Dundas Street.") == "person"
    assert hit(nlp, "A cyclist was hit by somebody on Dundas Street.") == "person"


@pytest.mark.parametrize(
    "text",
    [
        "The motorcycle rider hit a pedestrian.",
        "A teen riding a dirt bike collided with a pedestrian.",
        "A dirt bike rider struck a police officer.",
    ],
)
def test_a_motorcycle_rider_is_not_a_pedestrian_or_cyclist_shown_as_acting(nlp, text):
    # codebook 0: motorcyclists are not VRUs
    assert rules.vru_as_actor(next(nlp(text).sents))[0] is False


@pytest.mark.parametrize(
    "text",
    ["A cyclist collided with a car.", "A man riding a bike collided with a car."],
)
def test_a_cyclist_is_still_shown_as_acting(nlp, text):
    assert rules.vru_as_actor(next(nlp(text).sents))[0] is True

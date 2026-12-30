"""Rewrite suggestions (D-98). Positive and negative cases per rewrite rule."""

import pytest
import spacy

from nlp import rewrite as R


@pytest.fixture(scope="module")
def nlp():
    return spacy.load("en_core_web_sm")


def rw(nlp, text):
    out = [s["rewrite"] for s in R.suggest(next(nlp(text).sents)) if s["rewrite"]]
    return out[-1] if out else None


def test_replace_accident_keeps_article_and_case():
    assert R.replace_accident("It was an accident.") == "It was a crash."
    assert R.replace_accident("Accidents happen") == "Crashes happen"
    assert R.replace_accident("no accidental match") == "no accidental match"


def test_agentless_passive_gets_a_driver(nlp):
    assert rw(nlp, "A pedestrian was struck on Bloor Street.") == (
        "A driver struck a pedestrian on Bloor Street."
    )


def test_vehicle_agent_becomes_driver_of_vehicle(nlp):
    assert rw(nlp, "A cyclist was hit by a car.") == "The driver of a car hit a cyclist."


def test_pronoun_object_case(nlp):
    out = rw(nlp, "A man is in hospital after he was struck by a vehicle.")
    assert out == "A man is in hospital after the driver of a vehicle struck him."


@pytest.mark.parametrize(
    ("text", "out"),
    [
        ("The man, 45, was struck by a car.", "The driver of a car struck the man, 45."),
        (
            "The man, 45, was struck by a car, police said.",
            "The driver of a car struck the man, 45, police said.",
        ),
        (
            "The man, 45, was struck by a car on Monday.",
            "The driver of a car struck the man, 45, on Monday.",
        ),
        (
            "The cyclist was hit from behind by a car.",
            "The driver of a car hit the cyclist from behind.",
        ),
        (
            "The man was struck in the crosswalk by a car, police said.",
            "The driver of a car struck the man in the crosswalk, police said.",
        ),
        (
            "The man was struck in the crosswalk by a car on Friday.",
            "The driver of a car struck the man in the crosswalk on Friday.",
        ),
    ],
)
def test_no_stray_comma_or_space_before_punctuation(nlp, text, out):
    assert rw(nlp, text) == out


def test_no_rewrite_that_opens_with_him_or_splits_a_bracket(nlp):
    assert rw(nlp, "She was struck by him.") is None  # "Him struck her."
    assert rw(nlp, "The man was hit by a car (a blue Honda).") is None


def test_vehicle_subject_rewrite(nlp):
    assert rw(nlp, "A truck struck a cyclist on King Street.") == (
        "The driver of a truck struck a cyclist on King Street."
    )


def test_no_rewrite_when_clause_shares_the_subject(nlp):
    # the driver would become the one who "did not suffer injuries"
    assert rw(nlp, "A woman was struck but did not suffer injuries.") is None


def test_no_rewrite_for_possessed_vehicle_or_named_driver(nlp):
    assert rw(nlp, "A man died after his motorcycle hit a cyclist.") is None
    t = "The car hit her as the driver was turning left."
    assert rw(nlp, t) is None


def test_charge_name_is_left_alone(nlp):
    t = "He was charged with leaving the scene of an accident."
    assert not any("accident" in s["point"] for s in R.suggest(next(nlp(t).sents)))


@pytest.mark.parametrize(
    ("text", "out"),
    [
        (
            "A boy was struck by a motorist outside his home.",
            "A motorist struck a boy outside his home.",
        ),
        (
            "A cyclist was struck by a car on King Street.",
            "The driver of a car struck a cyclist on King Street.",
        ),
        ("She was hit by a van near her home.", "The driver of a van hit her near her home."),
        (
            "A cyclist was struck and killed by a driver near his home on Friday.",
            "A driver struck and killed a cyclist near his home on Friday.",
        ),
        (
            "A cyclist was struck by a car on Main Street, police said.",
            "The driver of a car struck a cyclist on Main Street, police said.",
        ),
        (
            "A cyclist was hit by a car Monday night.",
            "The driver of a car hit a cyclist Monday night.",
        ),
        (
            "A woman was hit by a man on a motorcycle near her home.",
            "A man on a motorcycle hit a woman near her home.",
        ),
        (
            "A cyclist was hit by a driver on his phone on Elm Street.",
            "A driver on his phone hit a cyclist on Elm Street.",
        ),
        # a car has no bike: these are the boy's
        ("A boy was hit by a car on his bike.", "The driver of a car hit a boy on his bike."),
    ],
)
def test_the_place_or_time_stays_at_the_end(nlp, text, out):
    assert rw(nlp, text) == out


@pytest.mark.parametrize(
    ("text", "out"),
    [
        (
            "A woman was struck by a driver in a pickup truck.",
            "A driver in a pickup truck struck a woman.",
        ),
        ("A woman was struck by a driver in her 40s.", "A driver in her 40s struck a woman."),
        (
            "A man was hit by a car with tinted windows.",
            "The driver of a car with tinted windows hit a man.",
        ),
        (
            "A cyclist was hit by a truck from Ohio.",
            "The driver of a truck from Ohio hit a cyclist.",
        ),
        ("A cyclist was hit by a driver on his phone.", "A driver on his phone hit a cyclist."),
        ("A woman was hit by a man on a motorcycle.", "A man on a motorcycle hit a woman."),
        ("A cyclist was struck by the driver of a car.", "The driver of a car struck a cyclist."),
        (
            "A pedestrian was struck by a truck that ran a light on Main Street.",
            "The driver of a truck that ran a light on Main Street struck a pedestrian.",
        ),
        (
            "A pedestrian was struck by a car on Elm Street, which then fled.",
            "The driver of a car on Elm Street, which then fled, struck a pedestrian.",
        ),
        (
            "A woman was struck by a man around 40 years old.",
            "A man around 40 years old struck a woman.",
        ),
        ("A cyclist was hit by a driver on drugs.", "A driver on drugs hit a cyclist."),
    ],
)
def test_what_describes_the_striker_never_moves_to_the_victim(nlp, text, out):
    assert rw(nlp, text) == out


@pytest.mark.parametrize(
    "text",
    [
        "A boy was struck by a motorist outside his home, who then fled.",
        "A boy was hit by a driver on his way home.",
        "A cyclist was struck by a driver near her home on her phone.",
        "A man was hit by a driver outside a bar in Ohio with no licence.",
        "The pedestrian was struck at an intersection by a car.",
        "A man had been hit by a car minutes earlier.",  # "A driver hit a man by a car ..."
    ],
)
def test_no_rewrite_when_it_is_unclear_whose_place_or_who_hit(nlp, text):
    assert rw(nlp, text) is None


def test_intransitive_gets_a_note_without_rewrite(nlp):
    sg = R.suggest(next(nlp("A cyclist and a car collided on Queen Street.").sents))
    assert sg and all(s["rewrite"] is None for s in sg)


@pytest.mark.parametrize(
    "text",
    [
        "A man was struck and later killed by a bus.",
        "The woman was struck on Monday and was killed by a second car.",
    ],
)
def test_agent_on_a_later_verb_does_not_raise(nlp, text):
    # the by-phrase hangs on a coordinated verb outside the verb group; in the extension an
    # exception here failed the whole page
    for s in R.suggest(nlp(text)[:]):
        assert s["point"]


def notes(nlp, text):
    return [s["note"] for s in R.suggest(next(nlp(text).sents))]


@pytest.mark.parametrize(
    "text",
    [
        "A cyclist collided with a car at Harbord Street.",  # row: the cyclist shown as acting
        "A cyclist crashed into a parked car.",
        "A car was struck by a cyclist on Queen Street.",
    ],
)
def test_no_advice_about_the_driver_or_vehicle_when_the_cyclist_is_shown_acting(nlp, text):
    sent = next(nlp(text).sents)
    assert R.rules.hitter(sent)[0] == "vru"
    assert notes(nlp, text) == []


def test_the_vehicle_note_needs_a_vehicle_shown_hitting(nlp):
    assert notes(nlp, "A white pickup truck struck a cyclist on Bloor.") == [
        "The vehicle is the actor; vehicles are driven by people."
    ]


@pytest.mark.parametrize(
    ("text", "moved"),
    [
        ("A pedestrian was hit by a driver on King Street.", "the driver"),
        ("A cyclist was struck by a white pickup truck on Bloor.", "the vehicle"),
        ("A pedestrian was struck by a man.", "the person shown hitting"),
    ],
)
def test_the_by_phrase_note_names_what_the_row_names(nlp, text, moved):
    assert notes(nlp, text) == [
        f"Passive voice puts the person struck first and moves {moved} into a by-phrase."
    ]


def test_no_by_phrase_note_when_something_else_is_shown_hitting(nlp):
    # row: something other than a person shown hitting
    assert notes(nlp, "A pedestrian was struck by a falling tree branch.") == []


def test_the_note_for_a_sentence_with_no_hitter_has_no_grammar_term(nlp):
    for text in (
        "A cyclist and a car collided on Queen Street.",
        "A cyclist was killed in a crash with a truck.",
    ):
        (note,) = notes(nlp, text)
        assert "nominal" not in note and "intransitive" not in note
        assert note.startswith("The sentence reports a collision without saying a driver struck")


def test_a_word_swap_says_it_changes_only_that_word(nlp):
    # the advice above it says to name the driver; this rewrite does not
    sg = R.suggest(next(nlp("A cyclist was killed in an accident with a truck on Bloor.").sents))
    assert sg[-1]["rewrite"] == "A cyclist was killed in a crash with a truck on Bloor."
    assert sg[-1]["note"].endswith("This rewrite changes only that word.")
    # when the rewrite also names the driver, the note stays as it was
    sg = R.suggest(next(nlp("A pedestrian was struck in an accident on Bloor Street.").sents))
    assert sg[-1]["note"] == "'Accident' implies no one was at fault before that is known."


# Which advice may stand beside which row: every pair, checked on the template suite.
ALLOWED = {
    "leaves out who was driving.": {"none"},
    "moves the driver into a by-phrase.": {"driver"},
    "moves the vehicle into a by-phrase.": {"vehicle"},
    "moves the person shown hitting into a by-phrase.": {"person"},
    "The sentence reports a collision": {"none"},
    "The vehicle is the actor": {"vehicle"},
}


def test_no_advice_contradicts_the_row_on_the_template_suite(nlp):
    from eval.templates.suite import cases

    seen = set()
    for text, _ in cases():
        sent = next(nlp(text).sents)
        h = R.rules.hitter(sent)[0]
        for s in R.suggest(sent):
            if "Accident" in s["note"]:
                continue
            (key,) = [k for k in ALLOWED if k in s["note"]]
            assert h in ALLOWED[key], (text, h, s["note"])
            seen.add(key)
    assert len(seen) >= 4


@pytest.mark.parametrize(
    "agent",
    [
        "a driver near the school, impaired and speeding",
        "a driver outside a bar, drunk and without a licence",
        "a driver inside a stolen Honda",
        "a driver behind him",
        "a driver near the end of her shift",
        "a driver near retirement",
        "a driver before the courts on another charge",
        "a truck near Dundas Street turning right",
        "a car on Main Street speeding away from police",
        "a truck at the front of a convoy",
    ],
)
def test_the_strikers_own_words_never_move_to_the_one_struck(nlp, agent):
    out = rw(nlp, f"A cyclist was struck by {agent}.")
    subject = agent if agent.startswith("a driver") else f"the driver of {agent}"
    assert out is None or out.lower().startswith(subject.lower())

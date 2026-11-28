"""Sentence counts for the extension and pipeline (docs/scoring.md, D-106).

Example sentences are taken from codebook.md sections 2.1-2.5, never from the test set.
"""

import json
import os
from pathlib import Path

import pytest
import spacy

from nlp.score import patterns, score_article, summarize, wilson


def lab(voice="active", driver="person", actor="false", accident="false") -> dict:
    return {
        "voice": [voice, "ev"],
        "driver_reference": [driver, "ev"],
        "vru_as_actor": [actor, "ev"],
        "accident_term": [accident, "ev"],
    }


def sent(part="body", quoted=False, **kw) -> dict:
    return {"part": part, "quoted": quoted, "labels": lab(**kw)}


# --- patterns: one positive and one negative per counted pattern -----------------------


@pytest.mark.parametrize("voice", ["agentless_passive", "intransitive", "nominal"])
def test_no_agent_positive(voice):
    p = patterns(lab(voice=voice, driver="absent"))
    assert p["no_agent"] and p["driver_not_agent"]


@pytest.mark.parametrize("voice", ["active", "passive_with_agent"])
def test_no_agent_negative(voice):
    assert not patterns(lab(voice=voice))["no_agent"]


def test_driver_as_vehicle():
    assert patterns(lab(driver="vehicle"))["driver_not_agent"]
    assert not patterns(lab(driver="person"))["driver_as_vehicle"]


def test_vru_as_actor():
    assert patterns(lab(actor="true"))["driver_not_agent"]
    assert not patterns(lab(actor="false"))["vru_as_actor"]


def test_driver_as_agent_is_not_counted():
    # "A driver struck a cyclist" / "A cyclist was struck by a driver"
    assert not patterns(lab("active", "person"))["driver_not_agent"]
    assert not patterns(lab("passive_with_agent", "person"))["driver_not_agent"]


def test_accident_term_is_not_in_the_group():
    p = patterns(lab(accident="true"))
    assert p["accident_term"] and not p["driver_not_agent"]


# --- summarize ------------------------------------------------------------------------


def test_quoted_sentences_are_not_counted():
    s = summarize([sent(voice="agentless_passive"), sent(quoted=True, voice="nominal")], {})
    assert s["quoted"] == 1
    assert (s["body"]["n"], s["body"]["k"]) == (1, 1)


def test_headline_is_counted_separately():
    s = summarize([sent("headline", driver="vehicle"), sent("body")], {})
    assert (s["headline"]["n"], s["headline"]["k"]) == (1, 1)
    assert (s["body"]["n"], s["body"]["k"]) == (1, 0)


def test_no_rate_below_three_sentences():
    s = summarize([sent(driver="vehicle"), sent(driver="vehicle")], {})
    assert s["body"]["k"] == 2 and s["body"]["rate"] is None


def test_rate_and_interval_from_three_sentences():
    rows = [sent(driver="vehicle")] * 3 + [sent()]
    r = summarize(rows, {})["body"]["rate"]
    assert r["value"] == 0.75
    assert round(r["lo"], 2) == 0.30 and round(r["hi"], 2) == 0.95


def test_empty_article():
    s = summarize([], {})
    assert s["body"] == {"n": 0, "k": 0, "counts": s["body"]["counts"], "rate": None}
    assert set(s["body"]["counts"].values()) == {0}


def test_wilson_bounds():
    assert wilson(2, 2)[1] == 1.0
    assert round(wilson(2, 2)[0], 2) == 0.34


def test_reference_rates_load_from_the_table():
    ref = summarize([])["reference"]
    assert set(ref) == {"body", "headline"}
    for part in ref.values():
        assert set(part) >= {"driver_not_agent", "accident_term"}
        assert all(0 <= v <= 1 for v in part.values())
    assert ref["headline"]["driver_not_agent"] != ref["body"]["driver_not_agent"]


# --- end to end on codebook sentences with the extension's parser ----------------------


@pytest.fixture(scope="module")
def nlp():
    return spacy.load("en_core_web_sm")


def test_codebook_article_counts(nlp):
    title = "Cyclist struck by streetcar on King Street"  # passive_with_agent, vehicle
    text = (
        "A driver struck a cyclist on Queen Street West.\n"  # active, person: not counted
        "A cyclist was struck near Spadina Avenue on Monday night.\n"  # agentless: counted
        "A car hit a cyclist on Bloor.\n"  # vehicle: counted
        "“A cyclist was hit,” a witness said."  # quoted: not counted
    )
    s = summarize(score_article(nlp, nlp, title, text), {})
    assert s["quoted"] == 1
    assert (s["body"]["n"], s["body"]["k"]) == (3, 2)
    assert s["body"]["counts"]["no_agent"] == 1
    assert s["body"]["counts"]["driver_as_vehicle"] == 1
    assert (s["headline"]["n"], s["headline"]["k"]) == (1, 1)


FIXTURE = Path(__file__).resolve().parent.parent / "extension" / "src" / "popup" / "fixture.json"
FIXTURE_REF = {
    "body": {"driver_not_agent": 0.87, "no_agent": 0.39, "driver_as_vehicle": 0.58},
    "headline": {"driver_not_agent": 0.94},
}


def fixture_article(nlp) -> dict:
    title = "Cyclist struck by streetcar on King Street"
    text = (
        "A driver struck a cyclist on Queen Street West.\n"
        "A cyclist was struck near Spadina Avenue on Monday night.\n"
        "A car hit a cyclist on Bloor.\n"
        "A cyclist was killed in an accident with a truck on Bloor.\n"
        "“A cyclist was hit,” a witness said."
    )
    sentences = score_article(nlp, nlp, title, text)
    return {"sentences": sentences, "summary": summarize(sentences, FIXTURE_REF)}


def test_extension_fixture_matches_python(nlp):
    # The popup tests render this file; regenerate with UPDATE_FIXTURE=1 pytest -k fixture
    fresh = fixture_article(nlp)
    if os.environ.get("UPDATE_FIXTURE"):
        FIXTURE.write_text(json.dumps(fresh, indent=1, ensure_ascii=False) + "\n")
    assert json.loads(FIXTURE.read_text()) == fresh


# --- spans for in-page highlights: one positive and one negative per pattern -----------


def span_texts(nlp, text: str) -> dict[str, str]:
    (s,) = [x for x in score_article(nlp, nlp, "", text) if x["part"] == "body"]
    return {sp["pattern"]: s["text"][sp["start"] : sp["end"]] for sp in s["spans"]}


@pytest.mark.parametrize(
    "text,pattern,phrase",
    [
        ("A cyclist was struck near Spadina Avenue on Monday night.", "no_agent", "was struck"),
        ("A cyclist is in hospital following a crash involving a dump truck.", "no_agent", "crash"),
        ("A pedestrian is dead after a hit-and-run in Scarborough.", "no_agent", "hit-and-run"),
        ("A car hit a cyclist on Bloor.", "driver_as_vehicle", "car"),
        ("A cyclist collided with a car at Harbord Street and Spadina.", "vru_as_actor", "cyclist"),
        ("A cyclist was killed in an accident with a truck on Bloor.", "accident_term", "accident"),
    ],
)
def test_span_marks_the_matched_phrase(nlp, text, pattern, phrase):
    assert span_texts(nlp, text)[pattern] == phrase


@pytest.mark.parametrize(
    "text,pattern",
    [
        ("A driver struck a cyclist on Queen Street West.", "no_agent"),
        ("A motorist hit a cyclist on Bloor.", "driver_as_vehicle"),
        ("A car collided with a cyclist at Harbord Street.", "vru_as_actor"),
        ("A cyclist was struck by a driver in a crash on Bloor.", "accident_term"),
    ],
)
def test_no_span_without_the_pattern(nlp, text, pattern):
    assert pattern not in span_texts(nlp, text)

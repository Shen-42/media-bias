"""Sentence counts for the extension and pipeline (docs/scoring.md, D-106; hitter, D-109).

Example sentences are taken from codebook.md sections 2.1-2.5, never from the test set.
"""

import json
import os
from pathlib import Path

import pytest
import spacy

from nlp import rules
from nlp.score import COUNTED, patterns, score_article, score_page, summarize, wilson


def lab(voice="active", driver="person", actor="false", accident="false", hitter="driver") -> dict:
    out = {
        "voice": [voice, "ev"],
        "driver_reference": [driver, "ev"],
        "vru_as_actor": [actor, "ev"],
        "accident_term": [accident, "ev"],
    }
    if hitter is not None:
        out["hitter"] = [hitter, "ev"]
    return out


def sent(part="body", quoted=False, **kw) -> dict:
    return {"part": part, "quoted": quoted, "labels": lab(**kw)}


# --- patterns: one positive and one negative per counted pattern -----------------------


@pytest.mark.parametrize(
    "hitter,pattern",
    [
        ("none", "no_agent"),
        ("vehicle", "driver_as_vehicle"),
        ("other", "other_agent"),
        ("person", "person_not_driver"),
        ("vru", "vru_as_actor"),
    ],
)
def test_each_hitter_row_is_counted(hitter, pattern):
    p = patterns(lab(hitter=hitter))
    assert p[pattern] and p["driver_not_agent"]


def test_driver_hitter_is_not_counted():
    # "A driver struck a cyclist" / "A cyclist was struck by a driver"
    p = patterns(lab(hitter="driver"))
    assert not p["driver_not_agent"]
    assert not any(
        p[k] for k in ("no_agent", "driver_as_vehicle", "other_agent", "person_not_driver")
    )


def test_vehicle_hitter_counts_even_with_a_driver_in_the_clause():
    # "A cyclist was struck by a car whose driver fled": driver_reference person, hitter vehicle
    assert patterns(lab("passive_with_agent", "person", hitter="vehicle"))["driver_not_agent"]


def test_people_against_objects_groups_persons_with_drivers():
    assert not patterns(lab(hitter="person"))["driver_not_agent_people"]
    assert patterns(lab(hitter="vehicle"))["driver_not_agent_people"]
    assert not patterns(lab(hitter="driver"))["driver_not_agent_people"]


def test_vru_as_actor_label_still_counts():
    assert patterns(lab(actor="true", hitter="none"))["vru_as_actor"]
    assert not patterns(lab(actor="false", hitter="driver"))["vru_as_actor"]


def test_unclear_is_left_out():
    p = patterns(lab(hitter="unclear"))
    assert p["unclear"] and not p["driver_not_agent"]


def test_accident_term_is_not_in_the_group():
    p = patterns(lab(accident="true"))
    assert p["accident_term"] and not p["driver_not_agent"]


@pytest.mark.parametrize("voice", ["agentless_passive", "intransitive", "nominal"])
def test_without_hitter_the_v17_rule_applies(voice):
    # the French rules have no hitter yet
    p = patterns(lab(voice=voice, driver="absent", hitter=None))
    assert p["no_agent"] and p["driver_not_agent"]
    assert not patterns(lab("active", "person", hitter=None))["driver_not_agent"]
    assert patterns(lab(driver="vehicle", hitter=None))["driver_not_agent"]


# --- summarize ------------------------------------------------------------------------


def test_quoted_sentences_are_not_counted():
    s = summarize([sent(hitter="none"), sent(quoted=True, hitter="none")], {})
    assert s["quoted"] == 1
    assert (s["body"]["n"], s["body"]["k"]) == (1, 1)


def test_headline_is_counted_separately():
    s = summarize([sent("headline", hitter="vehicle"), sent("body")], {})
    assert (s["headline"]["n"], s["headline"]["k"]) == (1, 1)
    assert (s["body"]["n"], s["body"]["k"]) == (1, 0)


def test_no_rate_below_three_sentences():
    s = summarize([sent(hitter="vehicle"), sent(hitter="vehicle")], {})
    assert s["body"]["k"] == 2 and s["body"]["rate"] is None


def test_rate_and_interval_from_three_sentences():
    rows = [sent(hitter="vehicle")] * 3 + [sent()]
    r = summarize(rows, {})["body"]["rate"]
    assert r["value"] == 0.75
    assert round(r["lo"], 2) == 0.30 and round(r["hi"], 2) == 0.95


def test_empty_article():
    s = summarize([], {})
    assert s["body"] == {
        "n": 0,
        "k": 0,
        "counts": s["body"]["counts"],
        "rate": None,
        "unclear": 0,
        "quoted": 0,
    }
    assert set(s["body"]["counts"].values()) == {0}


def test_each_part_counts_its_own_quotes():
    rows = [sent(quoted=True), sent("headline", quoted=True), sent(quoted=True), sent()]
    s = summarize(rows, {})
    assert (s["body"]["quoted"], s["headline"]["quoted"], s["quoted"]) == (2, 1, 3)


def test_unclear_sentences_leave_k_and_n():
    s = summarize([sent(hitter="unclear"), sent(hitter="none"), sent()], {})
    assert (s["body"]["n"], s["body"]["k"], s["body"]["unclear"]) == (2, 1, 1)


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
# Made-up rates, not the study's: the popup tests must not move with the study's table, and
# no test may hold a Toronto figure. The popup's own figure comes from summary.reference.
FIXTURE_REF = {
    "body": {"driver_not_agent": 0.8, "driver_not_agent_people": 0.7},
    "headline": {"driver_not_agent": 0.6, "driver_not_agent_people": 0.5},
}
FIXTURE_TITLE = "Cyclist struck by streetcar on King Street"
# one sentence in every row, one driver sentence, one unclear and one quoted
FIXTURE_TEXT = (
    "A driver struck a cyclist on Queen Street West.\n"
    "A cyclist was struck near Spadina Avenue on Monday night.\n"
    "A cyclist was struck by a white pickup truck on Bloor.\n"
    "It struck the cyclist at the corner.\n"
    "A man struck a cyclist with his car.\n"
    "A cyclist collided with a car at Harbord Street.\n"
    "A cyclist was killed in an accident with a truck on Bloor.\n"
    "Something hit a cyclist on Dundas Street.\n"
    "“A cyclist was hit,” a witness said."
)


def fixture_article(nlp) -> dict:
    out = score_page(nlp, nlp, FIXTURE_TITLE, FIXTURE_TEXT)
    assert out["page"] == "report"
    # fixed reference rates, so the popup tests do not move with the study's table
    return {**out, "summary": summarize(out["sentences"], FIXTURE_REF)}


def test_fixture_has_every_row_a_driver_an_unclear_and_a_quote(nlp):
    body = [s for s in fixture_article(nlp)["sentences"] if s["part"] == "body"]
    hitters = {s["labels"]["hitter"][0] for s in body if not s["quoted"]}
    assert hitters == {"driver", "none", "vehicle", "other", "person", "vru", "unclear"}
    assert any(s["quoted"] for s in body)
    assert any(s["patterns"]["accident_term"] for s in body)


def test_fixture_advice_agrees_with_each_row(nlp):
    # the row names what is shown hitting; the advice may not name something else
    for s in fixture_article(nlp)["sentences"]:
        text = " ".join(g["note"] for g in s["suggestions"])
        p = s["patterns"]
        if p["vru_as_actor"] or p["unclear"] or p["other_agent"]:
            assert "vehicle" not in text and "driver" not in text, s["text"]
        if "The vehicle is the actor" in text:
            assert s["patterns"]["driver_as_vehicle"], s["text"]


def test_extension_fixture_matches_python(nlp):
    # The popup tests render this file; regenerate with UPDATE_FIXTURE=1 pytest -k fixture
    fresh = fixture_article(nlp)
    if os.environ.get("UPDATE_FIXTURE"):
        FIXTURE.write_text(json.dumps(fresh, indent=1, ensure_ascii=False) + "\n")
    assert json.loads(FIXTURE.read_text()) == fresh


# --- contract for the extension's release check ------------------------------------------

CONTRACT = FIXTURE.parent.parent / "rows.contract.json"
HITTERS = ["driver", "person", "vehicle", "vru", "other", "none", "unclear"]


def contract() -> dict:
    cases = [{"hitter": h, "vru_as_actor": False} for h in HITTERS]
    cases.append({"hitter": "driver", "vru_as_actor": True})
    for c in cases:
        c["patterns"] = patterns(lab(hitter=c["hitter"], actor=str(c["vru_as_actor"]).lower()))
    return {"counted": list(COUNTED), "cases": cases}


def test_counted_group_is_built_from_the_list():
    for c in contract()["cases"]:
        p = c["patterns"]
        assert p["driver_not_agent"] == (not p["unclear"] and any(p[name] for name in COUNTED))


def test_rows_contract_matches_python():
    # The extension's release check reads this file; regenerate with UPDATE_FIXTURE=1
    fresh = contract()
    if os.environ.get("UPDATE_FIXTURE"):
        CONTRACT.write_text(json.dumps(fresh, indent=1) + "\n")
    assert json.loads(CONTRACT.read_text()) == fresh


# --- spans for in-page highlights: one positive and one negative per tag ----------------


def one(nlp, text: str) -> dict:
    (s,) = [x for x in score_article(nlp, nlp, "", text) if x["part"] == "body"]
    return s


def span_texts(nlp, text: str) -> dict[str, str]:
    s = one(nlp, text)
    return {sp["pattern"]: s["text"][sp["start"] : sp["end"]] for sp in s["spans"]}


@pytest.mark.parametrize(
    "text,pattern,phrase",
    [
        ("A cyclist was struck near Spadina Avenue on Monday night.", "no_agent", "was struck"),
        ("A cyclist is in hospital following a crash involving a dump truck.", "no_agent", "crash"),
        ("A pedestrian is dead after a hit-and-run in Scarborough.", "no_agent", "hit-and-run"),
        ("A car hit a cyclist on Bloor.", "hitter", "A car"),
        (
            "A cyclist was struck by a white pickup truck on Bloor.",
            "hitter",
            "a white pickup truck",
        ),
        ("A cyclist was struck by a truck whose driver fled.", "hitter", "a truck"),
        ("It struck the cyclist at the corner.", "hitter", "It"),
        ("A man struck a cyclist with his car.", "hitter", "A man"),
        ("A driver struck a cyclist on Queen Street West.", "hitter", "A driver"),
        ("A cyclist collided with a car at Harbord Street.", "vru_as_actor", "A cyclist"),
        ("A pedestrian was struck by a cyclist.", "vru_as_actor", "a cyclist"),
        ("A cyclist was killed in an accident with a truck on Bloor.", "accident_term", "accident"),
        ("Something hit a cyclist on Dundas Street.", "unclear", "hit"),
    ],
)
def test_span_marks_the_matched_phrase(nlp, text, pattern, phrase):
    assert span_texts(nlp, text)[pattern] == phrase


@pytest.mark.parametrize(
    "text,pattern",
    [
        ("A driver struck a cyclist on Queen Street West.", "no_agent"),
        ("A cyclist was struck near Spadina Avenue on Monday night.", "hitter"),
        ("A cyclist is in hospital following a crash involving a dump truck.", "hitter"),
        ("Something hit a cyclist on Dundas Street.", "hitter"),
        ("A car collided with a cyclist at Harbord Street.", "vru_as_actor"),
        ("A cyclist was struck by a driver in a crash on Bloor.", "accident_term"),
        ("A car hit a cyclist on Bloor.", "unclear"),
    ],
)
def test_no_span_without_the_pattern(nlp, text, pattern):
    assert pattern not in span_texts(nlp, text)


def test_hitter_span_carries_its_text(nlp):
    s = one(nlp, "A cyclist was struck by a white pickup truck on Bloor.")
    (h,) = [sp for sp in s["spans"] if sp["pattern"] == "hitter"]
    assert h["text"] == "a white pickup truck" == s["text"][h["start"] : h["end"]]
    assert "driver_as_vehicle" not in {sp["pattern"] for sp in s["spans"]}


def test_sentence_carries_its_patterns_and_position(nlp):
    title, text = "Cyclist struck on Bloor", "The road was wet.\nA car hit a cyclist on Bloor."
    head, body = score_article(nlp, nlp, title, text)
    assert body["patterns"] == patterns(body["labels"])
    assert text[body["start"] : body["end"]] == body["text"]
    assert (head["start"], head["end"]) == (0, 0)


def test_someone_is_in_the_person_row(nlp):
    sent = nlp("Someone hit a cyclist on Dundas Street.")[:]
    labels = {k: [str(v).lower(), ev] for k, (v, ev) in rules.label_crash_sentence(sent).items()}
    p = patterns(labels)
    assert p["person_not_driver"] and not p["unclear"]

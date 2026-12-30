"""Page and sentence checks the browser extension applies before it reports anything.

Every page and sentence here is made up for the test. None comes from the corpus or the test set.
"""

import pytest
import spacy

from nlp import rules
from nlp.score import _recased, is_near_miss, is_party_sentence, score_article, score_page


@pytest.fixture(scope="module")
def nlp():
    return spacy.load("en_core_web_sm")


PAGES = [
    (
        "pedestrian struck by a driver",
        "Pedestrian struck by driver in the east end",
        "A driver struck a pedestrian on Queen Street East on Monday night.\n"
        "The pedestrian was taken to hospital.\nPolice are investigating.",
        "report",
    ),
    (
        "cyclist struck outside Toronto",
        "Cyclist hit by truck in Halifax",
        "A cyclist was struck by a pickup truck on Robie Street in Halifax.\n"
        "The driver of the truck stayed at the scene.",
        "report",
    ),
    (
        "struck by the driver of a truck",
        "Man in hospital after crash",
        "A man was struck by the driver of a pickup truck on Main Street.",
        "report",
    ),
    (
        "opinion piece with one crash sentence",
        "Our streets are built for speed",
        "Council will debate the budget next week.\n"
        "Last month a pedestrian was struck by a car at this corner.\n"
        "The city should narrow the road.",
        "report",
    ),
    (
        "live blog with two crashes",
        "Live: Tuesday news as it happens",
        "9:10 a.m. A cyclist was hit by a driver on Bloor Street.\n"
        "9:40 a.m. The mayor spoke about transit.\n"
        "11:05 a.m. A pedestrian was struck by an SUV near Union Station.",
        "report",
    ),
    (
        "two cars collide",
        "Two-car crash closes highway",
        "Two cars collided on Highway 401 on Friday.\nBoth drivers were taken to hospital.",
        "car_only",
    ),
    (
        "a statistic",
        "Road deaths rose last year",
        "Pedestrian deaths rose 10 per cent last year, the city says.\n"
        "Drivers and cars are getting bigger.",
        "none",
    ),
    (
        "baseball",
        "Jays win in extra innings",
        "He hit a home run in the ninth and struck out twice.\n"
        "The team bus left for the airport after the game.",
        "none",
    ),
    (
        "stock market",
        "Markets crash on rate fears",
        "Stocks crashed on Monday as car makers and truck makers led the losses.\n"
        "Investors were hit hard.",
        "none",
    ),
    (
        "weather",
        "Storm hits the coast",
        "The storm hit the coast on Sunday and struck several towns.\n"
        "Drivers were told to stay off the roads.",
        "none",
    ),
    (
        "labour strike",
        "Transit workers strike",
        "Bus drivers went on strike on Monday.\nThe strike hit commuters across the city.",
        "none",
    ),
    (
        "plane crash",
        "Small plane crashes near airport",
        "A small plane crashed near the airport on Saturday.\n"
        "The pilot was taken to hospital by car.",
        "none",
    ),
    (
        "bottle attack on a bus",
        "Man hurt in assault on bus",
        "A man was hit with a bottle on a bus.",
        "none",
    ),
    (
        "stabbing beside a car",
        "Man stabbed in parking lot",
        "A man was stabbed beside a parked car. He was struck several times with a knife.",
        "none",
    ),
]


@pytest.mark.parametrize("name,title,text,expected", PAGES, ids=[p[0] for p in PAGES])
def test_page_result(nlp, name, title, text, expected):
    out = score_page(nlp, nlp, title, text)
    assert out["page"] == expected
    if expected == "report":
        assert out["sentences"] and out["summary"]["body"]["n"] >= 0
    else:
        assert out["sentences"] == [] and out["summary"] is None


def check(nlp, text: str) -> tuple[bool, bool]:
    sent = nlp(text)[:]
    imp = rules.find_impact(sent)
    return is_party_sentence(sent, imp), is_near_miss(sent, imp)


@pytest.mark.parametrize(
    "text",
    [
        "A driver struck a man.",
        "A car swerved and hit a cyclist.",
        "A driver collided with a cyclist.",
        "A man struck her with his car.",
        "A cyclist was struck with such force that she was thrown.",
        "A woman was hit while walking with her dog.",
        "A man was struck on Bloor Street.",
        "A cyclist is in hospital after a crash on Bloor.",
        # "struck and killed": the parser hangs the object or the by-phrase on "killed"
        "A driver struck and killed a pedestrian.",
        "An SUV struck and killed a cyclist.",
        "A pedestrian was struck and killed by a bus.",
        "He struck and killed a pedestrian.",
        "Police say he hit and seriously injured a woman on Queen Street.",
        "A man was struck and killed by an SUV.",
    ],
)
def test_sentence_is_kept(nlp, text):
    assert check(nlp, text) == (True, False)


@pytest.mark.parametrize(
    "text",
    [
        "A man was hit with a bottle on a bus.",
        "He was struck several times with a knife.",
        "The batter hit a home run as fans watched.",
        "The crash in the markets surprised the woman.",
    ],
)
def test_sentence_without_a_road_party_is_dropped(nlp, text):
    assert check(nlp, text)[0] is False


def test_near_miss_is_dropped(nlp):
    assert check(nlp, "A car almost struck a cyclist on Bloor.")[1] is True


@pytest.mark.parametrize(
    "text",
    [
        "A cyclist was hit and nearly killed on Bloor.",
        "A pedestrian was struck nearly three hours later.",
    ],
)
def test_adverb_on_another_word_is_not_a_near_miss(nlp, text):
    assert check(nlp, text)[1] is False


def test_headline_typed_in_capitals_is_a_crash_sentence(nlp):
    title = "CYCLIST STRUCK BY SUV NEAR TTC STOP ON BLOOR STREET"
    out = score_page(nlp, nlp, title, "A cyclist was struck by an SUV on Bloor Street.")
    head = [s for s in out["sentences"] if s["part"] == "headline"]
    assert head and head[0]["text"] == title
    assert head[0]["labels"]["hitter"][0] == "vehicle"
    # spans point into the original text
    for sp in head[0]["spans"]:
        assert title[sp["start"] : sp["end"]].isupper()


def test_capitals_headline_that_the_parser_misses_without_recasing(nlp):
    # bug 5: the small parser tags words typed in capitals as proper nouns
    title = "PEDESTRIAN DEAD AFTER BEING HIT BY VEHICLE IN SCARBOROUGH"
    body = "A pedestrian was hit by a vehicle in Scarborough."
    assert [s for s in score_article(nlp, nlp, title, body) if s["part"] == "headline"] == []
    out = score_page(nlp, nlp, title, body)
    (head,) = [s for s in out["sentences"] if s["part"] == "headline"]
    assert head["text"] == title and head["labels"]["hitter"][0] == "vehicle"


def test_recasing_never_changes_length():
    assert _recased("CYCLIST STRUCK") == "Cyclist struck"
    assert _recased("Cyclist struck") == "Cyclist struck"
    assert _recased("İSTANBUL CRASH") == "İSTANBUL CRASH"  # lower-casing İ adds a character
    assert _recased("12:05") == "12:05"
    assert _recased("Ⅷ") == "Ⅷ"  # a letter whose lower case is not a letter position


def test_struck_and_killed_with_a_pronoun_subject_gets_a_report(nlp):
    out = score_page(
        nlp,
        nlp,
        "Man charged after fatal crash",
        "Police say he struck and killed a pedestrian on Main Street. He drove a pickup truck.",
    )
    assert out["page"] == "report"


def test_a_second_verb_with_its_own_subject_adds_no_party(nlp):
    # "the crowd cheered a cyclist" is another clause, not part of the hit
    sent = nlp("The ball hit the wall and the crowd cheered a cyclist.")[:]
    assert not is_party_sentence(sent, rules.find_impact(sent))


def test_a_joined_verb_that_is_not_about_harm_adds_no_party(nlp):
    # "replace them" is not part of a collision
    sent = nlp("Lawyers asked the court to strike down parts of the law and replace them.")[:]
    imp = rules.find_impact(sent)
    assert imp.verb is not None and not is_party_sentence(sent, imp)


@pytest.mark.parametrize(
    "text",
    [
        "A man was struck by gunfire on Friday night.\nA dark car was seen leaving.",
        "A girl was hit by a stray bullet while sitting in an SUV.",
        "An officer's shot struck a man in a van.",
        "A woman was hit by shrapnel.\nCars burned on the street.",
        "A cyclist was struck by lightning on the ridge.\nHis car was parked below.",
        "A man was struck by a bolt of lightning beside his truck.",
        "A tornado struck a woman near her van.",
        "Lightning struck a cyclist near a car.",
        "Hurricane Milton hit a pedestrian and his car.",
        "A man was hit by stray gunfire near a bus.",
    ],
)
def test_a_shooting_or_a_storm_is_not_a_road_collision(nlp, text):
    out = score_page(nlp, nlp, "Tuesday news", text)
    assert out["page"] == "none" and out["sentences"] == []


@pytest.mark.parametrize(
    "text",
    [
        "A man was struck by a car during a lightning storm.",
        "A woman was struck by a snow plow.\nThe driver stayed.",
        "A driver fleeing gunfire struck a pedestrian on Main Street.",
        "A pedestrian was struck by a Honda Civic.\nThe driver stayed.",
        # a car, a team or a person named after one
        "A Chevrolet Bolt struck and killed a cyclist in Oakland on Friday.\nThe driver stayed.",
        "A cyclist was struck by a Bolt EV on Friday.\nThe driver stayed.",
        "A Ford F-150 Lightning struck a pedestrian.\nThe driver stopped.",
        "A Tampa Bay Lightning forward struck a cyclist with his car.",
        "A Seattle Storm player hit a pedestrian with her car.",
        "A storm chaser hit a pedestrian with his truck.",
    ],
)
def test_a_vehicle_in_a_storm_or_near_gunfire_is_a_road_collision(nlp, text):
    assert score_page(nlp, nlp, "Tuesday news", text)["page"] == "report"


# Widened after the page check on the study's articles (D-115): a named victim, a group
# of people, and a relative clause. All sentences are made up.
@pytest.mark.parametrize(
    "text",
    [
        "Maria Lopez, 54, was struck and killed in a hit-and-run on Main Street.",
        "Police say Daniel Wu was hit in a crash on King Street.",
        "Maria Lopez was struck by a pickup truck.",
        "Maria Lopez was struck by a driver who left the scene.",
        "He struck a crowd of pedestrians.",
        "She hit a group of cyclists on Bloor Street.",
        "He struck a group of people outside the mall.",
        "Three pedestrians who were struck are in hospital.",
        "Police have named the two people who were hit.",
    ],
)
def test_named_group_and_relative_clause_sentences_are_kept(nlp, text):
    assert check(nlp, text) == (True, False)


@pytest.mark.parametrize(
    "text",
    [
        # a name alone: no vehicle or driver shown hitting, and not called a crash
        "Maria Lopez was struck on Tuesday night.",
        "Maria Lopez was struck by a falling branch.",
        "The strike hit a group of companies.",
        "The storm struck a number of towns.",
        "The towns that were hit are without power.",
    ],
)
def test_names_groups_and_relative_clauses_without_a_road_party_are_dropped(nlp, text):
    assert check(nlp, text)[0] is False


# --- small-parser hitter fixes, in the extension only (D-131). Sentences are made up. ------


def page(nlp, text):
    title = "Pedestrian struck by driver downtown"
    return score_page(nlp, nlp, title, text + "\nA driver struck a pedestrian on Main Street.")


def first(nlp, text):
    return page(nlp, text)["sentences"][1]


def test_a_dateline_city_is_not_the_hitter(nlp):
    d = first(nlp, "DETROIT — A bus driver is charged after striking a pedestrian.")
    assert d["labels"]["hitter"][0] == "driver"
    span = next(s for s in d["spans"] if s["pattern"] == "hitter")
    assert d["text"][span["start"] : span["end"]] == "A bus driver"
    assert "  " not in d["labels"]["hitter"][1]


def test_a_dateline_with_a_wire_tag_is_not_the_hitter(nlp):
    d = first(nlp, "GOODYEAR, Ariz. (AP) — A driver hit a cyclist on Tuesday.")
    assert d["labels"]["hitter"][0] == "driver"


def test_a_place_is_not_the_hitter(nlp):
    d = first(nlp, "A cyclist was struck by the road on Tuesday.")
    assert d["labels"]["hitter"][0] == "unclear"
    assert d["patterns"]["unclear"] and not d["patterns"]["other_agent"]
    assert d["suggestions"] == []


def test_the_vehicle_in_a_vehicle_phrase_is_the_hitter(nlp):
    d = first(nlp, "A woman is dead after being struck by a car speeding through an intersection.")
    assert d["labels"]["hitter"][0] == "vehicle"
    assert d["patterns"]["driver_as_vehicle"] and not d["patterns"]["other_agent"]
    span = next(s for s in d["spans"] if s["pattern"] == "hitter")
    assert d["text"][span["start"] : span["end"]] == "car"


def test_an_age_between_the_driver_and_who_is_not_the_hitter(nlp):
    d = first(nlp, "A driver, in his 20s, who allegedly struck pedestrians, has been charged.")
    assert d["labels"]["hitter"][0] == "driver"


def test_a_make_with_no_vehicle_word_stays_other(nlp):
    d = first(nlp, "A pedestrian was struck by a Honda Civic.")
    assert d["labels"]["hitter"][0] == "other"


@pytest.mark.parametrize(
    "text",
    [
        "During the struggle, an officer struck the woman.",
        "A man hit a pedestrian during a fight outside the bar.",
        "Police say he struck a woman and was arrested for assault.",
    ],
)
def test_an_arrest_assault_or_fight_with_a_bare_person_hitting_is_dropped(nlp, text):
    assert text not in [d["text"] for d in page(nlp, text)["sentences"]]


@pytest.mark.parametrize(
    "text",
    [
        # a vehicle or driving in the sentence: a road collision
        "A man was arrested after he struck a cyclist with his car.",
        "A man driving a van struck a pedestrian and was arrested.",
        # no bare person hitting
        "A driver was arrested after striking a pedestrian.",
        "A pedestrian was struck during a fight between two drivers.",
        # a bare person hitting, and no arrest, assault or fight
        "A man struck a woman at the crosswalk.",
    ],
)
def test_a_road_collision_is_not_dropped(nlp, text):
    assert text in [d["text"] for d in page(nlp, text)["sentences"]]

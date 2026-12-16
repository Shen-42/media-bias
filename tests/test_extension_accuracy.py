"""The extension's accuracy check (eval/extension_rows.py) and the file the popup reads."""

import json
import os

import pytest

from eval import extension_rows as er
from nlp.score import COUNTED, wilson


def flags(**on) -> dict:
    base = dict.fromkeys([*COUNTED, "driver_not_agent", "unclear", "accident_term"], False)
    return {**base, **on}


def test_groups_are_the_rows_or_the_driver_tag():
    assert er.groups_of(flags()) == ["driver"]
    assert er.groups_of(flags(driver_not_agent=True, no_agent=True)) == ["no_agent"]
    both = flags(driver_not_agent=True, driver_as_vehicle=True, vru_as_actor=True)
    assert er.groups_of(both) == ["driver_as_vehicle", "vru_as_actor"]
    assert er.GROUPS == [*COUNTED, "driver"]


def sentence(start, text, **over) -> dict:
    base = {"part": "body", "start": start, "text": text, "quoted": False, "patterns": flags()}
    return {**base, **over}


def test_counted_keeps_article_text_outside_quotes_that_is_not_unclear():
    body = [
        {"start": 0, "text": "Before."},
        {"start": 8, "text": "Hit."},
        {"start": 13, "text": "After."},
    ]
    page = {
        "page": "report",
        "sentences": [
            sentence(0, "Headline", part="headline"),
            sentence(8, "Hit."),
            sentence(13, "After.", quoted=True),
            sentence(0, "Before.", patterns=flags(unclear=True)),
        ],
    }
    assert er.counted("a1", page, body) == [
        {
            "sentence_id": "a1:b:8",
            "groups": ["driver"],
            "sentence": "Hit.",
            "before": "Before.",
            "after": "After.",
        }
    ]
    assert er.counted("a1", {"page": "none", "sentences": []}, body) == []


def rows(n: int, group: str, prefix: str = "s") -> list[dict]:
    return [
        {
            "sentence_id": f"{prefix}{i:03d}:b:0",
            "groups": [group],
            "sentence": f"{prefix} {group} {i}",
            "before": "",
            "after": "",
        }
        for i in range(n)
    ]


def test_draw_is_fixed_capped_and_skips_excluded_and_repeated_text():
    pool = rows(100, "no_agent") + rows(10, "driver")
    repeat = {**pool[0], "sentence_id": "zzz:b:0"}  # the same wire sentence in another article
    excluded = {er.norm(pool[1]["sentence"])}
    a = er.draw([*pool, repeat], excluded)
    assert a == er.draw([repeat, *reversed(pool)], excluded)
    assert len(a["no_agent"]) == er.PER_GROUP and len(a["driver"]) == 10
    assert a["other_agent"] == []
    drawn = {r["sentence_id"] for r in a["no_agent"]}
    assert pool[1]["sentence_id"] not in drawn and "zzz:b:0" not in drawn


def test_packet_hides_the_group_and_the_id():
    both = {
        "sentence_id": "x:b:5",
        "groups": ["driver_as_vehicle", "vru_as_actor"],
        "sentence": "S.",
        "before": "B.",
        "after": "A.",
    }
    sample = {g: [] for g in er.GROUPS} | {
        "driver_as_vehicle": [both],
        "vru_as_actor": [both],
        "driver": rows(3, "driver"),
    }
    pack, key = er.packet(sample)
    assert len(pack) == len(key) == 4  # a sentence drawn for two groups is one item
    assert all(set(p) == {"item", "before", "sentence", "after"} for p in pack)
    (k,) = [k for k in key if k["sentence_id"] == "x:b:5"]
    assert k["groups"] == ["driver_as_vehicle", "vru_as_actor"]
    assert pack[k["item"] - 1]["sentence"] == "S."


@pytest.mark.parametrize(
    "group,hitter,acting,true",
    [
        ("no_agent", "none", False, True),
        ("no_agent", "vehicle", False, False),
        ("driver_as_vehicle", "vehicle", False, True),
        ("driver_as_vehicle", "driver", False, False),
        ("other_agent", "other", False, True),
        ("person_not_driver", "person", False, True),
        ("person_not_driver", "driver", False, False),
        ("driver", "driver", False, True),
        ("driver", "person", False, False),
        ("vru_as_actor", "vehicle", True, True),
        ("vru_as_actor", "vru", False, True),
        ("vru_as_actor", "vehicle", False, False),
        ("driver", "unclear", False, False),
        ("no_agent", "unclear", False, False),
    ],
)
def test_statement_true(group, hitter, acting, true):
    assert er.statement_true(group, hitter, acting) is true


def test_merge_writes_one_row_per_statement_and_no_text():
    key = [
        {"item": 1, "sentence_id": "a:b:0", "groups": ["driver_as_vehicle", "vru_as_actor"]},
        {"item": 2, "sentence_id": "b:b:9", "groups": ["no_agent"]},
    ]
    answers = [
        {"item": 2, "hitter": "vehicle", "vru_as_actor": "no"},
        {"item": 1, "hitter": "vehicle", "vru_as_actor": "no"},
    ]
    assert er.merge(key, answers) == [
        {
            "sentence_id": "b:b:9",
            "group": "no_agent",
            "annotator_hitter": "vehicle",
            "annotator_vru_as_actor": "no",
            "statement_true": "no",
            "literally_true": "no",
        },
        {
            "sentence_id": "a:b:0",
            "group": "driver_as_vehicle",
            "annotator_hitter": "vehicle",
            "annotator_vru_as_actor": "no",
            "statement_true": "yes",
            "literally_true": "yes",
        },
        {
            "sentence_id": "a:b:0",
            "group": "vru_as_actor",
            "annotator_hitter": "vehicle",
            "annotator_vru_as_actor": "no",
            "statement_true": "no",
            "literally_true": "no",
        },
    ]
    with pytest.raises(SystemExit):
        er.merge(key, answers[:1])
    with pytest.raises(SystemExit):
        er.merge(key, [answers[0], {"item": 1, "hitter": "truck", "vru_as_actor": "no"}])


def checked(group: str, n: int, false: int) -> list[dict]:
    return [
        {
            "sentence_id": f"{group}{i}:b:0",
            "group": group,
            "statement_true": "no" if i < false else "yes",
            # every third sentence is from a story about Toronto
            "toronto": "yes" if i % 3 == 0 else "no",
        }
        for i in range(n)
    ]


def test_figures():
    made = (
        checked("no_agent", 60, 6) + checked("driver_as_vehicle", 60, 3) + checked("driver", 20, 1)
    )
    pop = dict.fromkeys(er.GROUPS, 0) | {"no_agent": 500, "driver_as_vehicle": 400, "driver": 100}
    f = er.figures(made, pop)
    assert f["total"] == 140
    assert f["toronto"] == 20 + 20 + 7
    lo, hi = wilson(6, 60)
    assert f["groups"]["no_agent"] == {
        "n": 60,
        "false": 6,
        "exact_false": 6,
        "all_checked": False,
        "lo": lo,
        "hi": hi,
    }
    assert f["groups"]["driver"]["all_checked"] is True
    assert f["groups"]["other_agent"] == {
        "n": 0,
        "false": 0,
        "exact_false": 0,
        "all_checked": False,
    }
    # by what the wording claims, a miss in the no-hitter row is not a false statement
    assert f["weighted"]["value"] == pytest.approx(0.4 * 3 / 60 + 0.1 * 1 / 20)
    assert f["weighted_with_misses"]["value"] == pytest.approx(
        0.5 * 6 / 60 + 0.4 * 3 / 60 + 0.1 * 1 / 20
    )
    assert f["weighted"]["lo"] <= f["weighted"]["pct"] <= f["weighted"]["hi"]


def test_accuracy_json_matches_the_committed_check():
    """accuracy.json is generated, never typed: a placeholder until
    eval/reports/extension_rows.csv exists, then the figures computed from it."""
    expected = er.accuracy()
    if os.environ.get("UPDATE_FIXTURE"):
        er.ACCURACY.write_text(json.dumps(expected, indent=2) + "\n")
    assert json.loads(er.ACCURACY.read_text()) == expected


def test_committed_check_holds_ids_and_labels_only():
    if not er.ROWS.exists():
        pytest.skip("not measured yet")
    header = er.ROWS.read_text().splitlines()[0].split(",")
    assert header == [
        "sentence_id",
        "group",
        "annotator_hitter",
        "annotator_vru_as_actor",
        "statement_true",
        "literally_true",
        "toronto",
    ]


def test_changed_groups_are_those_whose_sentences_differ():
    old = [
        {"sentence_id": "a:b:1", "groups": ["person_not_driver"]},
        {"sentence_id": "a:b:2", "groups": ["driver_as_vehicle"]},
        {"sentence_id": "a:b:3", "groups": ["no_agent"]},
    ]
    new = [
        {"sentence_id": "a:b:1", "groups": ["driver"]},
        {"sentence_id": "a:b:2", "groups": ["driver_as_vehicle"]},
        {"sentence_id": "a:b:3", "groups": ["no_agent"]},
    ]
    assert er.changed_groups(old, new) == ["person_not_driver", "driver"]
    assert er.changed_groups(old, old) == []


def test_a_second_draw_takes_only_the_changed_groups():
    rows = [
        {"sentence_id": f"a:b:{i}", "groups": [g], "sentence": f"Sentence {g} {i}."}
        for g in er.GROUPS
        for i in range(5)
    ]
    out = er.draw(rows, set(), groups=["driver"])
    assert len(out["driver"]) == 5
    assert all(out[g] == [] for g in er.GROUPS if g != "driver")


@pytest.mark.parametrize(
    "group,hitter,acting,true",
    [
        # imprecise but true is not false (D-133): "it" that is a vehicle is still
        # "something other than a person"; a scooter rider is still a person
        ("other_agent", "vehicle", False, True),
        ("other_agent", "other", False, True),
        ("other_agent", "driver", False, False),
        ("other_agent", "person", False, False),
        ("other_agent", "unclear", False, False),
        ("person_not_driver", "vru", False, True),
        ("person_not_driver", "person", False, True),
        ("person_not_driver", "driver", False, False),
        ("person_not_driver", "other", False, False),
        # no one is shown hitting in a sentence that describes no collision
        ("no_agent", "unclear", False, True),
        ("no_agent", "none", False, True),
        ("no_agent", "vehicle", False, False),
        # the other rows have no looser true reading
        ("driver_as_vehicle", "vehicle", False, True),
        ("driver_as_vehicle", "driver", False, False),
        ("driver_as_vehicle", "other", False, False),
        ("driver", "driver", False, True),
        ("driver", "person", False, False),
        ("vru_as_actor", "vru", False, True),
        ("vru_as_actor", "other", False, False),
        ("vru_as_actor", "person", True, True),
    ],
)
def test_literally_true(group, hitter, acting, true):
    assert er.literally_true(group, hitter, acting) is true


def test_literally_true_never_makes_an_exactly_true_statement_false():
    for g in er.GROUPS:
        for h in er.HITTERS:
            for acting in (True, False):
                if er.statement_true(g, h, acting):
                    assert er.literally_true(g, h, acting)


def test_figures_use_the_literal_verdict_and_keep_the_exact_one():
    made = checked("other_agent", 60, 15)
    for r in made[:10]:  # ten of the fifteen are a vehicle, e.g. "it"
        r["annotator_hitter"], r["literally_true"] = "vehicle", "yes"
    for r in made[10:]:
        r["literally_true"] = r["statement_true"]
    pop = dict.fromkeys(er.GROUPS, 0) | {"other_agent": 100}
    f = er.figures(made, pop)
    assert f["groups"]["other_agent"]["false"] == 5
    assert f["groups"]["other_agent"]["exact_false"] == 15
    assert f["weighted"]["value"] == pytest.approx(5 / 60)
    assert f["exact"]["weighted"]["value"] == pytest.approx(15 / 60)


def test_all_checked_goes_by_the_draw_not_by_the_rows_left():
    # 60 were drawn and one later moved to another row: the row was not exhausted
    made = checked("no_agent", 59, 4) + checked("driver", 15, 1)
    pop = dict.fromkeys(er.GROUPS, 0) | {"no_agent": 500, "driver": 100}
    f = er.figures(made, pop, drawn={"no_agent": 60, "driver": 16})
    assert f["groups"]["no_agent"]["all_checked"] is False
    assert f["groups"]["driver"]["all_checked"] is True


def test_counted_headlines_keeps_headlines_outside_quotes_that_are_not_unclear():
    page = {
        "page": "report",
        "sentences": [
            sentence(0, "Cyclist struck", part="headline"),
            sentence(0, "‘He was hit’: witness", part="headline", quoted=True),
            sentence(0, "Something hit rider", part="headline", patterns=flags(unclear=True)),
            sentence(8, "Hit."),
        ],
    }
    assert er.counted_headlines("a1", page) == [
        {
            "sentence_id": "a1:h:0",
            "groups": ["driver"],
            "sentence": "Cyclist struck",
            "before": "",
            "after": "",
        }
    ]
    assert er.counted_headlines("a1", {"page": "none", "sentences": []}) == []


def test_headline_draw_is_random_over_all_groups_and_skips_excluded_and_repeated_text():
    pool = rows(100, "no_agent") + rows(100, "driver_as_vehicle", "v")
    repeat = {**pool[0], "sentence_id": "zzz:h:0"}
    excluded = {er.norm(pool[1]["sentence"])}
    a = er.draw_headlines([*pool, repeat], excluded)
    assert a == er.draw_headlines([repeat, *reversed(pool)], excluded)
    assert len(a) == er.HEADLINE_SAMPLE == 60
    ids = {r["sentence_id"] for r in a}
    assert pool[1]["sentence_id"] not in ids and "zzz:h:0" not in ids
    # not a fixed number per group
    assert {g for r in a for g in r["groups"]} == {"no_agent", "driver_as_vehicle"}
    assert len(er.draw_headlines(pool[:10], set())) == 10


def test_headline_figures_count_tags_by_the_literal_verdict():
    def row(i, group, true):
        return {"sentence_id": f"a{i}:h:0", "group": group, "literally_true": true}

    made = [row(i, "driver_as_vehicle", "yes") for i in range(8)]
    made += [row(8, "no_agent", "no"), row(8, "vru_as_actor", "yes")]
    h = er.headline_figures(made)
    assert (h["headlines"], h["n"], h["false"]) == (9, 10, 1)
    assert (h["lo"], h["hi"]) == wilson(1, 10)
    assert h["groups"]["no_agent"] == {"n": 1, "false": 1}


def test_committed_headline_check_holds_ids_and_labels_only():
    import csv

    with open(er.HEADLINES) as f:
        table = list(csv.DictReader(f))
    assert len({r["sentence_id"] for r in table}) == er.HEADLINE_SAMPLE
    assert all(r["sentence_id"].split(":")[1] == "h" for r in table)
    assert set(table[0]) == {
        "sentence_id",
        "group",
        "annotator_hitter",
        "annotator_vru_as_actor",
        "statement_true",
        "literally_true",
        "toronto",
    }
    with open(er.ROWS) as f:
        assert not {r["sentence_id"] for r in table} & {r["sentence_id"] for r in csv.DictReader(f)}

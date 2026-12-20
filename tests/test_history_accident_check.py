"""The charge-name check on older text: strata, the draw, the packet, merge and report."""

import csv
import json

import pytest

from common import db
from eval import history_accident_check as h
from tests.test_accident_trend import _corpus, _sent, _text


def test_charge_pattern_d69_positive_and_negative():
    assert h.in_charge_pattern("He is charged with failing to remain at the scene of an accident.")
    assert not h.in_charge_pattern("The accident closed the road for hours.")


def test_charge_pattern_d108_needs_a_charge_cue_before_it():
    assert h.in_charge_pattern("She was charged with leaving the scene of an accident.")
    assert not h.in_charge_pattern("The driver fled the scene of the accident, police said.")


def test_stratum_goes_by_what_the_rules_did():
    assert h.stratum("The accident closed the road.", counted=True) == "counted"
    assert h.stratum("Charged with fail to stop after an accident.", counted=False) == (
        "charge_excluded"
    )
    assert h.stratum("It was no accident, the coach said of the win.", counted=False) == "neither"
    # a sentence the rules counted stays `counted` even if a charge pattern is present
    assert h.stratum("Charged with fail to remain at the scene of an accident.", True) == "counted"


def _pop(n_counted=150, n_excluded=7, n_neither=5):
    return (
        [(f"c{i:03}", f"counted {i}", "counted") for i in range(n_counted)]
        + [(f"e{i:03}", f"excluded {i}", "charge_excluded") for i in range(n_excluded)]
        + [(f"n{i:03}", f"neither {i}", "neither") for i in range(n_neither)]
    )


def test_draw_caps_each_stratum_takes_a_small_one_whole_and_repeats():
    first = h.draw(_pop())
    names = [r[2] for r in first]
    assert names.count("counted") == h.PER_STRATUM and names.count("charge_excluded") == 7
    assert "neither" not in names
    assert h.draw(list(reversed(_pop()))) == first  # same draw whatever the input order


def _local(tmp_path, picked):
    with open(tmp_path / "key.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["item", "sentence_id", "stratum"])
        w.writerows((i, sid, name) for i, (sid, _, name) in enumerate(picked, 1))
    with open(tmp_path / "population.csv", "w", newline="") as f:
        csv.writer(f).writerows([["stratum", "size"], ["counted", 40], ["charge_excluded", 2]])
        csv.writer(f).writerow(["neither", 9])


def _answers(tmp_path, rows):
    with open(tmp_path / "annot.jsonl", "w") as f:
        for item, charge, crash in rows:
            f.write(json.dumps({"item": item, "charge_name": charge, "accident_for_crash": crash}))
            f.write("\n")


PICKED = [
    ("s1", "t", "counted"),
    ("s2", "t", "counted"),
    ("s3", "t", "counted"),
    ("s4", "t", "charge_excluded"),
    ("s5", "t", "charge_excluded"),
]


def test_merge_writes_ids_and_labels_only(tmp_path):
    _local(tmp_path, PICKED)
    _answers(tmp_path, [(i, "no", "yes") for i in range(1, 6)])
    labels = tmp_path / "labels.csv"
    assert h.merge(tmp_path, labels) == 0
    rows = list(csv.DictReader(open(labels)))
    assert list(rows[0]) == ["sentence_id", "stratum", "charge_name", "accident_for_crash"] + [
        "annotator"
    ]
    assert {r["annotator"] for r in rows} == {"claude-subagent"} and len(rows) == 5


def test_merge_reads_an_answers_file_kept_outside_the_local_folder(tmp_path):
    _local(tmp_path, PICKED)
    elsewhere = tmp_path / "elsewhere"
    elsewhere.mkdir()
    _answers(elsewhere, [(i, "yes", "no") for i in range(1, 6)])
    labels = tmp_path / "labels.csv"
    with pytest.raises(FileNotFoundError):  # the default path has no answers
        h.merge(tmp_path, labels)
    assert h.merge(tmp_path, labels, elsewhere / "annot.jsonl") == 0
    assert {r["charge_name"] for r in csv.DictReader(open(labels))} == {"yes"}


def test_main_passes_the_answers_option_to_merge(tmp_path, monkeypatch):
    seen = []
    monkeypatch.setattr(h, "merge", lambda **kw: seen.append(kw) or 0)
    assert h.main(["merge", "--answers", str(tmp_path / "a.jsonl")]) == 0
    assert h.main(["merge"]) == 0
    assert seen == [{"answers": tmp_path / "a.jsonl"}, {"answers": None}]


@pytest.mark.parametrize(
    "answers",
    [
        [(i, "maybe", "yes") for i in range(1, 6)],  # a value that is not yes or no
        [(i, "no", "yes") for i in range(1, 5)],  # an item left out
        [(i, "no", "yes") for i in range(1, 7)],  # an item that was never asked
    ],
)
def test_merge_rejects_bad_answers(tmp_path, answers):
    _local(tmp_path, PICKED)
    _answers(tmp_path, answers)
    with pytest.raises(ValueError):
        h.merge(tmp_path, tmp_path / "labels.csv")


def test_is_error_by_stratum():
    def row(name, charge, crash):
        return {"stratum": name, "charge_name": charge, "accident_for_crash": crash}

    assert not h.is_error(row("counted", "no", "yes"))
    assert h.is_error(row("counted", "yes", "yes"))  # a charge name was counted
    assert h.is_error(row("counted", "no", "no"))  # not about a road crash
    assert h.is_error(row("charge_excluded", "no", "yes"))  # wrongly excluded
    assert not h.is_error(row("charge_excluded", "yes", "no"))
    assert not h.is_error(row("charge_excluded", "no", "no"))


def test_report_on_a_hand_built_merge(tmp_path):
    _local(tmp_path, PICKED)
    _answers(tmp_path, [(1, "yes", "no"), (2, "no", "yes"), (3, "no", "yes")] + [
        (4, "yes", "no"),
        (5, "no", "yes"),
    ])  # fmt: skip
    h.merge(tmp_path, tmp_path / "labels.csv")
    out = tmp_path / "reports" / "check.csv"
    assert h.report(tmp_path, tmp_path / "labels.csv", out) == 0
    rows = {r["stratum"]: r for r in csv.DictReader(open(out))}
    c = rows["counted"]
    assert (c["size"], c["sampled"], c["errors"], c["share"]) == ("40", "3", "1", "0.3333")
    assert float(c["wilson_lo"]) < 1 / 3 < float(c["wilson_hi"]) and c["implied"] == "13.3"
    assert (rows["charge_excluded"]["errors"], rows["charge_excluded"]["implied"]) == ("1", "1.0")
    assert rows["neither"]["size"] == "9" and rows["neither"]["sampled"] == "0"


def _databases(tmp_path):
    charge = "He is charged with fail to remain at the scene of an accident."
    hist = [
        ("h1", "citynews", "2019-02-01", _text(1), [_sent("true", text="An accident shut it.")]),
        ("h2", "citynews", "2019-05-01", _text(2), [_sent("true", "quoted", text="An accident.")]),
        ("h3", "global", "2020-03-01", _text(3), [_sent(text="A crash closed the road.")]),
        (
            "h5",
            "global",
            "2021-03-01",
            _text(5),
            [_sent(text=charge), _sent(part="headline", text="No accident, coach says of the win")],
        ),
    ]
    main = [
        ("m1", "citynews", "2023-01-01", _text(8), [_sent()]),
        ("m2", "global", "2025-06-01", _text(9), [_sent()]),
    ]
    return (
        _corpus(str(tmp_path / "history.sqlite"), hist),
        _corpus(str(tmp_path / "main.sqlite"), main),
    )


def test_population_leaves_out_quotes_and_sentences_without_the_word(tmp_path):
    hist, _ = _databases(tmp_path)
    pop = h.population(db.connect(hist))
    assert sorted((sid.split(":")[0], name) for sid, _, name in pop) == [
        ("h1", "counted"),
        ("h5", "charge_excluded"),
        ("h5", "neither"),
    ]


def test_sample_packet_has_no_sentence_id_and_no_stratum(tmp_path):
    hist, main = _databases(tmp_path)
    local = tmp_path / "local"
    assert h.sample(hist, main, local) == 0
    packet = [json.loads(line) for line in open(local / "packet.jsonl")]
    assert [sorted(p) for p in packet] == [["item", "text"]] * 2
    assert sorted(p["item"] for p in packet) == [1, 2]
    key = list(csv.DictReader(open(local / "key.csv")))
    assert {k["stratum"] for k in key} == {"counted", "charge_excluded"}
    assert dict(csv.reader(open(local / "population.csv")))["neither"] == "1"


def test_sample_refuses_an_incomplete_corpus(tmp_path, capsys):
    hist, main = _databases(tmp_path)
    con = db.connect(hist)
    con.execute("UPDATE discovered_urls SET status='new' WHERE outlet='global'")
    con.commit()
    assert h.sample(hist, main, tmp_path / "local") == 1
    assert not (tmp_path / "local").exists()

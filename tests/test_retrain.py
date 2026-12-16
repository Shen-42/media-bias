from nlp.labeling.retrain import compare


def test_compare_accepts_a_close_match():
    stored = [True] * 100 + [False] * 900
    new = [True] * 99 + [False] * 901
    r = compare(stored, new)
    assert r["accepted"] and r["yes_found"] == 0.99 and round(r["same"], 3) == 0.999


def test_compare_rejects_when_stored_yes_labels_are_missed():
    stored = [True] * 100 + [False] * 9900
    new = [True] * 90 + [False] * 9910
    r = compare(stored, new)
    assert r["same"] >= 0.99 and not r["accepted"]


def test_compare_rejects_when_the_rate_moves():
    stored = [True] * 100 + [False] * 9900
    new = [True] * 170 + [False] * 9830
    r = compare(stored, new)
    assert r["same"] >= 0.99 and r["yes_found"] == 1.0 and not r["accepted"]

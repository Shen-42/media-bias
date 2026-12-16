"""Scoring function the browser extension runs in Pyodide (D-102, D-105)."""

import pandas as pd
import pytest
import spacy

from common import config
from nlp.score import score_article

TITLE = "Cyclist struck by driver in Toronto"
TEXT = (
    "A cyclist was struck on Bloor Street on Monday.\n"
    "“The car hit him hard,” a witness said.\n"
    "The city plans new lanes next year."
)


@pytest.fixture(scope="module")
def nlp():
    return spacy.load("en_core_web_sm")


def test_score_article_labels_crash_sentences_only(nlp):
    out = score_article(nlp, nlp, TITLE, TEXT)
    texts = [s["text"] for s in out]
    assert "The city plans new lanes next year." not in texts
    body = next(s for s in out if s["text"].startswith("A cyclist was struck"))
    assert body["labels"]["voice"][0] == "agentless_passive"
    assert body["suggestions"] and not body["quoted"]


def test_quoted_sentences_get_no_suggestions(nlp):
    out = score_article(nlp, nlp, TITLE, TEXT)
    quoted = [s for s in out if s["quoted"]]
    assert quoted and all(not s["suggestions"] for s in quoted)


def test_quoted_means_the_impact_clause_is_inside_the_quotation_marks(nlp):
    # bug 3: most of the sentence is a quote, but the crash is described outside it
    text = (
        "A cyclist was struck by a car, and police said “we are asking anyone who saw "
        "anything at all on that street on Monday night to please come forward now”."
    )
    (s,) = [x for x in score_article(nlp, nlp, "", text) if x["part"] == "body"]
    assert not s["quoted"]
    text = "“A car struck the cyclist,” a witness told reporters at the scene on Monday."
    (s,) = [x for x in score_article(nlp, nlp, "", text) if x["part"] == "body"]
    assert s["quoted"]


def test_study_reference_table_is_unchanged():
    # nlp/score.py is shared with the study through patterns() only. Local check: needs the
    # corpus, which is never committed.
    db_path = config.ROOT / "data" / "corpus.sqlite"
    if not db_path.exists():
        pytest.skip("needs data/corpus.sqlite")
    from analysis import score_reference as sr
    from common import db

    _, sents = sr.load(db.connect(None))
    sents = sr.add_patterns(sents)
    sents = sents[sents["unclear"] == 0].drop(columns=["unclear"])
    fresh = sr.reference_rates(sents).round(4)
    saved = pd.read_csv(sr.TABLES / "score_reference.csv")
    assert fresh.to_csv(index=False) == saved.to_csv(index=False)

"""Scoring function the browser extension runs in Pyodide (D-102, D-105)."""

import pytest
import spacy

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

"""Read ProQuest TDM Studio documents into the pipeline's `articles` table.

One XML file per document. Elements are found by tag name at any depth, because ProQuest
documents the tag names and not the nesting. The two `Title` elements (headline,
publication) are told apart by their parent. Only the Toronto Star, the Toronto Sun and the
Globe and Mail are stored (docs/designs/tdm-studio-bundle.md).
"""

import html
import re
import xml.etree.ElementTree as ET
from collections import Counter
from datetime import date
from pathlib import Path

OUTLETS = {
    "toronto star": "star",
    "toronto sun": "sun",
    "globe and mail": "globe",
    "globe & mail": "globe",
}
BODY_TAGS = ("FullText", "HiddenText", "Text")  # the order of ProQuest's sample notebooks
BREAK_RE = re.compile(r"<br\s*/?>|</(?:p|div|li|h[1-6])\s*>", re.I)
TAG_RE = re.compile(r"<[^>]+>")


def html_to_text(raw: str) -> str:
    """Escaped HTML to plain text, one line per paragraph (`nlp.sentences` splits per line)."""
    text = TAG_RE.sub(" ", BREAK_RE.sub("\n", html.unescape(raw)))
    lines = (
        re.sub(r"[ \t\r\f\v\xa0]+", " ", line).strip() for line in html.unescape(text).split("\n")
    )
    return "\n".join(line for line in lines if line)


def outlet_for(publication: str) -> str | None:
    name = re.sub(r"\s+", " ", publication).strip().casefold()
    return OUTLETS.get(name.removeprefix("the "))


def _first(root, tag: str) -> str:
    return next(((e.text or "").strip() for e in root.iter(tag)), "")


def _child(root, parent: str, tag: str) -> str:
    for p in root.iter(parent):
        return (p.findtext(tag) or "").strip()
    return ""


def _date(raw: str) -> str | None:
    m = re.fullmatch(r"(\d{4})-?(\d{2})-?(\d{2})", raw)
    try:
        return date(*map(int, m.groups())).isoformat() if m else None
    except ValueError:
        return None


def read(path) -> tuple[dict | None, str | None]:
    """(document, None), or (None, reason). An unmatched publication gives its title after
    the reason: `other_publication:<title>`."""
    try:
        root = ET.parse(path).getroot()
    except ET.ParseError:
        return None, "not_xml"
    goid = _first(root, "GOID")
    if not goid.isascii() or not goid.isdigit():
        return None, "no_goid"
    publication = _child(root, "PubFrosting", "Title")
    if outlet_for(publication) is None:
        return None, f"other_publication:{publication.casefold() or '(none)'}"
    published = _date(_first(root, "NumericDate"))
    if published is None:
        return None, "no_date"
    bodies = (html_to_text(e.text or "") for tag in BODY_TAGS for e in root.iter(tag))
    text = next((b for b in bodies if b), "")
    if not text:
        return None, "no_text"
    title = html_to_text(_child(root, "TitleAtt", "Title")) or None
    doc = {"goid": goid, "publication": publication, "title": title, "published": published}
    return doc | {"text": text}, None


def ingest(folder, con) -> Counter:
    """Store every readable document of the three newspapers. Returns counts keyed by
    `stored:<outlet>`, the skip reason, and `other_publication:<title>` per skipped title."""
    counts: Counter = Counter()
    for path in sorted(Path(folder).rglob("*.xml")):
        doc, reason = read(path)
        if doc is None:
            counts[reason] += 1
            if reason.startswith("other_publication:"):
                counts["other_publication"] += 1
            continue
        outlet = outlet_for(doc["publication"])
        cur = con.execute(
            "INSERT OR IGNORE INTO articles (id, outlet, url, title, published, text)"
            " VALUES (?,?,?,?,?,?)",
            (doc["goid"], outlet, f"proquest:{doc['goid']}", doc["title"], doc["published"])
            + (doc["text"],),
        )
        counts[f"stored:{outlet}" if cur.rowcount else "duplicate"] += 1
    con.commit()
    return counts

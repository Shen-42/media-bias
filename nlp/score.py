"""Score one article's text with the rule-based labeler (used by the browser extension, D-102).

Returns each crash sentence with its labels, the evidence for each label, whether it is
quoted, and rewrite suggestions for non-quoted sentences. Nothing is stored. There is no
article score or grade, because a grade hides what drove it; `summarize` gives sentence
counts with a pattern breakdown instead (docs/scoring.md, D-106).
"""

import csv
import math
import re

from collect import crash
from common import config
from nlp import lexicons, quotes, rewrite, rules, rules_fr
from nlp.sentences import CANDIDATE_RE, clean_body, split

REFERENCE = config.ROOT / "analysis" / "tables" / "score_reference.csv"
# voice values that name no agent; `nominal` counts (D-106)
NO_AGENT = {"agentless_passive", "intransitive", "nominal"}
# below this many sentences a rate is not shown, only the count (docs/scoring.md)
MIN_N_FOR_RATE = 3
HIT_AND_RUN = re.compile(r"hit[- ]and[- ]run", re.I)
PATTERNS = (
    "driver_not_agent",
    "driver_not_agent_people",
    "no_agent",
    "driver_as_vehicle",
    "other_agent",
    "person_not_driver",
    "vru_as_actor",
    "accident_term",
)
# The patterns that make up the counted group. The popup must have a row for each
# (extension/src/releaseCheck.test.ts).
COUNTED = ["no_agent", "driver_as_vehicle", "other_agent", "person_not_driver", "vru_as_actor"]


# Extension-only checks, applied before the extension reports anything. The study pipeline
# does not call anything below `_scored`; it uses nlp/sentences.py.
NEAR_MISS = {"almost", "nearly", "narrowly"}
WEAPON_VERBS = {"hit", "strike"}
WEAPON_NOUNS = {
    "bottle", "knife", "bat", "hammer", "rock", "brick", "stick", "pipe", "bar", "club",
    "glass", "fist", "weapon", "object",
}  # fmt: skip
# what a collision does to the person struck: "struck and killed", "hit and dragged"
HARM_VERBS = {"kill", "injure", "hurt", "wound", "drag", "pin", "knock", "throw", "crush", "trap"}
# "a crowd of pedestrians": the people struck are the noun after "of"
GROUP_NOUNS = {"group", "crowd", "pair", "couple", "number"}
DRIVER_OF = re.compile(r"\bdriver(s?) of\b", re.I)
# Small-parser fixes to `hitter`, in the extension only (D-131). The study's parser gets
# these right, so the shared rules stay as they are.
# "DETROIT (AP) — ": the small parser takes the dateline city as the subject
DATELINE = re.compile(
    r"^\s*[A-Z]{2,}[A-Za-z .,'’]{0,40}?(?:\([A-Za-z ./]+\)\s*)?(?:[—–]|--| - )\s*(?=[\"“'A-Z])"
)
PLACE_ENTS = {"GPE", "LOC", "FAC"}
PLACE_NOUNS = {
    "road", "street", "avenue", "highway", "intersection", "sidewalk", "crosswalk", "area",
    "city", "town",
}  # fmt: skip
AGE = re.compile(r"^\d+s?$")
# A bare person hitting in a sentence about an arrest, an assault or a fight is not a road
# collision, unless the sentence has a vehicle, a driver or driving in it.
NOT_ROAD = re.compile(
    r"\b(arrest\w*|assault\w*|fight\w*|fought|brawl\w*|altercation|struggle|scuffle|punch\w*)\b",
    re.I,
)

# Shot, thrown by a blast, or weather: a person these hit was not in a road collision.
PROJECTILES_AND_WEATHER = {
    "bullet", "gunfire", "gunshot", "shot", "shrapnel", "missile", "rocket", "drone",
    "airstrike", "lightning", "bolt", "tornado", "hurricane", "storm", "hail",
}  # fmt: skip
ALSO_NAMES = {"bolt", "lightning", "storm", "hurricane", "rocket"}  # Chevrolet Bolt, Seattle Storm


def _undated(text: str) -> str:
    """The sentence with its dateline blanked out, so every offset stays the same."""
    m = DATELINE.match(text)
    return " " * m.end() + text[m.end() :] if m else text


def _small_parser_hitter(sent, imp):
    """(token, kind) where the small parser picks the wrong hitter, else None.

    A place cannot be the one hitting. In "struck by a car speeding through the lights" the
    parser makes "speeding" the head, so the vehicle beside it is used. In "a driver, in his
    20s, who struck" it ties "who" to the age, so the road user before it is used."""
    v = imp.verb
    voice = rules.voice(sent)[0]
    if v is None or voice in rules.NO_AGENT_VOICES:
        return None
    h = rules._agent(v) if voice == "passive_with_agent" else rules._subject(imp, sent)
    tok, kind = rules._resolve_hitter(h)
    if kind != "other" or tok is None:
        return None
    for c in tok.children:
        if c.dep_ in ("compound", "nsubj", "nmod") and rules.category(c) in ("vehicle", "driver"):
            return rules._resolve_hitter(c)
    if AGE.match(tok.text):
        for t in reversed(sent.doc[sent.start : tok.i]):
            if rules.category(t) in ("driver", "vehicle", "vru", "person"):
                return rules._resolve_hitter(t)
    if tok.ent_type_ in PLACE_ENTS or tok.lemma_.lower() in PLACE_NOUNS:
        return tok, "unclear"
    return None


def _hit_by_projectile_or_weather(d: dict, sent) -> bool:
    # "person": the small parser takes "stray gunfire" for a name
    if d["labels"].get("hitter", [""])[0] not in ("other", "person"):
        return False
    imp = rules.find_impact(sent)
    hit = hitter_token(sent, imp)
    if hit is None:
        return False
    phrase = _phrase(hit)
    first = next((t for t in phrase if t.dep_ != "det"), hit)

    def name(t) -> bool:  # capitalised after another word: "Ford Lightning", not "Lightning"
        return (
            t.lower_.removesuffix("s") in ALSO_NAMES
            and t.text[0].isupper()
            and (t.i != first.i or (t.text == "Bolt" and first.i > phrase[0].i))  # "a Bolt EV"
        )

    if not any(t.lemma_.lower() in PROJECTILES_AND_WEATHER and not name(t) for t in phrase):
        return False
    # "A storm chaser hit a pedestrian with his truck"
    if hit.i < imp.verb.i and any(
        t.lower_ == "with" and any(rules.category(c) == "vehicle" for c in t.children)
        for t in sent
        if t.i > imp.verb.i
    ):
        return False
    # "A driver fleeing gunfire struck a pedestrian": the small parser makes gunfire the subject
    return hit.i > imp.verb.i or not any(
        rules.category(t) in ("vehicle", "driver") for t in sent.doc[: hit.i]
    )


def is_not_road_collision(d: dict, sent) -> bool:
    """A bullet or a storm is shown hitting. Or a bare person is, and the sentence is about an
    arrest, an assault or a fight with no vehicle, driver or driving in it."""
    if _hit_by_projectile_or_weather(d, sent):
        return True
    if d["labels"].get("hitter", [""])[0] != "person" or not NOT_ROAD.search(d["text"]):
        return False
    return not any(
        rules.category(t) in ("vehicle", "driver")
        or t.lemma_.lower() in lexicons.DRIVE_LEMMAS
        or t.lower_ in lexicons.DRIVE_LEMMAS
        for t in sent
    )


def _recased(text: str) -> str:
    """A sentence typed in capitals, lower-cased with a capital first letter so the parser
    can read it. The original is returned when that would change its length."""
    if not any(c.isalpha() for c in text) or any(c.islower() for c in text):
        return text
    low = text.lower()
    i = next((k for k, c in enumerate(low) if c.isalpha()), None)
    if i is None or len(low) != len(text):
        return text
    out = low[:i] + low[i].upper() + low[i + 1 :]
    return out if len(out) == len(text) else text


# The quotations quotes.quote_spans finds, and before them a straight mark right after a digit.
INCH_OR_QUOTE = re.compile(r'(?<=\d)"|("[^"\n]*"?|“[^”\n]*”?|«[^»\n]*»?)')


def _without_inch_marks(text: str) -> str:
    """The text with the mark of 6'2" blanked out, so it does not open a quotation. A mark
    that closes one ("He was 19") stays, and so does every offset."""
    return INCH_OR_QUOTE.sub(lambda m: m[1] or " ", text)


def _scored(nlp_sm, nlp_trf, title: str, text: str, lang: str = "en", recase: bool = False):
    """Each crash sentence as (result dict, parsed sentence, impact)."""
    R, cand = (rules_fr, rules_fr.CANDIDATE_RE) if lang == "fr" else (rules, CANDIDATE_RE)
    body = clean_body(title, text)
    spans = {
        "headline": quotes.quote_spans(_without_inch_marks(title or "")),
        "body": quotes.quote_spans(_without_inch_marks(body)),
    }
    for s in split(nlp_sm, title, body):
        if not cand.search(s["text"]):
            continue
        sent = nlp_trf(_undated(_recased(s["text"])) if recase else s["text"])[:]
        ok, why = R.is_crash_sentence(sent)
        if not ok:
            continue
        start, end = (0, len(s["text"])) if s["part"] == "headline" else (s["start"], s["end"])
        # quoted when the impact clause is inside quotation marks, as in nlp/sentences.py (D-11)
        imp = R.find_impact(sent)
        impact_range = None
        if imp.verb is not None:
            a, b = imp.tokens[0].idx, imp.tokens[-1].idx + len(imp.tokens[-1])
            impact_range = (start + a, start + b)
        quoted = quotes.is_quoted(start, end, spans[s["part"]], impact_range)
        labels = {k: [str(v).lower(), ev] for k, (v, ev) in R.label_crash_sentence(sent).items()}
        fixed = _small_parser_hitter(sent, imp) if recase else None
        if fixed is not None:
            tok, kind = fixed
            words = " ".join(t.text for t in _phrase(tok))
            labels["hitter"] = [
                kind,
                f"a place cannot be the one hitting ('{words}')"
                if kind == "unclear"
                else f"'{words}' is shown hitting",
            ]
        if recase and "hitter" in labels:
            labels["hitter"][1] = re.sub(r"\s+", " ", labels["hitter"][1]).replace("' ", "'", 1)
        hit_kind = labels["hitter"][0] if fixed is not None else None
        flags = patterns(labels)
        found = phrase_spans(sent, flags, fixed) if lang == "en" else []
        for sp in found:
            if sp["pattern"] == "hitter":
                sp["text"] = s["text"][sp["start"] : sp["end"]]
        yield (
            {
                "part": s["part"],
                "text": s["text"],
                # position in the cleaned article text (0 for the headline)
                "start": s["start"],
                "end": s["end"],
                "why": why,
                "quoted": quoted,
                "labels": labels,
                "patterns": flags,
                # rewrites are English-only and never offered for a source's own words
                "suggestions": []
                if quoted or lang != "en"
                else rewrite.suggest(sent, hit=hit_kind),
                # where each matched pattern sits in the sentence, for in-page highlights
                "spans": found,
            },
            sent,
            imp,
        )


def score_article(nlp_sm, nlp_trf, title: str, text: str, lang: str = "en") -> list[dict]:
    return [d for d, _, _ in _scored(nlp_sm, nlp_trf, title, text, lang)]


def _joined_verbs(v) -> list:
    """Harm verbs joined to the impact verb that share its subject: "struck and killed".
    The parser hangs the object ("a pedestrian") or the by-phrase on the last of them."""
    out, todo = [], [v]
    while todo:
        for c in todo.pop().children:
            if (
                c.dep_ == "conj"
                and c.lemma_.lower() in HARM_VERBS
                and not any(g.dep_ in ("nsubj", "nsubjpass") for g in c.children)
            ):
                out.append(c)
                todo.append(c)
    return out


def _stands_for(t):
    """The noun a party word stands for: "pedestrians who were struck" is about the
    pedestrians, and "a crowd of pedestrians" is about them too."""
    if t.lower_ in rules.RELATIVE and t.head.dep_ in ("relcl", "acl") and t.head.head is not t.head:
        t = t.head.head
    if t.lemma_.lower() in GROUP_NOUNS:
        for c in t.children:
            if c.dep_ == "prep" and c.lower_ == "of":
                return next((g for g in c.children if g.dep_ == "pobj"), t)
    return t


def _is_name(t) -> bool:
    return t.ent_type_ == "PERSON" and not any(c.dep_ == "det" for c in t.children)


def _parties(sent, imp) -> tuple:
    """(subject, parties to the collision, the struck). The parties are the impact verb's
    subject, objects and by-agent, with those of the verbs joined to it. The struck are
    the objects, and the subject of a passive."""
    v = imp.verb
    subj = rules._subject(imp, sent)
    objects = list(rules._objects(v))
    agents = []
    for j in _joined_verbs(v):
        objects += [c for c in j.children if c.dep_ in ("dobj", "obj", "dative")]
        agents += [a for a in [rules._agent(j)] if a is not None]
    parties = [*rules._parties(imp), *([subj] if subj is not None else []), *objects, *agents]
    struck = list(objects)
    if subj is not None and rules.is_passive(v, bool(rules._objects(v))):
        struck.append(subj)
    return subj, [_stands_for(t) for t in parties], [_stands_for(t) for t in struck]


def is_party_sentence(sent, imp) -> bool:
    """A road user is a party to the collision: subject, object or by-agent of the impact
    verb. A person merely mentioned elsewhere in the sentence does not count."""
    v = imp.verb
    if v is None:
        # collision noun only ("a crash on Bloor"): the sentence must name a VRU or a vehicle
        return bool(crash.VRU_WORD_RE.search(sent.text) or crash.MOTOR_RE.search(sent.text))
    if v.lemma_.lower() in WEAPON_VERBS:
        for c in v.children:
            if c.dep_ == "prep" and c.lower_ == "with":
                if any(g.dep_ == "pobj" and g.lemma_.lower() in WEAPON_NOUNS for g in c.children):
                    return False
    subj, parties, struck = _parties(sent, imp)
    if any(rules.category(t) in ("vru", "vehicle", "driver") for t in parties):
        return True
    if any(rules.category(t) in ("person", "pronoun") for t in struck):
        return True
    # a named victim counts only when the sentence calls it a crash or a hit-and-run; a
    # vehicle or driver shown hitting them is a party already
    return any(_is_name(t) for t in struck) and rules.has_collision_noun(sent) is not None


def is_near_miss(sent, imp) -> bool:
    """ "Almost struck": the adverb is attached to the impact verb itself."""
    v = imp.verb
    return v is not None and any(c.dep_ == "advmod" and c.lower_ in NEAR_MISS for c in v.children)


def _has_road_party(sent, imp) -> bool:
    if imp.verb is None:
        return bool(crash.MOTOR_RE.search(sent.text))
    return any(rules.category(t) in ("vehicle", "driver") for t in _parties(sent, imp)[1])


def _vehicle_with_person(d: dict, sent, imp) -> bool:
    """A vehicle or driver, by the rules' word lists, in a collision with a person. Not when
    something else hit them both (a storm), and not "trailer", which can be a film's."""
    if imp.verb is None:
        return bool(crash.VRU_WORD_RE.search(sent.text)) and any(
            rules.category(t) == "vehicle" for t in sent
        )
    parties = [t for t in _parties(sent, imp)[1] if t.lemma_.lower() != "trailer"]
    kinds = {rules.category(t) for t in parties}
    return (
        d["labels"]["hitter"][0] != "other"
        and bool(kinds & {"vehicle", "driver"})
        and (bool(kinds & {"vru", "person", "pronoun"}) or any(_is_name(t) for t in parties))
    )


def _filter_text(d: dict) -> str:
    """The sentence as the article filter sees it. The filter reads "driver of" as a cue
    that the struck person was in a vehicle; when the rules show a driver doing the hitting
    ("struck by the driver of a pickup truck"), that cue is taken out."""
    if d["labels"].get("hitter", [""])[0] == "driver":
        return DRIVER_OF.sub(r"motorist\1 of", d["text"])
    return d["text"]


# A "rider" or "biker" is taken for a cyclist only on a page that mentions a bike or a scooter
# and none of these.
OTHER_RIDE = re.compile(
    r"\b(?:motorcycl\w*|motorbike|dirt bike|moped|atv|snowmobile|horse(?:back)?)s?\b", re.I
)


def _vehicle_struck_vru(d: dict, sent, imp, bike_page: bool) -> bool:
    """A vehicle or driver hits someone the rules call a pedestrian or cyclist. The article
    filter's own word list is shorter: it has no jogger, runner, walker or rider."""
    if d["labels"]["hitter"][0] not in ("vehicle", "driver"):
        return False

    def surname(t) -> bool:  # "Tom Walker", and "Walker", which the small parser misses
        return _is_name(t) or (t.text == "Walker" and not any(c.dep_ == "det" for c in t.children))

    return any(
        rules.category(t) == "vru"
        and not surname(t)
        and (bike_page or t.lemma_.lower() not in ("rider", "biker"))
        for t in _parties(sent, imp)[2]
    )


def score_page(nlp_sm, nlp_trf, title: str, text: str) -> dict:
    """What the extension reports for one page (English only).

    `page` is "report" (a crash involving a pedestrian or cyclist), "car_only" (a crash
    story with no pedestrian or cyclist found) or "none". Sentences and the summary are
    returned only for "report". Spans are in UTF-16 units; a sentence's own `start` and `end`
    stay in Python characters, because eval/extension_rows.py matches them with `split`.
    """
    kept = [
        (d, sent, imp)
        for d, sent, imp in _scored(nlp_sm, nlp_trf, title, text, "en", recase=True)
        if is_party_sentence(sent, imp)
        and not is_near_miss(sent, imp)
        and not is_not_road_collision(d, sent)
    ]
    # The article filter looks for a motor vehicle in a list with no lorry, cab or tractor.
    # When the rules find one in a collision with a person, the filter gets a word it knows.
    if any(_vehicle_with_person(d, sent, imp) for d, sent, imp in kept):
        text = f"{text}\nvehicle"
    body = clean_body(title, text)
    page = f"{title} {body}"
    bike_page = bool(crash.VRU_WORD_RE.search(page)) and not OTHER_RIDE.search(page)
    if crash.is_crash_article([_filter_text(d) for d, _, _ in kept], title, body) or (
        crash.MOTOR_RE.search(page)
        and any(_vehicle_struck_vru(d, sent, imp, bike_page) for d, sent, imp in kept)
    ):
        sentences = [d for d, _, _ in kept]
        return {
            "page": "report",
            "sentences": [_utf16_spans(d) for d in sentences],
            "summary": summarize(sentences),
        }
    car_only = crash.MOTOR_RE.search(f"{title} {body}") and any(
        _has_road_party(sent, imp) for _, sent, imp in kept
    )
    return {"page": "car_only" if car_only else "none", "sentences": [], "summary": None}


def _utf16_spans(d: dict) -> dict:
    """The sentence with its spans in UTF-16 units, the way the extension's JavaScript counts
    characters: an emoji is two there and one here."""

    def units(i: int) -> int:
        return i + sum(c > "\uffff" for c in d["text"][:i])

    spans = [{**sp, "start": units(sp["start"]), "end": units(sp["end"])} for sp in d["spans"]]
    return {**d, "spans": spans}


def _token_span(pattern: str, toks) -> dict | None:
    toks = [t for t in toks if t is not None]
    if not toks:
        return None
    # the scorer parses each sentence as its own doc, so token offsets are sentence-local
    start, end = min(t.idx for t in toks), max(t.idx + len(t.text) for t in toks)
    return {"pattern": pattern, "start": start, "end": end}


PHRASE_DEPS = {"det", "amod", "compound", "poss", "nummod"}


def _phrase(tok) -> list:
    """A noun with the words before it that belong to it: "a white pickup truck", not
    "a truck whose driver fled"."""
    before = [c for c in tok.children if c.i < tok.i and c.dep_ in PHRASE_DEPS and not c.is_space]
    return [*before, tok]


def hitter_token(sent, imp):
    """The token `rules.hitter` rests on, found the same way, or None."""
    v = imp.verb
    voice = rules.voice(sent)[0]
    if v is None or voice in rules.NO_AGENT_VOICES:
        return None
    h = rules._agent(v) if voice == "passive_with_agent" else rules._subject(imp, sent)
    tok, kind = rules._resolve_hitter(h)
    return None if kind == "unclear" else tok


def phrase_spans(sent, flags: dict[str, bool], fixed=None) -> list[dict]:
    """Character spans of the phrase each tag rests on (English rules).

    Uses the tokens the rules themselves find: the impact verb with its auxiliaries or the
    collision noun (no hitter found, and unclear), the hitter phrase (`hitter`), the
    pedestrian or cyclist shown as acting, and the word "accident".
    """
    out = []
    imp = rules.find_impact(sent)

    def verb_span(name: str):
        v = imp.verb
        aux = [c for c in v.children if c.dep_ in ("aux", "auxpass") and c.i < v.i]
        return _token_span(name, [*aux, v])

    if flags["no_agent"]:
        if imp.verb is not None:
            out.append(verb_span("no_agent"))
        else:
            noun = rules.has_collision_noun(sent)
            # has_collision_noun returns the first token as a stand-in for a split
            # "hit-and-run"; mark the phrase itself
            m = HIT_AND_RUN.search(sent.text)
            if m and (noun is None or noun.lower_ not in lexicons.COLLISION_NOUNS):
                out.append({"pattern": "no_agent", "start": m.start(), "end": m.end()})
            else:
                out.append(_token_span("no_agent", [noun]))
    if flags.get("unclear") and imp.verb is not None:
        out.append(verb_span("unclear"))
    hit = hitter_token(sent, imp)
    if fixed is not None:  # the extension's small-parser fix (D-131)
        hit = None if fixed[1] == "unclear" else fixed[0]
    if hit is not None:
        out.append(_token_span("hitter", _phrase(hit)))
    if flags["vru_as_actor"]:
        head = next(
            (
                t.head
                for t in sent
                if t.lower_ == "in"
                and t.i + 1 < len(t.doc)
                and t.doc[t.i + 1].lower_ == "collision"
            ),
            None,
        )
        actor = head or rules._subject(imp, sent)
        if hit is not None and rules._resolve_hitter(hit)[1] == "vru":
            actor = hit
        out.append(_token_span("vru_as_actor", _phrase(actor) if actor is not None else []))
    if flags["accident_term"]:
        acc = next(
            (
                t
                for t in sent
                if t.lemma_.lower() == "accident"
                and t.pos_ == "NOUN"
                and not rules._in_charge_name(t)
            ),
            None,
        )
        out.append(_token_span("accident_term", [acc]))
    return [s for s in out if s is not None]


def patterns(labels: dict) -> dict[str, bool]:
    """Pattern flags for one crash sentence, from its rule labels (value, evidence) pairs.

    Keyed on `hitter` (codebook §3.2, §4.9, D-109). Sentences without a `hitter` label (the
    French rules) use the v1.7 rule on `voice` and `driver_reference` (D-106).
    """

    def val(name: str) -> str:
        return str(labels.get(name, [""])[0]).lower()

    actor = val("vru_as_actor") == "true"
    h = val("hitter")
    if h:
        p = {
            "no_agent": h == "none",
            "driver_as_vehicle": h == "vehicle",
            "other_agent": h == "other",
            "person_not_driver": h == "person",
            "vru_as_actor": actor or h == "vru",
        }
        unclear = h == "unclear"
    else:
        p = {
            "no_agent": val("voice") in NO_AGENT,
            "driver_as_vehicle": val("driver_reference") == "vehicle",
            "other_agent": False,
            "person_not_driver": False,
            "vru_as_actor": actor,
        }
        unclear = False
    # the counted group: the sentence does not show a driver doing the hitting
    p["driver_not_agent"] = not unclear and any(p[name] for name in COUNTED)
    # people against objects (for comparison with earlier studies): bare persons count as drivers
    p["driver_not_agent_people"] = p["driver_not_agent"] and not (
        p["person_not_driver"] and not p["vru_as_actor"]
    )
    # shown on its own line, never folded into the group (D-106)
    p["accident_term"] = val("accident_term") == "true"
    # a hitter slot the rules could not fill: left out of k and n (§3.2)
    p["unclear"] = unclear
    return p


def wilson(k: int, n: int, z: float = 1.96) -> tuple[float, float]:
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return max(0.0, c - h), min(1.0, c + h)


def load_reference(path=REFERENCE) -> dict[str, dict[str, float]]:
    """Toronto reference rates per part and pattern (analysis/score_reference.py).

    Non-quoted text of initial reports, as the extension counts it. {} if not built.
    """
    out: dict[str, dict[str, float]] = {}
    try:
        with open(path, newline="") as f:
            for r in csv.DictReader(f):
                if r["text_source"] == "non_quoted":
                    out.setdefault(r["part"], {})[r["measure"]] = float(r["rate"])
    except FileNotFoundError:
        pass
    return out


def summarize(sentences: list[dict], reference: dict | None = None) -> dict:
    """Counts of crash sentences by pattern, body and headline separately, quotes excluded.

    No weights and no combined score. A rate and 95% Wilson interval are given only when a
    part has at least MIN_N_FOR_RATE non-quoted crash sentences. Sentences whose hitter is
    `unclear` are left out of k and n and counted separately.
    """
    out = {"quoted": sum(1 for s in sentences if s["quoted"])}
    for part in ("body", "headline"):
        quoted = sum(1 for s in sentences if s["part"] == part and s["quoted"])
        all_flags = [
            patterns(s["labels"]) for s in sentences if s["part"] == part and not s["quoted"]
        ]
        flags = [f for f in all_flags if not f["unclear"]]
        n = len(flags)
        counts = {name: sum(f[name] for f in flags) for name in PATTERNS}
        k = counts["driver_not_agent"]
        rate = None
        if n >= MIN_N_FOR_RATE:
            lo, hi = wilson(k, n)
            rate = {"value": k / n, "lo": lo, "hi": hi}
        out[part] = {
            "n": n,
            "k": k,
            "counts": counts,
            "rate": rate,
            "unclear": len(all_flags) - n,
            "quoted": quoted,
        }
    out["counted"] = list(COUNTED)
    out["reference"] = load_reference() if reference is None else reference
    return out

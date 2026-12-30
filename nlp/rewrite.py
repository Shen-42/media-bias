"""Suggested rewrites for crash sentences, after the Road Collision Reporting Guidelines
(Laker & Active Travel Academy, 2021). These are suggestions, not measured results (D-98).

Each suggestion names the guideline point and, where a safe mechanical rewrite exists, gives
one. Rewrites come from the same dependency parse as the labels; no language model is used.
A rewrite is offered only for simple structures; otherwise the note stands alone.

    python -m nlp.rewrite --article <article_id>
"""

import argparse
import re

from spacy.tokens import Span, Token

from nlp import rules

GUIDE = "Road Collision Reporting Guidelines"
PAST = {"run": "ran", "mown": "mowed", "stricken": "struck", "ridden": "rode"}
OBJECT_PRONOUN = {"he": "him", "she": "her", "they": "them", "i": "me", "we": "us"}
CHARGE_RE = re.compile(r"scene of (?:an|the) accident", re.I)
ACCIDENT_RE = re.compile(r"\b(an? )?(accident)(s?)\b", re.I)
# Words in a vehicle's phrase that name who drove it, or say that no one did.
NAMED_OR_NO_DRIVER_RE = re.compile(
    r"\b(?:driven|operated|(?:behind|at) the wheel|driverless|self-driving|autonomous|robotaxis?"
    r"|waymos?|unoccupied|unattended|unmanned|runaway)\b",
    re.I,
)
# What a by-phrase holds, by `hitter`: the words the row uses.
BY_PHRASE = {"driver": "the driver", "vehicle": "the vehicle", "person": "the person shown hitting"}


def replace_accident(text: str) -> str:
    def sub(m: re.Match) -> str:
        art = m.group(1)
        new = "crashes" if m.group(3) else "crash"
        if m.group(2)[0].isupper():
            new = new.capitalize()
        if art:
            a = "A" if art[0].isupper() else "a"
            return f"{a} {new}"
        return new

    return ACCIDENT_RE.sub(sub, text)


def _span_text(tokens: list[Token]) -> str:
    return "".join(t.text_with_ws for t in tokens).strip()


def _join(a: str, b: str) -> str:
    """Two pieces of a sentence, with no space, comma or dash left before closing punctuation."""
    if not a:
        return b
    if not b or b[0] in ".,;:!?)”":
        a = a.rstrip(" ,–—")
        return a + (b[1:] if a.endswith(".") and b.startswith(".") else b)  # "6 p.m." + "."
    return f"{a} {b}"


def _contiguous(tokens: list[Token]) -> bool:
    idx = [t.i for t in tokens]
    return idx == list(range(min(idx), max(idx) + 1))


def _np(t: Token) -> list[Token]:
    return sorted(t.subtree, key=lambda x: x.i)


def _lower_first(text: str, first: Token) -> str:
    if first.pos_ == "PROPN" or (len(first.text) > 1 and first.text.isupper()):
        return text
    return text[:1].lower() + text[1:]


def _named_or_no_driver(t: Token) -> bool:
    """'a car driven by a teenager', 'his car', 'a car the suspect was driving', 'a driverless
    car': "the driver of" would add a second driver, or one that was never there."""
    return bool(NAMED_OR_NO_DRIVER_RE.search(_span_text(_np(t)))) or any(
        rules.category(x) == "driver"
        or (x.dep_ == "poss" and x.head.i == t.i)
        or (x.lower_ == "parked" and x.head.i == t.i)
        or (
            x.lemma_ in ("drive", "operate")
            and any(c.dep_ == "nsubj" and c.lower_ not in rules.RELATIVE for c in x.children)
        )
        for x in t.subtree
    )


def _cap(text: str) -> str:
    return text[:1].upper() + text[1:]


# What someone on foot or on a bike does: "struck by a car crossing Main Street".
VRU_MOVES = {"walk", "cross", "jog", "ride", "cycle"}
PLURAL_DET = {"both", "two", "three", "several", "multiple"}


def _plural(t: Token) -> bool:
    return (
        t.tag_ in ("NNS", "NNPS")
        or any(c.dep_ == "conj" for c in t.children)
        or any(c.text.lower() in PLURAL_DET for c in t.children)
    )


def _bare(t: Token) -> bool:
    """A vehicle with no article, number or owner, as in the headline 'Car hits cyclist'."""
    return not any(c.dep_ in ("det", "nummod", "poss") for c in t.children)


def _driver_of(t: Token) -> str:
    """'a white truck, which fled' -> 'the driver of a white truck, which fled,'"""
    np_ = _np(t)
    text = _lower_first(_span_text(np_), np_[0])
    if any(x.text == "," for x in np_) and not text.endswith(","):
        text += ","
    return f"{'' if _bare(t) else 'the '}driver{'s' if _plural(t) else ''} of {text}"


def _shared_subject_clause(v: Token, group: list[Token]) -> bool:
    """A coordinated verb outside the rewritten group that shares the subject:
    'was struck but did not suffer injuries' would make the driver the one not injured."""
    ids = {g.i for g in group}
    return any(
        c.dep_ == "conj"
        and c.pos_ in ("VERB", "AUX")
        and c.i not in ids
        and not any(g.dep_.startswith("nsubj") for g in c.children)
        for c in v.children
    )


# What follows the one hitting and says where or when the crash was. "in" and "on" need a place
# or a date after them: "in her 40s" and "on his phone" describe the one hitting.
WHERE_WHEN = {
    *("at", "near", "outside", "inside", "behind", "beside", "along", "opposite", "between"),
    *("across", "around", "before", "after", "during"),
}
NOT_WHERE = {"wheel", "controls", "helm", "fault", "speed", "speeds", "limit", "mph", "kph", "km"}
PLACE_RE = re.compile(
    r"street|road|avenue|boulevard|highway|route|freeway|motorway|expressway|bridge|tunnel|sidewalk"
    r"|pavement|crosswalk|crossing|intersection|corner|junction|roundabout|lot|driveway|alley|park"
    r"|trail|path|block|neighbou?rhood|city|town|village|area|district|downtown|end|front|zone"
    r"|campus|station|stop|square|ramp|beach|county|suburb|yard|[a-z]{1,3}-?\d+",
    re.I,
)
TIME_RE = re.compile(
    r"(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august"
    r"|september|october|november|december|morning|afternoon|evening|night|weekend|(?:19|20)\d\d"
    r"|today|yesterday|tonight|moments?|seconds?|minutes?|hours?|days?|weeks?|months?|years?|[ap]\.?m\.?"
    r"|earlier|later|ago",
    re.I,
)
# In a phrase that looks like a place or a time, these say it is about the one hitting:
# "near the end of her shift", "on Main Street speeding away", "at the front of a convoy".
STRIKERS_OWN = {
    *("shift", "break", "job", "jobs", "retirement", "courts", "charge", "arrest", "trial"),
    *("attack", "convoy", "him", "them", "speeding", "fleeing", "turning", "racing"),
    *("texting", "heading"),
}
AGE_RE = re.compile(r"\d0s|teens|twenties|thirties|forties|fifties|sixties|seventies|eighties")
CARRIED = {"phone", "cellphone", "mobile", "bike", "bicycle", "scooter"}
HIS_HER = {"his", "her", "their"}
CLAUSES = {"acl", "relcl", "advcl", "ccomp", "parataxis", "appos"}


def _has_owner(tokens: list[Token]) -> bool:
    return any(t.lower_ in HIS_HER for t in tokens)


def _describes_striker(prep: Token, agent: Token) -> bool:
    """'with no licence', and after a person 'in her 40s', 'on his phone', 'in a pickup truck'. A
    vehicle has no age, phone or bike: in "hit by a car on his bike" they are the struck one's."""
    return prep.lower_ in ("with", "without", "from", "of") or (
        prep.lower_ in ("in", "on", "inside")
        and rules.category(agent) != "vehicle"
        and any(
            AGE_RE.fullmatch(c.lower_) or c.lower_ in CARRIED or rules.category(c) == "vehicle"
            for c in prep.children
            if c.dep_ == "pobj"
        )
    )


def _says_where_or_when(t: Token, agent: Token) -> bool:
    if t.dep_ != "prep":  # "by a car Monday night"
        return bool(TIME_RE.fullmatch(t.text))
    obj = next((c for c in t.children if c.dep_ == "pobj"), None)
    if obj is None or _describes_striker(t, agent):
        return False
    if TIME_RE.fullmatch(obj.text) or PLACE_RE.fullmatch(obj.lemma_):
        return t.lower_ in WHERE_WHEN | {"in", "on", "under"}
    if t.lower_ in WHERE_WHEN:
        # "a man around 40", "a driver between the ages of 20 and 30"
        return (
            obj.lower_ not in NOT_WHERE
            and not obj.like_num
            and not any(x.lower_ in ("old", "age", "ages") for x in t.subtree)
        )
    # A vehicle has no "his bike" and is not "on Ritalin": the words are about the one struck or
    # name a place. After a person ("a man in a Honda") they may describe the one hitting.
    return (
        t.lower_ in ("in", "on")
        and rules.category(agent) == "vehicle"
        and (
            _has_owner(list(obj.children))
            or (obj.pos_ == "PROPN" and not any(c.dep_ == "det" for c in obj.children))
        )
    )


def _about_striker(moved: list[Token], agent: Token) -> bool:
    """Whether words after a place are about the one hitting: ', drunk', 'turning right', or a
    make in 'inside a stolen Honda'."""
    obj = next((c for c in moved[0].children if c.dep_ == "pobj"), None)
    return (
        any(
            t.lower_ in STRIKERS_OWN
            or t.tag_ in ("VBG", "VBN")
            or (t.pos_ == "ADJ" and t.i > t.head.i)
            for t in moved
        )
        or (obj is not None and obj.pos_ == "PRON")
        or (moved[0].lower_ == "in" and len(moved) == 2 and moved[1].lower_ == "park")
        or (
            moved[0].lower_ == "inside"
            and rules.category(agent) != "vehicle"
            and obj is not None
            and obj.pos_ == "PROPN"
            and any(c.lower_ in ("a", "an") for c in obj.children)
        )
    )


def _place_or_time(agent: Token) -> list[Token]:
    """The end of the agent's phrase that says where or when: 'on King Street' in 'a car on King
    Street'. The parse hangs it on the agent, where it would move to the driver."""
    phrase = _np(agent)
    for t in phrase:
        on_striker = t.head.i == agent.i or rules.category(t.head) in ("vehicle", "driver")
        if t.i < agent.i or not on_striker or not _says_where_or_when(t, agent):
            continue
        start = t.left_edge.i
        moved = [x for x in phrase if x.i >= start]
        if _about_striker(moved, agent):
            return []
        # Left alone: a place inside a clause about the vehicle ("a truck that ran a light on Main
        # Street"), or one with more about the striker after it ("on Elm Street, which then fled").
        if any(x.dep_ in CLAUSES for x in phrase if x.i > agent.i) or any(
            (x.dep_ == "prep" and x.lower_ not in ("of", "from") and _describes_striker(x, agent))
            or (x.dep_ == "conj" and rules.category(x))  # "on Elm Street and a truck"
            or (
                x.head.i < start
                and not x.is_punct
                and x.i != t.i
                and not _says_where_or_when(x, agent)
            )
            for x in moved
        ):
            return []
        return moved
    return []


def _unclear_owner(agent: Token, kept: list[Token]) -> bool:
    """Whether 'his' or 'her' in the words left with the striker may be the struck person's."""
    if rules.category(agent) == "vehicle":
        return _has_owner(kept)
    return any(
        t.dep_ == "prep" and not _describes_striker(t, agent) and _has_owner(_np(t))
        for t in kept
        if t.i > agent.i and t.head.dep_ not in CLAUSES
    )


def _verb_group(v: Token) -> list[Token]:
    """Participle plus its particle and coordinated participles: 'struck and killed'."""
    group = [v] + [c for c in v.children if c.dep_ == "prt"]
    for c in v.children:
        if (
            c.dep_ == "conj"
            and c.tag_ == "VBN"
            and not any(g.dep_.startswith("nsubj") for g in c.children)
        ):
            cc = [x for x in v.children if x.dep_ == "cc" and v.i < x.i < c.i]
            group += cc + [c] + [g for g in c.children if g.dep_ == "prt"]
    group = sorted(group, key=lambda t: t.i)
    return group if _contiguous(group) else [v]


def passive_rewrite(sent: Span) -> str | None:
    """'A cyclist was struck by a car on Bloor.' -> 'The driver of a car struck a cyclist on
    Bloor.' With no agent the striker is 'a driver'."""
    imp = rules.find_impact(sent)
    v = imp.verb
    if v is None or v.tag_ != "VBN":
        return None
    subj = next((c for c in v.children if c.dep_ == "nsubjpass"), None)
    aux = [c for c in v.children if c.dep_ == "auxpass"]
    if (
        subj is None
        or not aux
        or any(a.text.lower() == "being" for a in aux)
        or subj.i > v.i
        or rules.category(subj) not in ("vru", "person", "pronoun")
    ):
        return None
    obj = _np(subj)
    between = [t for t in sent if obj[-1].i < t.i < v.i]
    if not _contiguous(obj) or any(
        t.dep_ not in ("aux", "auxpass", "advmod", "neg") for t in between
    ):
        return None
    # "may have been struck", "was not struck": the rewrite is a plain past tense and would
    # state as fact what the sentence doubts or denies. "never" stays with the adverbs.
    if any(t.tag_ == "MD" or t.norm_ == "not" for t in between):
        return None
    adverbs = [t for t in between if t.dep_ in ("advmod", "neg")]
    group = _verb_group(v)
    # the by-agent may hang on the last coordinated verb: "struck and killed by a vehicle"
    agent, by, place = None, None, []
    for g in reversed(group):
        agent = rules._agent(g)
        if agent is not None:
            by = next((c for c in g.children if c.dep_ == "agent" or c.text.lower() == "by"), None)
            if by is None:
                # the by-phrase hangs on a verb outside the group ("struck and later
                # killed by a bus"): no safe rewrite
                return None
            break
    if agent is None and any(
        t.lower_ == "by"
        and (t.head in group or any(rules.category(x) in ("vehicle", "driver") for x in t.subtree))
        for t in sent[group[-1].i + 1 - sent.start :]
    ):
        return None  # "hit by a car minutes earlier": the parse lost the one hitting
    if agent is not None:
        cat = rules.category(agent)
        if cat == "vehicle" and _named_or_no_driver(agent):
            return None
        agent_text = _lower_first(_span_text(_np(agent)), _np(agent)[0])
        if cat == "vehicle":
            striker = _driver_of(agent)
        elif cat in ("driver", "person"):
            striker = agent_text
        else:
            return None  # a pronoun too: "struck by him" would give "Him struck her"
        if striker.count("(") != striker.count(")"):
            return None  # the parse cut a bracket in two
        place = _place_or_time(agent)
        if _unclear_owner(agent, [t for t in _np(agent) if t not in place]):
            return None  # "by a driver on his way home"
        # The parse can hang the striker's own words on the verb: "by a driver outside a bar with
        # no licence". They would then describe the one struck.
        for c in (c for g in group for c in g.children if c.left_edge.i == by.right_edge.i + 1):
            if c.dep_ == "prep" and c.lower_ != "from" and _describes_striker(c, agent):
                return None
            if c.dep_ == "prep" and cat != "vehicle" and _has_owner(_np(c)):
                if not _says_where_or_when(c, agent):
                    return None
        if place:
            striker = striker.rstrip(",").removesuffix(_span_text(place)).rstrip(" ,")
    else:
        striker = "a driver"
    # "struck and killed while crossing", "struck after leaving a bar": the subjectless clause
    # would attach to the driver.
    clauses = [c for g in group for c in g.children if c.dep_ in ("advcl", "xcomp")]
    clauses += [
        p
        for g in group
        for c in g.children
        for p in c.children
        if p.dep_ == "pcomp" and p.pos_ in ("VERB", "AUX")
    ]
    if agent is not None and rules.category(agent) == "vehicle":
        clauses += [
            c
            for c in agent.children
            if c.dep_ == "acl" and any(x.lemma_ in VRU_MOVES for x in (c, *c.children))
        ]
    if any(
        not any(s.dep_.startswith("nsubj") for s in c.children) for c in clauses
    ) or _shared_subject_clause(v, group):
        return None
    skip = {t.i for t in _np(by)} if by is not None else set()
    rest = [t for t in sent if t.i > group[-1].i and t.i not in skip]
    # the words on each side of the by-phrase: "from behind" and "." in "hit from behind by a car."
    cut = by.i if by is not None else group[-1].i
    tail = _join(
        _span_text([t for t in rest if t.i < cut]),
        _join(_span_text(place), _span_text([t for t in rest if t.i > cut])),
    )
    verbs = " ".join(PAST.get(t.text.lower(), t.text) for t in group)
    prefix = _span_text([t for t in sent if t.i < obj[0].i])
    parts = [
        prefix,
        striker if prefix else _cap(striker),
        " ".join(t.text for t in adverbs),
        verbs,
        OBJECT_PRONOUN.get(_span_text(obj).lower()) or _lower_first(_span_text(obj), obj[0]),
    ]
    out = _join(" ".join(p for p in parts if p), tail)
    return re.sub(r"\s+", " ", out).strip()


def vehicle_subject_rewrite(sent: Span) -> str | None:
    """'A car hit a cyclist.' -> 'The driver of a car hit a cyclist.'"""
    imp = rules.find_impact(sent)
    if imp.verb is None or rules.voice(sent)[0] != "active":
        return None
    subj = rules._subject(imp, sent)
    if subj is None or rules.category(subj) != "vehicle" or subj.head.i != imp.verb.i:
        return None
    if any(rules.category(t) == "driver" for t in sent):
        return None  # the driver is named elsewhere; "the driver of" would repeat them
    if _named_or_no_driver(subj):
        return None
    if any(c.dep_ == "poss" for c in subj.children) or _shared_subject_clause(imp.verb, [imp.verb]):
        return None  # "his motorcycle": the person named is the driver
    np_ = _np(subj)
    if not _contiguous(np_):
        return None
    before = _span_text([t for t in sent if t.i < np_[0].i])
    if _bare(subj) and before and before[-1] not in ":;,-–—|":
        return None  # "Dump truck hits cyclist": the parse can split the vehicle's name
    after = "".join(t.text_with_ws for t in sent if t.i > np_[-1].i)
    head = _driver_of(subj)
    new = (before + " " + head) if before else _cap(head)
    return (new + " " + after).strip()


def suggest(sent: Span, vru_conduct: bool = False, hit: str | None = None) -> list[dict]:
    """Suggestions for one crash sentence: [{point, note, rewrite}]."""
    out = []
    voice = rules.voice(sent)[0]
    # Advice never contradicts the row the sentence is shown in: it speaks of a driver or a
    # vehicle only where `hitter` (codebook 3.2) says that is what the sentence shows hitting.
    # `hit` is given when the caller has corrected it (nlp/score.py, D-131).
    hit = hit or rules.hitter(sent)[0]
    # a charge name ("leaving the scene of an accident") is quoted law, not word choice
    has_accident = rules.accident_term(sent)[0] and not CHARGE_RE.search(sent.text)
    rewrite = None
    actor = "Say who did what: name the driver as the actor"
    if voice == "agentless_passive" and hit == "none":
        rewrite = passive_rewrite(sent)
        out.append(
            {
                "point": actor,
                "note": "Passive voice puts the person struck first and leaves out who was "
                "driving.",
                "rewrite": rewrite,
            }
        )
    elif voice == "passive_with_agent" and hit in BY_PHRASE:
        rewrite = passive_rewrite(sent)
        out.append(
            {
                "point": actor,
                "note": f"Passive voice puts the person struck first and moves {BY_PHRASE[hit]} "
                "into a by-phrase.",
                "rewrite": rewrite,
            }
        )
    elif voice in ("intransitive", "nominal") and hit == "none":
        out.append(
            {
                "point": actor,
                "note": "The sentence reports a collision without saying a driver struck "
                "someone. If police describe it that way, say so: 'A driver struck …'.",
                "rewrite": None,
            }
        )
    elif voice == "active" and hit == "vehicle":
        rewrite = vehicle_subject_rewrite(sent)
        out.append(
            {
                "point": "Refer to the driver, not only the vehicle",
                "note": "The vehicle is the actor; vehicles are driven by people.",
                "rewrite": rewrite,
            }
        )
    if has_accident:
        base = rewrite or sent.text
        out.append(
            {
                "point": "Prefer 'crash' or 'collision' to 'accident'",
                "note": "'Accident' implies no one was at fault before that is known."
                # the advice above asked for a driver and this rewrite does not name one
                + (" This rewrite changes only that word." if out and not rewrite else ""),
                "rewrite": replace_accident(base),
            }
        )
        if rewrite:
            for s in out[:-1]:
                s["rewrite"] = replace_accident(s["rewrite"]) if s["rewrite"] else None
    if vru_conduct:
        out.append(
            {
                "point": "Avoid details that shift blame without evidence",
                "note": "Helmet, clothing or crossing details belong only if police say they "
                "bear on the crash.",
                "rewrite": None,
            }
        )
    return out


def main() -> None:
    from common import db
    from nlp.sentences import load_models

    ap = argparse.ArgumentParser()
    ap.add_argument("--article", required=True)
    args = ap.parse_args()
    con = db.connect()
    _, nlp = load_models()
    rows = con.execute(
        "SELECT id, text FROM sentences WHERE article_id = ? AND is_crash = 1"
        " AND text_source != 'quoted' ORDER BY idx",  # quotes are the source's words
        (args.article,),
    ).fetchall()
    for sid, text in rows:
        sent = next(nlp(text).sents)
        for s in suggest(sent):
            print(f"{sid}: {text}\n  [{GUIDE}] {s['point']}: {s['note']}")
            if s["rewrite"]:
                print(f"  Suggested: {s['rewrite']}")


if __name__ == "__main__":
    main()

"""Dependency rules for the grammatical labels (codebook.md §1.1, §2.1–2.5).

Every function takes a parsed spaCy sentence (Span or Doc) and returns (value, evidence).
Evidence names the rule and the matched tokens so the dashboard can show why.
"""

import re
from dataclasses import dataclass

from spacy.tokens import Span, Token

from nlp import lexicons as lx

SEPARATE_CLAUSE_DEPS = {"conj", "parataxis", "advcl", "cc", "punct"}


@dataclass
class Impact:
    verb: Token | None  # impact verb token, or None for nominal sentences
    particle: str | None
    tokens: list[Token]  # tokens of the impact clause


def _lower(t: Token) -> str:
    return t.text.lower()


def _lemma(t: Token) -> str:
    return t.lemma_.lower()


def _is_hyphen_compound(t: Token) -> bool:
    """'hit' inside 'hit-and-run' is part of a noun, not an impact verb."""
    doc = t.doc
    nxt = doc[t.i + 1] if t.i + 1 < len(doc) else None
    prv = doc[t.i - 1] if t.i > 0 else None
    return (nxt is not None and nxt.text == "-") or (prv is not None and prv.text == "-")


def _particle(t: Token) -> str | None:
    for c in t.children:
        if c.dep_ in ("prt", "prep", "advmod") and (_lemma(t), _lower(c)) in lx.IMPACT_PHRASAL:
            return _lower(c)
    return None


def impact_verbs(sent: Span) -> list[tuple[Token, str | None]]:
    out = []
    for t in sent:
        if t.pos_ not in ("VERB", "AUX") and not (t.tag_ in ("VBN", "VBD") and t.pos_ == "ADJ"):
            continue
        if _is_hyphen_compound(t):
            continue
        prt = _particle(t)
        if _lemma(t) in lx.IMPACT_LEMMAS or prt:
            if _lemma(t) == "back" and not prt:
                continue
            out.append((t, prt))
    return out


def clause_tokens(verb: Token) -> list[Token]:
    """Subtree of the impact verb minus coordinated or adverbial clauses with their own verb."""
    skip: set[int] = set()
    for c in verb.children:
        if c.dep_ in SEPARATE_CLAUSE_DEPS and (c.pos_ in ("VERB", "AUX") or c.dep_ == "cc"):
            skip.update(x.i for x in c.subtree)
    toks = [t for t in verb.subtree if t.i not in skip]
    if verb.dep_ in ("acl", "relcl") and verb.head.i not in {t.i for t in toks}:
        toks = [verb.head, *toks]  # reduced relative: the head noun is the struck party
    return sorted(toks, key=lambda t: t.i)


def find_impact(sent: Span) -> Impact:
    verbs = impact_verbs(sent)
    if verbs:
        v, prt = verbs[0]
        toks = clause_tokens(v)
        # "struck and killed a pedestrian", "struck and killed by a bus": the struck party's
        # and the agent's words join the impact clause (D-109, D-116)
        extra = [o for j in _joined(v) for o in _own_objects(j)]
        if _by_agent(v) is None:
            extra += [a for a in [_conj_agent(v)] if a is not None]
        if extra:
            seen = {t.i for t in toks}
            more = {t.i: t for x in extra for t in x.subtree if t.i not in seen}
            toks = sorted([*toks, *more.values()], key=lambda t: t.i)
        return Impact(v, prt, toks)
    return Impact(None, None, list(sent))


def _in_charge_name(t: Token) -> bool:
    """'failing to remain at the scene of an accident' is a charge name (D-69), and so is
    'leaving the scene of an accident' after a charge cue (D-108)."""
    sent = t.sent
    off = t.idx - sent.start_char
    if any(m.start() <= off < m.end() for m in lx.CHARGE_ACCIDENT_RE.finditer(sent.text)):
        return True
    return any(
        m.start() <= off < m.end() and lx.CHARGE_CUE_RE.search(sent.text[: m.start()])
        for m in lx.LEAVE_SCENE_RE.finditer(sent.text)
    )


def has_collision_noun(sent: Span) -> Token | None:
    for t in sent:
        if _in_charge_name(t):
            continue
        if _lower(t) in lx.COLLISION_NOUNS or _lemma(t) in lx.COLLISION_NOUNS:
            if t.pos_ in ("NOUN", "PROPN") or _lower(t) == "hit-and-run":
                return t
    text = sent.text.lower()
    if "hit-and-run" in text or "hit and run" in text:
        return sent[0]
    return None


def category(t: Token) -> str | None:
    """Road-user category of a noun token: vru | driver | vehicle | person | pronoun."""
    w, lem = _lower(t), _lemma(t)
    if w in lx.DRIVER_NOUNS or lem in lx.DRIVER_NOUNS:
        return "driver"
    if w in lx.VRU_NOUNS or lem in lx.VRU_NOUNS:
        return "vru"
    if w in lx.VEHICLE_NOUNS or lem in lx.VEHICLE_NOUNS:
        return "vehicle"
    if w in lx.PERSON_NOUNS or lem in lx.PERSON_NOUNS:
        return "person"
    if w in lx.PRONOUNS:
        return "pronoun"
    if _is_semi(t) or _is_uhaul(t):  # D-109
        return "vehicle"
    if _is_side_by_side(t) or _is_dirt_bike(t):  # D-130
        return "vehicle"
    return None


def _tok(doc, i: int) -> Token | None:
    return doc[i] if 0 <= i < len(doc) else None


def _is_semi(t: Token) -> bool:
    """'semi', 'semi-truck', 'semi-trailer'; not 'semi-final' or 'semi-automatic'."""
    if _lower(t) not in ("semi", "semis"):
        return False
    d = t.doc
    prv, nxt, nn = _tok(d, t.i - 1), _tok(d, t.i + 1), _tok(d, t.i + 2)
    if prv is not None and prv.text == "-":
        return False
    if nxt is not None and nxt.text == "-":
        return nn is not None and _lower(nn) in ("truck", "trucks", "trailer", "trailers")
    return True


def _is_side_by_side(t: Token) -> bool:
    """The off-road vehicle "side-by-side", which the tokenizer splits into five tokens."""
    if _lower(t) == "side-by-side":
        return True
    if _lower(t) != "side":
        return False
    for start in (t.i, t.i - 4):
        if start >= 0 and t.doc[start : start + 5].text.lower().replace(" ", "") == "side-by-side":
            return True
    return False


def _is_dirt_bike(t: Token) -> bool:
    prv = _tok(t.doc, t.i - 1)
    return _lower(t) in ("bike", "bikes") and prv is not None and _lower(prv) == "dirt"


def _is_uhaul(t: Token) -> bool:
    d, low = t.doc, _lower(t)
    if low in ("u-haul", "uhaul"):
        return True
    p1, p2, n1, n2 = _tok(d, t.i - 1), _tok(d, t.i - 2), _tok(d, t.i + 1), _tok(d, t.i + 2)
    if low == "haul" and p1 is not None and p1.text == "-" and p2 is not None and _lower(p2) == "u":
        return True
    return (
        low == "u" and n1 is not None and n1.text == "-" and n2 is not None and _lower(n2) == "haul"
    )


def _has_driving_modifier(t: Token) -> bool:
    return any(c.dep_ in ("acl", "relcl") and _lemma(c) == "drive" for c in t.children)


def road_user_tokens(tokens) -> list[Token]:
    return [t for t in tokens if category(t)]


def _parties(imp: Impact) -> list[Token]:
    """Subject, objects and agent of the impact verb."""
    v = imp.verb
    if v is None:
        return []
    subj = [c for c in v.children if c.dep_ in ("nsubj", "nsubjpass")]
    return subj + _objects(v) + [a for a in [_agent(v)] if a is not None]


def _separate_collision(imp: Impact, sent: Span) -> bool:
    """A vehicle hits an object or parked car and no VRU or person is named (D-69)."""
    if imp.verb is None or any(category(t) in ("vru", "person", "pronoun") for t in sent):
        return False
    # the impact verb's own objects only: a struck party read from a joined verb gives the
    # hitter and the voice, and never removes a crash sentence (D-118)
    objs = _own_objects(imp.verb)
    return bool(objs) and all(
        category(o) is None or any(_lower(c) == "parked" for c in o.children) for o in objs
    )


def is_crash_sentence(sent: Span) -> tuple[bool, str]:
    imp = find_impact(sent)
    cue = imp.verb if imp.verb is not None else has_collision_noun(sent)
    if cue is None:
        return False, "no impact verb or collision noun"
    if lx.GENERAL_RE.search(sent.text):
        return False, "general statement about crashes (D-69)"
    parties = _parties(imp)
    users = [
        t
        for t in road_user_tokens(sent)
        if _lower(t) not in lx.EMERGENCY_NOUNS or t in parties  # D-69
    ]
    if not users:
        return False, f"cue '{cue.text}' but no road user"
    if _separate_collision(imp, sent):
        return False, "separate collision with no VRU (D-69)"
    return True, f"cue '{cue.text}'; road user '{users[0].text}'"


def _subject(imp: Impact, sent: Span) -> Token | None:
    v = imp.verb
    if v is None:
        root = sent.root
        for c in root.children:
            if c.dep_ in ("nsubj", "nsubjpass", "expl"):
                return c
        return root if root.pos_ in ("NOUN", "PROPN") else None
    for c in v.children:
        if c.dep_ in ("nsubj", "nsubjpass", "csubj", "expl"):
            return c
    if v.dep_ in ("acl", "relcl"):
        # "A cyclist and a car collided" misparsed as acl of "car": use the first conjunct.
        return v.head.head if v.head.dep_ == "conj" else v.head
    # Shared or implicit subject: "A car swerved and hit a cyclist" (conj),
    # "A cyclist died after being struck" (pcomp/advcl/xcomp): climb to the governing verb.
    h = v
    while h.dep_ in ("conj", "pcomp", "advcl", "xcomp", "pobj", "prep") and h.head is not h:
        h = h.head
        for c in h.children:
            if c.dep_ in ("nsubj", "nsubjpass"):
                return c
    return None


def _joined(v: Token) -> list[Token]:
    """Verbs joined to the impact verb that say what the collision did and have no subject
    of their own: "struck and killed", "hit, dragged and injured". Both parsers hang the
    struck party on the last of them (D-116)."""
    out = []
    for c in v.children:
        if (
            c.dep_ == "conj"
            and not any(g.dep_ in ("nsubj", "nsubjpass") for g in c.children)
            and (_lemma(c) in lx.HARM_LEMMAS or _lemma(c) in lx.IMPACT_LEMMAS or _particle(c))
        ):
            out += [c, *_joined(c)]
    return out


def _objects(v: Token) -> list[Token]:
    """The struck party: objects of the impact verb and of the verbs joined to it."""
    return _own_objects(v) + [o for j in _joined(v) for o in _own_objects(j)]


def _own_objects(v: Token) -> list[Token]:
    objs = [c for c in v.children if c.dep_ in ("dobj", "obj", "dative")]
    for c in v.children:
        phrasal = (_lemma(v), _lower(c)) in lx.IMPACT_PHRASAL
        if c.dep_ in ("prep", "prt") and (
            phrasal or _lower(c) in lx.PREP_IMPACT.get(_lemma(v), ())
        ):
            objs += [g for g in c.children if g.dep_ == "pobj"]
    return objs


def _by_agent(v: Token) -> Token | None:
    for c in v.children:
        if c.dep_ == "agent" or (c.dep_ == "prep" and _lower(c) == "by"):
            for g in c.children:
                if g.dep_ == "pobj":
                    return g
    return None


def _conj_agent(v: Token) -> Token | None:
    """By-agent of a bare passive conjunct with no subject of its own: in "struck and killed
    by a bus" the parser hangs "by a bus" on "killed" (D-109), and in "struck, dragged and
    killed by a bus" on the last of the three (D-116)."""
    for c in v.children:
        if (
            c.dep_ == "conj"
            and c.tag_ == "VBN"
            and not any(g.dep_ in ("nsubj", "nsubjpass") for g in c.children)
        ):
            a = _by_agent(c) or _conj_agent(c)
            if a is not None:
                return a
    return None


def _agent(v: Token) -> Token | None:
    return _by_agent(v) or _conj_agent(v)


def _is_user(t: Token | None) -> bool:
    return t is not None and category(t) is not None


def is_passive(v: Token, has_object: bool) -> bool:
    """Passive marking on a verb: aux/subject passive deps, or a reduced participle clause."""
    deps = {c.dep_ for c in v.children}
    if deps & {"auxpass", "nsubjpass", "csubjpass"}:
        return True
    if v.tag_ == "VBN" and v.dep_ in ("acl", "advcl", "pcomp", "xcomp") and not has_object:
        return True
    # "was struck and dragged": a bare VBN conjunct shares the head's passive auxiliary.
    return (
        v.tag_ == "VBN"
        and v.dep_ == "conj"
        and not has_object
        and not deps & {"nsubj", "aux"}
        and v.head.pos_ in ("VERB", "AUX")
        and is_passive(v.head, False)
    )


def voice(sent: Span) -> tuple[str, str]:
    imp = find_impact(sent)
    v = imp.verb
    if v is None:
        noun = has_collision_noun(sent)
        return "nominal", f"no impact verb; collision noun '{noun.text if noun else '?'}'"
    agent = _agent(v)
    objs = [o for o in _objects(v) if _is_user(o)]
    subj = _subject(imp, sent)
    passive_marked = _lemma(v) not in lx.INTRANSITIVE_IMPACT and is_passive(v, bool(objs))
    # Headline reduced passive: "Cyclist struck on Bloor" parsed as active with no object.
    base = _lemma(v)
    reduced = (
        not passive_marked
        and base in lx.TRANSITIVE_IMPACT
        and imp.particle is None
        and not objs
        and not any(c.dep_ in ("dobj", "obj") for c in v.children)
        and subj is not None
        and category(subj) in ("vru", "person", "pronoun")
    )
    if passive_marked or reduced or (agent is not None and not objs):
        if agent is not None:
            return "passive_with_agent", f"passive '{v.text}' + by-agent '{agent.text}'"
        return "agentless_passive", f"passive '{v.text}', no by-agent" + (
            " (reduced headline passive)" if reduced else ""
        )
    if objs:
        return "active", f"active '{v.text}' with struck party '{objs[0].text}'"
    return "intransitive", f"impact verb '{v.text}' with no struck road user as object"


def focus(sent: Span) -> tuple[str, str]:
    imp = find_impact(sent)
    subj = _subject(imp, sent)
    if subj is None or subj.dep_ == "expl":
        return "other", "no road-user subject"
    # spaCy heads: "the driver of a pickup" -> driver; "a cyclist and a car" -> cyclist.
    cat = category(subj)
    if cat == "vru":
        return "vru", f"subject '{subj.text}' is a VRU"
    if cat == "driver":
        return "driver", f"subject '{subj.text}' is a driver"
    if cat == "vehicle":
        return "vehicle", f"subject '{subj.text}' is a vehicle"
    if cat in ("person", "pronoun"):
        v, _ = voice(sent)
        if _has_driving_modifier(subj) or (v == "active" and imp.verb is not None):
            return "driver", f"subject '{subj.text}' is the striking person"
        return "vru", f"subject '{subj.text}' is the struck person"
    return "other", f"subject '{subj.text}' is not a road user"


def driver_reference(sent: Span) -> tuple[str, str]:
    imp = find_impact(sent)
    toks = imp.tokens
    v, _ = voice(sent)
    subj = _subject(imp, sent)
    agent = _agent(imp.verb) if imp.verb is not None else None
    for t in toks:
        if category(t) == "driver":
            return "person", f"driver noun '{t.text}' in impact clause"
        if category(t) in ("person", "pronoun") and _has_driving_modifier(t):
            return "person", f"'{t.text} driving …' in impact clause"
    striker = agent if v == "passive_with_agent" else (subj if v == "active" else None)
    if striker is not None and category(striker) in ("person", "pronoun"):
        return "person", f"person '{striker.text}' is the striking party"
    for t in toks:
        if category(t) == "vehicle":
            return "vehicle", f"vehicle noun '{t.text}' in impact clause"
    return "absent", "no driver or vehicle in impact clause"


def _vru_like(t: Token) -> bool:
    words = " ".join(x.text for x in t.subtree)
    # codebook 0: motorcyclists are not VRUs ("the motorcycle rider", "a teen riding a dirt
    # bike"), v1.10
    if lx.MOTOR_RIDE_RE.search(words):
        return False
    if category(t) == "vru":
        return True
    if category(t) in ("person", "pronoun"):
        return bool(lx.VRU_CONTEXT.search(words))
    return False


def vru_as_actor(sent: Span) -> tuple[bool, str]:
    # "pedestrian in collision with vehicle"
    for t in sent:
        if (
            _lower(t) == "in"
            and t.i + 1 < len(sent.doc)
            and _lower(sent.doc[t.i + 1]) == "collision"
        ):
            if _vru_like(t.head):
                return True, f"VRU '{t.head.text}' + 'in collision with'"
    imp = find_impact(sent)
    v = imp.verb
    if v is None:
        return False, "no impact verb"
    vo, _ = voice(sent)
    if vo not in ("active", "intransitive"):
        return False, f"VRU not presented as actor (voice {vo})"
    subj = _subject(imp, sent)
    if subj is not None and _vru_like(subj):
        return True, f"VRU '{subj.text}' is subject of '{v.text}'"
    return False, "subject is not a VRU"


def accident_term(sent: Span) -> tuple[bool, str]:
    for t in sent:
        if _lemma(t) == "accident" and t.pos_ == "NOUN" and not _in_charge_name(t):
            return True, f"'{t.text}'"
    return False, "no 'accident'"


# hitter (codebook §3.2): counted as `person` in this attribute only, never as road users
HITTER_PERSONS = {
    "suspect",
    "suspects",
    "accused",
    "officer",
    "officers",
    "motorcyclist",
    "motorcyclists",
}
RELATIVE = {"who", "that", "which", "whom"}
NO_AGENT_VOICES = {"agentless_passive", "intransitive", "nominal"}


def _person_kind(h: Token) -> str:
    return "driver" if _has_driving_modifier(h) or _said_driving(h) else "person"


def _clause_subject(v: Token) -> Token | None:
    """The subject a verb has, or shares with the verb it hangs on: "hit a man while
    driving", "the woman driving the bus", "was driving and struck"."""
    for _ in range(6):
        s = next((c for c in v.children if c.dep_ in ("nsubj", "nsubjpass")), None)
        if s is not None and _lower(s) not in RELATIVE:
            return s
        if v.dep_ in ("acl", "relcl"):
            return v.head
        if v.dep_ == "pcomp" and v.head.head is not v.head:
            v = v.head.head
        elif v.dep_ in ("advcl", "xcomp", "conj") and v.head is not v:
            v = v.head
        else:
            return None
    return None


def _said(h: Token, lemmas: set[str], ok) -> bool:
    """The sentence says the one hitting was doing this: `h` is the subject of such a
    verb, or `h` is "he", "she" or "they" and an earlier person is (D-130)."""
    for d in h.sent:
        if d.pos_ not in ("VERB", "AUX") or d.dep_ in ("compound", "amod"):
            continue
        if _lemma(d) not in lemmas and _lower(d) not in lemmas:
            continue
        if not ok(d):
            continue
        subj = _clause_subject(d)
        if subj is None:
            continue
        if subj.i == h.i:
            return True
        if category(h) == "pronoun" and subj.i < h.i and category(subj) != "vehicle":
            return True
    return False


def _clause_words(d: Token) -> str:
    """The verb's own clause, without the clauses joined to it ("… when he collided …")."""
    skip = {t.i for c in d.children if c.dep_ in ("advcl", "conj", "ccomp") for t in c.subtree}
    return re.sub(r"\s*-\s*", "-", " ".join(t.text for t in d.subtree if t.i not in skip))


def _said_driving(h: Token) -> bool:
    return _said(h, lx.DRIVE_LEMMAS, lambda d: True)


def _said_riding(h: Token) -> bool:
    """Riding a bike, e-bike or e-scooter. Riding a motorcycle does not count."""

    def ok(d: Token) -> bool:
        words = _clause_words(d)
        if lx.MOTOR_RIDE_RE.search(words):
            return False
        subj = _clause_subject(d)
        return bool(lx.VRU_VEHICLE_RE.search(words)) or (
            subj is not None and category(subj) == "vru"
        )

    if _said(h, lx.RIDE_LEMMAS, ok):
        return True
    # "collided with a car while on a bicycle"
    words = re.sub(r"\s*-\s*", "-", h.sent.text)
    m = re.search(r"\bwhile on (?:a|an|his|her|their) ([\w-]+ )?([\w-]+)", words, re.I)
    return bool(
        m and lx.VRU_VEHICLE_RE.search(m.group(0)) and not lx.MOTOR_RIDE_RE.search(m.group(0))
    )


def _own_words(h: Token) -> str:
    """The noun with the words before it, without its clauses: "the e-bike" of "the e-bike
    he was riding". The tokenizer splits "e-bike" in three, so a hyphen is followed."""
    end = h.i + 1
    nxt = _tok(h.doc, end)
    if nxt is not None and nxt.text == "-":
        end += 2
    return re.sub(r"\s*-\s*", "-", h.doc[h.left_edge.i : end].text)


def _resolve_hitter(h: Token | None) -> tuple[Token | None, str]:
    if h is None or h.dep_ == "expl":
        return None, "unclear"
    if _lower(h) in RELATIVE:
        v = h.head
        if (
            v.dep_ in ("relcl", "acl")
            and v.head is not v
            and v.head.pos_ in ("NOUN", "PROPN", "PRON")
        ):
            h = v.head
        else:
            return h, "unclear"
    low, cat = _lower(h), category(h)
    # "the motorcycle rider", "a teen riding a dirt bike": a person here, not the cyclist
    motor = bool(lx.MOTOR_RIDE_RE.search(" ".join(x.text for x in h.subtree)))
    if cat == "vru" and motor:
        return h, _person_kind(h)
    if cat in ("driver", "vru", "vehicle"):
        return h, cat
    if cat in ("person", "pronoun"):
        if _has_driving_modifier(h) or _said_driving(h):
            return h, "driver"
        # a personal pronoun after a driver noun in the same sentence refers to that driver
        if cat == "pronoun" and any(category(t) == "driver" for t in h.doc[: h.i]):
            return h, "driver"
        return h, "vru" if not motor and (_vru_like(h) or _said_riding(h)) else "person"
    if low in HITTER_PERSONS or _lemma(h) in HITTER_PERSONS:
        return h, _person_kind(h)
    # a named person: NER PERSON with no determiner ("Smith", not "a Toyota Sienna")
    if h.ent_type_ == "PERSON" and not any(c.dep_ == "det" for c in h.children):
        return h, _person_kind(h)
    if low == "old" and any(_lower(t) == "year" for t in h.subtree):  # "a 39-year-old"
        return h, _person_kind(h)
    if low == "one":  # "one of the suspects"
        for t in h.subtree:
            if t is not h and (_lower(t) in HITTER_PERSONS or category(t) in ("person", "driver")):
                return h, "driver" if category(t) == "driver" else "person"
    if low == "it":
        return h, "other"
    if low in ("someone", "somebody"):  # a person, though not which one (D-130)
        return h, "person"
    if h.pos_ == "PRON":
        return h, "unclear"
    # a part of a vehicle: "the driver's side of the truck", "a tractor unit"
    if _lemma(h) in lx.VEHICLE_PARTS | {"unit"}:
        for c in h.children:
            if c.dep_ == "compound" and category(c) == "vehicle":
                return c, "vehicle"
        for c in h.children:
            if c.dep_ == "prep" and _lower(c) == "of":
                for g in c.children:
                    if g.dep_ == "pobj" and category(g) == "vehicle":
                        return g, "vehicle"
    # the cyclist's own bike: "the e-bike he was riding collided with a car"
    own = _own_words(h)
    if lx.VRU_VEHICLE_RE.search(own) and not lx.MOTOR_RIDE_RE.search(own):
        return h, "vru"
    return h, "other"


def hitter(sent: Span) -> tuple[str, str]:
    """Who or what the impact clause shows hitting (codebook §3.2, D-109)."""
    v, _ = voice(sent)
    if v in NO_AGENT_VOICES:
        return "none", f"no hitter in the grammar (voice {v})"
    imp = find_impact(sent)
    if imp.verb is None:
        return "none", "no impact verb"
    h = _agent(imp.verb) if v == "passive_with_agent" else _subject(imp, sent)
    tok, kind = _resolve_hitter(h)
    if kind == "unclear":
        return "unclear", "hitter slot, but no hitter found" + (
            f" ('{tok.text}')" if tok is not None else ""
        )
    return kind, f"'{' '.join(t.text for t in tok.subtree)}' is shown hitting"


def _hitting_side(sent: Span) -> set[int]:
    """Tokens of the phrase for the one hitting: the subject of an active impact verb or
    the by-agent of a passive one, the noun phrase that holds it ("the driver of the
    vehicle that struck him"), and what an active hitter struck with ("with his car").
    The struck party's own words are never part of it."""
    imp = find_impact(sent)
    v = imp.verb
    if v is None:
        return set()
    vo, _ = voice(sent)
    if vo == "passive_with_agent":
        h = _agent(v)
    elif vo == "active":
        h = _subject(imp, sent)
    else:
        return set()
    if h is None:
        return set()
    if _lower(h) in RELATIVE and v.dep_ in ("relcl", "acl") and v.head is not v:
        h = v.head
    while h.dep_ == "pobj" and h.head.dep_ == "prep" and h.head.head.pos_ in ("NOUN", "PROPN"):
        h = h.head.head
    side = {t.i for t in h.subtree}
    if vo == "active":
        for j in [v, *_joined(v)]:
            for c in j.children:
                if c.dep_ == "prep" and _lower(c) == "with":
                    side |= {t.i for t in c.subtree}
    return side - {t.i for o in _objects(v) for t in o.subtree}


def _struck(sent: Span) -> list[Token]:
    imp = find_impact(sent)
    v = imp.verb
    if v is None:
        return []
    out = list(_objects(v))
    subj = _subject(imp, sent)
    if subj is not None and voice(sent)[0] in ("passive_with_agent", "agentless_passive"):
        out.append(subj)
    return out


def occupant_cue(sent: Span) -> tuple[bool, str]:
    """Whether the sentence has a cue that the person struck was in a vehicle (codebook 3.3,
    D-39, D-117). Used by the article filter (`collect.crash.is_crash_article`), not shown
    as a label."""
    for t in _struck(sent):
        if category(t) == "vehicle" and any(c.dep_ == "poss" for c in t.children):
            return True, f"the party struck is a person's vehicle ('{t.text}')"
    cues = list(lx.OCCUPANT_RE.finditer(sent.text))
    if not cues:
        return False, "no occupant cue"
    side = _hitting_side(sent)
    base = sent[0].idx
    for m in cues:
        toks = [t for t in sent if t.idx - base < m.end() and t.idx - base + len(t) > m.start()]
        if not toks or not all(t.i in side for t in toks):
            return True, f"'{m.group(0)}'"
    return False, f"'{cues[0].group(0)}' is in the phrase for the one hitting"


def label_crash_sentence(sent: Span) -> dict[str, tuple]:
    return {
        "voice": voice(sent),
        "driver_reference": driver_reference(sent),
        "focus": focus(sent),
        "vru_as_actor": vru_as_actor(sent),
        "accident_term": accident_term(sent),
        "hitter": hitter(sent),
    }

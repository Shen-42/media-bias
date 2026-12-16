"""Word lists from codebook.md v1.0. Change the codebook before changing these."""

import re

# Codebook 0 (D-02). Single-word impact verb lemmas.
IMPACT_LEMMAS = {"hit", "strike", "collide", "crash", "pin", "drag", "clip", "door", "ram"}
# Verb + particle/preposition combinations (lemma, particle).
IMPACT_PHRASAL = {
    ("run", "over"),
    ("knock", "down"),
    ("knock", "over"),
    ("mow", "down"),
    ("back", "into"),
    ("plow", "into"),
    ("plough", "into"),
    ("slam", "into"),
    ("smash", "into"),
    ("crash", "into"),
}
# Impact verbs that are transitive (a missing object signals a reduced passive in headlines).
TRANSITIVE_IMPACT = {"hit", "strike", "pin", "drag", "clip", "door", "ram", "run", "knock", "mow"}
# Impact verbs that cannot be passive ("was collided" is ungrammatical).
INTRANSITIVE_IMPACT = {"collide", "crash"}
# Verbs whose struck party is a prepositional object ("crashed into X", "collided with X").
PREP_IMPACT = {
    "collide": {"with"},
    "crash": {"into"},
    "slam": {"into"},
    "smash": {"into"},
    "plow": {"into"},
    "plough": {"into"},
    "back": {"into"},
}

# What a collision does to the party struck. Joined to an impact verb, with no subject of its
# own, such a verb carries the struck party or the by-phrase: "struck and killed a pedestrian",
# "hit and injured by a driver" (codebook 2.1, D-116).
HARM_LEMMAS = {"kill", "injure", "hurt", "wound", "drag", "pin", "knock", "throw", "crush", "trap"}

# Cues that a person struck was in a vehicle (D-39; codebook 3.3). The possessives need a word
# boundary: "another car" is not "her car" (D-117).
OCCUPANT_RE = re.compile(
    r"driver of|\b(?:his|her|their) car\b|passenger|behind the wheel|inside the vehicle"
    r"|occupants?|motorcyclist",
    re.I,
)

# Codebook 0 (D-03, D-31).
COLLISION_NOUNS = {"crash", "collision", "accident", "hit-and-run"}

VRU_NOUNS = {
    "pedestrian",
    "cyclist",
    "bicyclist",
    "biker",
    "e-biker",
    "rider",
    "scooterist",
    "jogger",
    "runner",
    "walker",
}
DRIVER_NOUNS = {"driver", "motorist", "operator", "trucker", "chauffeur"}
VEHICLE_NOUNS = {
    "car",
    "vehicle",
    "suv",
    "truck",
    "pickup",
    "van",
    "minivan",
    "bus",
    "streetcar",
    "sedan",
    "motorcycle",
    "cab",
    "taxi",
    "jeep",
    "tractor-trailer",
    "trailer",
    "ttc",
    "lorry",
    "auto",
    "automobile",
    "hatchback",
    "coupe",
    "convertible",
    "crossover",
    "ambulance",
    "cruiser",
}
# General kinds of vehicle added in v1.10 (D-130). Never makes or models.
VEHICLE_NOUNS |= {
    "robotaxi",
    "tractor",
    "atv",
    "utv",
    "snowmobile",
    "moped",
    "motorbike",
    "minibus",
}
# Parts of a vehicle: "the driver's side of the truck" shows the truck hitting (D-130).
VEHICLE_PARTS = {"side", "front", "rear", "back", "bumper", "mirror", "door", "hood", "wheel"}
# What a pedestrian or cyclist rides, and what a motorcyclist rides (D-130). A rider of the
# first kind is the cyclist; a rider of the second stays a person.
VRU_VEHICLE_RE = re.compile(r"\b(bicycle|e-?bike|e-?scooter|bike|scooter)s?\b", re.I)
MOTOR_RIDE_RE = re.compile(
    r"\b(motorcycle|motorbike|dirt bike|moped|minibike|motor scooter)s?\b", re.I
)
# Lemmas and word forms: the small parser lemmatizes "riding" as "rid".
DRIVE_LEMMAS = {"drive", "drives", "driving", "drove", "driven"}
RIDE_LEMMAS = {"ride", "rides", "riding", "rode", "ridden", "cycle", "cycling", "cycled"}

PERSON_NOUNS = {
    "man",
    "woman",
    "boy",
    "girl",
    "child",
    "kid",
    "senior",
    "teen",
    "teenager",
    "person",
    "people",
    "victim",
    "toddler",
    "student",
    "resident",
    "mother",
    "father",
    "grandmother",
    "grandfather",
    "youth",
    "male",
    "female",
    "adult",
    "individual",
}
PRONOUNS = {"he", "she", "they", "him", "her", "them"}
# Codebook v1.1 (D-69).
CHARGE_ACCIDENT_RE = re.compile(
    r"(?:remain|stop)\w*\s+(?:at\s+the\s+scene\s+of|after)\s+(?:an?|the)\s+accident", re.I
)
# "leaving the scene of an accident" is a charge name only after a charge cue ("charged
# with", "pleaded guilty to", "wanted for"); without one it usually narrates the crash
# ("the driver fled the scene of the accident") and keeps `accident_term` (D-108).
LEAVE_SCENE_RE = re.compile(
    r"\b(?:leav|left|flee|fled)\w*\s+the\s+scene\s+of\s+(?:an?|the)\s+accident", re.I
)
CHARGE_CUE_RE = re.compile(
    r"\bcharg\w*|\bplead\w*\s+guilty|\bpleaded\s+guilty|\bguilty\s+of|\bconvicted\s+of"
    r"|\bwanted\s+for|\bcounts?\s+of",
    re.I,
)
GENERAL_RE = re.compile(
    r"per cent|percent|\d\s?%|statistic|\bstats\b|data (?:show|from)|so far (?:this year|in 20\d\d)"
    r"|the number of|\binstances\b",
    re.I,
)
EMERGENCY_NOUNS = {"ambulance", "cruiser", "firetruck"}

VRU_CONTEXT = re.compile(r"\b(bike|bicycle|e-bike|ebike|scooter|walking|crossing|cycling)\b", re.I)

# Codebook 2.6 (labeling-function lexicon for vru_conduct_detail; not a rule-system label).
CONDUCT_RE = re.compile(
    r"\bhelmet|dark(?:-coloured| colored| coloured)? cloth|dressed in dark|wearing dark"
    r"|headphones|earbuds|on (?:his|her|their) phone|texting|mid-?block|jaywalk"
    r"|outside (?:of )?(?:a|the) crosswalk|not in (?:a|the) crosswalk"
    r"|against (?:the|a) (?:red|light|signal)"
    r"|ran a red|darted|stepped (?:out |off )?into|into the path of|reflective|high-visibility"
    r"|no lights|without lights|intoxicated pedestrian|crossing (?:against|outside)",
    re.I,
)

# Codebook 4.3 (labeling-function lexicon for thematic_cue).
THEMATIC_RE = re.compile(
    r"\bvision zero|this year|so far in 20\d\d|since 20\d\d|statistic|data show|per cent of"
    r"|road design|protected (?:bike )?lane|bike lane|speed limit|traffic calming|safety measure"
    r"|deadliest|road safety|advocat|safer streets|infrastructure|intersection has (?:a )?history"
    r"|calls? for (?:changes|safety|a review)|city council"
    r"|\b\d+(?:st|nd|rd|th) (?:pedestrian|cyclist)"
    r" (?:death|killed|fatality)|pedestrian deaths|cyclist deaths|traffic deaths|fatalities",
    re.I,
)

# Codebook 4.2 (D-12).
FLED_RE = re.compile(
    r"\bfled\b|fail(?:ed|ing|ure)? to (?:remain|stop)|hit-and-run|drove (?:away|off)"
    r"|left the scene|did not remain|didn't remain|took off",
    re.I,
)
IMPAIRED_RE = re.compile(r"\bimpaired|\bimpairment|under the influence|over 80|blood alcohol", re.I)
CRIMINAL_CHARGE_RE = re.compile(
    r"dangerous (?:operation|driving)|criminal negligence|impaired operation|impaired driving"
    r"|manslaughter|stunt driving|street racing|racing",
    re.I,
)
HTA_CHARGE_RE = re.compile(
    r"careless driving|fail(?:ed|ing|ure)? to yield|highway traffic act|\bhta\b|fail to stop for"
    r"|disobey|red light camera",
    re.I,
)

SEVERITY_FATAL_RE = re.compile(
    r"\b(?:died|dies|dead|killed|fatal|fatally|pronounced dead|succumbed|deceased|death)\b", re.I
)
SEVERITY_INJURY_RE = re.compile(
    r"injur|hurt|hospital|trauma centre|wounds|critical condition|serious condition", re.I
)
SEVERITY_NONE_RE = re.compile(
    r"no (?:one|injuries) (?:was )?(?:hurt|injured|reported)|not injured|uninjured|no injuries",
    re.I,
)

SPEECH_VERBS = {
    "say",
    "tell",
    "state",
    "report",
    "allege",
    "confirm",
    "add",
    "note",
    "explain",
    "describe",
    "write",
    "claim",
    "believe",
    "according",
}

# Codebook: crash framing (v1.1) and bike lane / transit coverage (v1.5 draft)

Status: v1.0, frozen for Phase 2 (2026-11-19). Every example sentence is **synthetic**, written to illustrate a rule. Synthetic examples keep article text out of the repo and out of the Qwen prompts, so no test sentence can leak into a prompt.

This file is the source of truth for labels. Code must not add, rename, or redefine a label without changing this file first. Decisions that resolved earlier ambiguities are tagged with their `DECISIONS.md` entry, for example (D-03).

Labels follow the five dimensions shared across the crash-reporting literature: focus, agency, grammatical voice, language, and narrative framing. Mappings to prior studies are in `docs/related-work.md`.

## 0. Scope and terms

- **In-scope crash:** a motor vehicle (car, SUV, truck, van, bus, TTC bus, streetcar, motorcycle) struck at least one pedestrian or cyclist. Fatal or non-fatal. Car-only crashes are out. A cyclist striking a pedestrian is out (D-01).
- **VRU:** vulnerable road user. Pedestrians include wheelchair and mobility-device users. Cyclists include e-bike and e-scooter riders. Motorcyclists are not VRUs (D-01).
- **Impact verbs** (lemmas): hit, strike, run over, collide, crash (into), knock down, mow down, pin, drag, clip, door, back into, plow into, slam into, ram (D-02).
- **Collision nouns:** crash, collision, accident, hit-and-run (D-03, D-31).
- **Impact clause:** the clause whose main predicate is the first impact verb in sentence order. If the sentence has no impact verb, the main clause.
- Headlines and body sentences get the same labels and are scored separately.

## 1. Sentence filter

### 1.1 `crash_sentence` (yes / no)

**Definition.** The sentence describes the collision itself: it contains an impact verb or a collision noun, plus at least one road user (pedestrian, cyclist, driver, or vehicle).

**Decision rules.**
- Excluded even if a road user is present: road closures, the investigation, witness or dashcam appeals, hospital transport, and death or injury reports, unless the same sentence also mentions the collision.
- A collision noun with no road user ("The crash happened around 9 p.m.") is excluded.
- "A cyclist died" alone is excluded (no impact verb or collision noun). "A cyclist died after the crash" is included (D-04).
- General statements about crashes are excluded: statistics, trends, or counts ("pedestrian collisions rise 30 per cent in the fall", "the third fatal collision so far in 2025"). They are scored by `thematic_cue` (D-69).
- A charge name is not a collision noun: "charged with failing to remain at the scene of an accident" (D-69). "Leaving the scene of an accident" is a charge name too when a charge cue comes before it in the sentence ("charged with", "pleaded guilty to", "wanted for"); without one it narrates the crash and "accident" counts ("the driver fled the scene of the accident") (D-108).
- An emergency vehicle (ambulance, police cruiser, fire truck) is a road user only when it is a party to the collision: "a pedestrian was struck by an ambulance" is in; "an ambulance arrived at the crash scene" is out (D-69).
- A separate collision with no pedestrian, cyclist, or struck person is out, even in an in-scope article: "the driver then struck a fence and two parked cars" (D-69).
- A person noun with no role ("a man", "a woman", "a 70-year-old") who is struck by a vehicle or driver is the pedestrian or cyclist for every label (D-69).

**Positive.** "A cyclist was struck by a driver at Bloor Street and Spadina Avenue on Tuesday." / "A pedestrian is dead after a collision with a TTC bus in Scarborough."

**Negative.** "Police closed Bloor Street between Spadina and Bathurst for the investigation." / "The victim was taken to a trauma centre with life-threatening injuries."

### 1.2 `vru_sentence` (yes / no)

**Definition.** Any body sentence in a crash article that mentions a VRU (by role noun, description, name, or pronoun linked by coreference). Used only as the unit for `vru_conduct_detail` (D-10).

**Positive.** "The cyclist was not wearing a helmet." / "She was crossing the street with her dog."

**Negative.** "The road reopened around 6 a.m." / "The driver stayed at the scene."

## 2. Sentence labels (crash sentences, except 2.6)

### 2.1 `voice`

Values: `active`, `passive_with_agent`, `agentless_passive`, `intransitive`, `nominal`. Computed on the impact clause. `intransitive` and `nominal` are reported separately and never merged into `agentless_passive`.

| Value | Definition |
|---|---|
| `active` | Active impact verb with the striking party as subject and the struck party as object or prepositional object ("crashed into a cyclist"). |
| `passive_with_agent` | Passive impact verb with the striking party in a "by" phrase. |
| `agentless_passive` | Passive impact verb with no "by" phrase. |
| `intransitive` | Impact verb with no struck road user as object: "a car crashed", "the SUV crashed into a pole", "a cyclist and a car collided" (D-05). |
| `nominal` | No impact verb; the collision appears only as a noun ("Pedestrian dead after collision"). |

**Decision rules (D-05).**
- Impact verb present → label it by its form. No impact verb, but a collision noun → `nominal`.
- Get-passives ("got hit") and reduced passives with no auxiliary ("Cyclist struck by car on Bloor") are passives.
- If the impact verb sits in a subordinate clause ("Police say a car hit a cyclist"), label that clause.
- Two impact clauses → label the first in sentence order.
- "A cyclist died after being struck" → `agentless_passive` (the impact clause is "being struck").
- A bare passive verb coordinated with the impact verb shares its by-phrase: "A woman was struck and killed by a TTC bus" → `passive_with_agent`, and the bus is in the impact clause (D-109).
- A verb joined to the impact verb, with no subject of its own, that says what the collision did (kill, injure, hurt, wound, drag, pin, knock, throw, crush, trap, or another impact verb) carries the struck party for it: "A driver struck and killed a pedestrian" → `active`, and "a pedestrian" is in the impact clause. The same holds across three verbs ("struck, dragged and killed by a truck" → `passive_with_agent`). A joined verb of another kind adds nothing: "strike down parts of the law and replace them" (D-116). The struck party read this way gives the hitter and the voice only. It does not decide whether the sentence is a crash sentence: "A car struck and knocked down a pole" stays a crash sentence, a known limit (D-118).

| Value | Positive | Negative |
|---|---|---|
| `active` | "A driver struck a cyclist on Queen Street West." / "An SUV hit a pedestrian at Yonge and Eglinton." | "A cyclist was struck by a driver." / "A pedestrian was hit near Dundas Square." |
| `passive_with_agent` | "A pedestrian was hit by a pickup truck in North York." / "Cyclist struck by streetcar on King Street." | "A pedestrian was hit in North York." / "A pickup truck hit a pedestrian." |
| `agentless_passive` | "A cyclist was struck near Spadina Avenue on Monday night." / "A woman, 70, died after being hit while crossing Lawrence Avenue East." | "A woman, 70, was hit by a driver on Lawrence Avenue East." / "A cyclist is dead after a collision on Bloor." |
| `intransitive` | "A cyclist and a car collided at Harbord and Spadina." / "An SUV crashed into a bus shelter on Lawrence Avenue, injuring a pedestrian." | "The car crashed into a pedestrian." / "A cyclist was struck on Danforth Avenue." |
| `nominal` | "Pedestrian dead after collision in Etobicoke." / "A cyclist is in hospital following a crash involving a dump truck." | "A dump truck hit a cyclist." / "A cyclist was hit." |

### 2.2 `driver_reference`

Values: `person`, `vehicle`, `absent`. Computed on the impact clause.

| Value | Definition |
|---|---|
| `person` | A human driver appears in the impact clause: role noun (driver, motorist, operator), person description ("a 34-year-old man"), pronoun linked to the driver, or name. |
| `vehicle` | No human driver; a vehicle appears in the impact clause, as agent or as the other party ("A cyclist collided with a car") (D-06). |
| `absent` | Neither a driver nor a vehicle appears in the impact clause. |

**Decision rules.**
- Precedence: any human driver in the impact clause → `person` ("the driver of a pickup struck…").
- "TTC bus operator" → `person`. "The TTC bus" and "the TTC" → `vehicle` (D-06).
- *Semi* (alone, or before "-truck" or "-trailer") and *U-Haul* are vehicle words; "semi-final" and "semi-automatic" are not. "Semi-tractor" is not yet matched (9 sentences across the three databases; D-109).
- A driver mentioned only in another clause ("A cyclist was struck, and the driver stayed") does not count.

| Value | Positive | Negative |
|---|---|---|
| `person` | "The driver of a pickup truck struck a pedestrian." / "A man, 41, driving an SUV hit a cyclist." | "A pickup truck struck a pedestrian." / "A pedestrian was struck." |
| `vehicle` | "A car hit a cyclist on Bloor." / "A cyclist collided with a streetcar." | "A motorist hit a cyclist on Bloor." / "A cyclist was hit on Bloor." |
| `absent` | "A pedestrian was struck in Scarborough." / "Cyclist hit near High Park." | "A pedestrian was struck by a van in Scarborough." / "A driver hit a cyclist near High Park." |

### 2.3 `focus`

Values: `vru`, `driver`, `vehicle`, `other`. The grammatical subject of the impact clause.

**Decision rules.**
- Take the subject from the impact clause, not the reporting clause ("Police say a car hit a cyclist" → `vehicle`).
- `nominal` sentences: subject of the main clause ("Pedestrian dead after collision" → `vru`).
- Expletive or event subjects ("There was a collision", "The crash happened…") → `other`.
- Conjoined subject → category of the first conjunct ("A cyclist and a car collided" → `vru`) (D-07).

| Value | Positive | Negative |
|---|---|---|
| `vru` | "A cyclist was hit by a driver." / "A pedestrian was struck on Finch Avenue." | "A driver hit a cyclist." / "A car struck a pedestrian on Finch." |
| `driver` | "A driver struck a pedestrian on Jane Street." / "The motorist hit a cyclist and drove away." | "A pedestrian was struck by a driver on Jane Street." / "A van hit a cyclist." |
| `vehicle` | "A dump truck struck a cyclist on Bloor." / "A TTC bus hit a pedestrian at Kennedy station." | "A cyclist was struck by a dump truck." / "The truck driver struck a cyclist." |
| `other` | "There was a collision between a car and a cyclist at Dundas and Ossington." / "Police say a collision involving a pedestrian occurred overnight." | "A car and a cyclist collided at Dundas and Ossington." / "A pedestrian was hit overnight." |

### 2.4 `vru_as_actor` (yes / no)

**Definition.** The VRU is grammatically presented as an actor in the collision: subject (or first conjunct of the subject) of an impact verb, or head of "in collision with".

**Decision rules (D-08).**
- Yes: "A cyclist collided with a car", "pedestrian in collision with vehicle", "A cyclist and a car collided".
- No: the VRU is the object or passive subject of the impact verb.
- Movement without an impact verb ("stepped into the path of a vehicle") is not `vru_as_actor`; it is coded as `vru_conduct_detail`.
- A motorcycle, dirt bike or moped rider is not a VRU (§0), so "the motorcycle rider hit a pedestrian" is no (v1.10, D-130). Before v1.10 the rule read *rider* and *bike* as a cyclist.

**Positive.** "A cyclist collided with a car at Harbord Street and Spadina." / "Police say a pedestrian was in collision with a vehicle on Eglinton."

**Negative.** "A car collided with a cyclist at Harbord Street." / "A pedestrian was struck by a vehicle on Eglinton."

### 2.5 `accident_term` (yes / no)

**Definition.** The sentence uses the noun "accident(s)" for the crash.

**Decision rules (D-09).**
- Lemma `accident` only. "Accidentally" and "accidental" are not counted. "Incident" and "mishap" are not counted.
- Proper names containing the word do not count. Charge names count as proper names: "failing to remain at the scene of an accident" is `no` (D-69).
- Because "accident" is a collision noun (D-03), sentences like "The accident happened at Queen and Spadina" reach this label when they name a road user.

**Positive.** "A cyclist was killed in an accident with a truck on Bloor." / "Police say the pedestrian was struck in a hit-and-run accident."

**Negative.** "A cyclist was killed in a crash with a truck on Bloor." / "Police say the pedestrian was struck in a hit-and-run collision."

### 2.6 `vru_conduct_detail` (yes / no), on `vru_sentence` units

**Definition.** The sentence gives a detail about the VRU's behaviour, appearance, or equipment that a reader could take as bearing on fault: helmet, clothing or visibility, headphones or phone, crossing location relative to a crosswalk or signal, crossing against a signal, sudden movement ("stepped into the path", "darted out").

**Decision rules (D-10).**
- Unit: every `vru_sentence` in a crash article, not only crash sentences, because conduct details usually sit in their own sentence. Also rolled up to the article as `vru_conduct_any`.
- Count the detail whichever way it points ("was wearing a helmet" and "was not wearing a helmet" both count).
- Location alone ("at Bloor and Spadina") is not conduct.
- Driver conduct is not coded here.

**Positive.** "The cyclist was not wearing a helmet, police said." / "A pedestrian crossing mid-block was hit by a van on Kingston Road."

**Negative.** "The cyclist was taken to hospital with serious injuries." / "A pedestrian was hit by a van at Kingston Road and Midland Avenue."

## 3. Derived sentence attributes

### 3.1 `text_source`

Deterministic, not a labeling target. Precedence `quoted` > `police_matched` > `newsroom`.

| Value | Definition |
|---|---|
| `quoted` | Direct speech: the impact clause (or, for a non-crash sentence, most of the sentence) is inside quotation marks (D-11). |
| `police_matched` | Not quoted, and similarity to the linked police release is above the threshold tuned on the dev set. |
| `newsroom` | Neither. |

Indirect speech ("Police say a car struck a cyclist") is **not** `quoted`. It goes through release matching, and a separate boolean `attributed` records that the sentence names a source (D-11). `attributed` is true when a sentence that is not `quoted` reports what a named or described person, group, government or other body said, believes, wants or argues, including actions that state a position ("Police say…"; "The premier argues the lanes cause gridlock"; "Advocates rallied against the removal"; "Bradford vows to remove the lanes"). A sentence that only reports what a source did, with no statement or position ("The province removed the lanes"; "Council voted 15–10"), is not attributed (D-91).

| Value | Positive | Negative |
|---|---|---|
| `quoted` | "\"The vehicle struck the cyclist as she entered the intersection,\" Const. Smith said." / "\"It was an accident,\" a witness told reporters." | "Police say the vehicle struck the cyclist as she entered the intersection." / "Police said the driver 'remained at the scene' after a car hit a cyclist." (impact clause outside the quote) |
| `police_matched` | Release "It is reported that a vehicle was travelling eastbound on Bloor Street West and struck a cyclist." → article "A vehicle was travelling eastbound on Bloor Street West when it struck a cyclist." / release "The pedestrian was transported to hospital with serious injuries." → article "The pedestrian was taken to hospital with serious injuries." | "Cyclists have long called for a protected lane on this stretch." / "\"A vehicle struck a cyclist,\" police said." |
| `newsroom` | "It is the fourth cyclist death in Toronto this year." / "The intersection has no protected bike lane." | The two `police_matched` positives. |

### 3.2 `hitter` (derived sentence attribute, not a labeling target)

**Definition.** On each crash sentence, who or what the impact clause shows hitting the struck party. Computed by rules from the parse of the impact clause, like `text_source` (§3.1). It never changes `voice`, `driver_reference`, `focus` or `vru_as_actor`.

**Values.**

| Value | Meaning | Synthetic example (hitter in bold) |
|---|---|---|
| `driver` | A driver noun (§2.2), a person marked as driving, a person the same sentence says was driving, or *he/she/they* when a driver noun comes earlier in the same sentence | "**A driver** struck a cyclist on Queen Street." / "A cyclist was hit by **a man driving a van**." / "The driver was turning left when **they** struck a pedestrian." |
| `person` | A person who is not marked as driving: a person noun, he/she/they, a named person (a name with no article: "Smith", not "a Toyota Sienna"), an age noun ("a 39-year-old"), or one of *motorcyclist*, *suspect*, *accused*, *officer* | "**A man** struck a woman at the crosswalk." / "Police say **the accused** hit the cyclist." |
| `vehicle` | A vehicle noun from the lexicon (§0, §2.2), including *semi* and *U-Haul*, or a part of one ("the driver's side of **the truck**") | "**A car** hit a pedestrian." / "A cyclist was struck by **a semi**." |
| `vru` | A pedestrian or cyclist shown as the one acting, including a person whose hitter phrase shows them cycling, riding a scooter or walking, a person the same sentence says was riding a bike, e-bike or e-scooter, and the bike itself ("the e-bike he was riding collided with a car") | "**A cyclist** hit a car door." / "**A man on a bike** struck a pedestrian." |
| `other` | Anything else shown hitting: a make or model of car with no vehicle noun, a train, an object, or *it* | "A pedestrian was struck by **a Honda Civic**." / "**It** struck a woman on Bloor." / "A man was pinned by **a subway train**." |
| `none` | The grammar gives no hitter: `voice` is `agentless_passive`, `intransitive` or `nominal` | "A cyclist was struck near Spadina." / "The collision happened at noon." |
| `unclear` | The grammar has a hitter slot (`voice` is `active` or `passive_with_agent`), but the rule cannot find it, or finds a relative pronoun the parse does not link to a word | |

**Decision rules.**

- The hitter is the by-agent when `voice` is `passive_with_agent`, and the grammatical subject of the impact verb when `voice` is `active` (§2.1, §2.3 subject rules, including shared subjects of coordinated verbs).
- *Who*, *that* and *which* resolve to the noun their clause modifies, but only when the parse links them to it: "the vehicle **that** struck him" → *vehicle*. Otherwise the value is `unclear`.
- *It* is `other`. Something is shown hitting, and *it* names no driver. *It* is not resolved, because the extension has no coreference.
- A motorcyclist shown hitting is `person`, not `driver`. §0 says motorcyclists are not VRUs. Whether a motorcyclist striking a pedestrian or cyclist is in scope is a separate, open codebook question.
- *He*, *she* or *they* is `driver` when a driver noun comes earlier in the same sentence ("the driver … when they struck"). Otherwise it is `person`.
- The same sentence can say what the one hitting was doing (v1.10, D-130). "A man was driving an SUV when **he** struck a woman" is `driver`: the person hitting, or an earlier person that *he*, *she* or *they* follows, is the subject of *drive*. "A man was riding an e-scooter when **he** collided with a van" is `vru`: the same test with *ride* or *cycle* and a bicycle, e-bike or e-scooter, or "while on a bicycle". Riding a motorcycle, dirt bike or moped does not count, and "the motorcycle rider" is `person`. The pronoun is not resolved; the rule assumes it is the earlier person, which can be wrong when the sentence names two people.
- *Someone* and *somebody* are `person` (v1.10). Before, they were `unclear`.
- General vehicle words added in v1.10: *robotaxi*, *tractor*, *ATV*, *UTV*, *snowmobile*, *moped*, *motorbike*, *minibus*, *side-by-side* and *dirt bike*. They are vehicle nouns everywhere (§0), not only in `hitter`.
- *Suspect*, *accused* and *officer* count as `person` in this attribute only. They are not added to the person-noun lexicon, so `crash_sentence`, `driver_reference` and `focus` do not change.
- Car makes and models without a vehicle noun ("a white Lamborghini Urus") are `other`, not `vehicle`. There is no make or model list. So `vehicle` is an undercount and `other` an overcount of vehicles. Researcher-facing tables say so.
- `unclear` sentences are left out of the §4.9 counts (k and n), and are reported as their own count.

**Relation to prior studies.**

- Ralph et al. (2019) code agency (is an agent named) and object-based language (is the agent a vehicle). `hitter` gives both from one attribute: `none` is "no agent", and `vehicle` (with part of `other`) is "object-based".
- Unlike `driver_reference`, `hitter` looks only at the party shown doing the hitting. A driver mentioned elsewhere in the clause does not count. "A cyclist was struck by a car whose driver fled" has `driver_reference = person` but `hitter = vehicle`.

### 3.3 `occupant_cue` (derived sentence attribute, used by the article filter only)

**Definition.** On each crash sentence, whether the sentence gives a cue that the person struck was in a vehicle. The article filter treats a struck person with no pedestrian or cyclist word as a pedestrian only when no crash sentence in the article has such a cue (D-39, D-54). It is not a labeling target and is not reported as a rate.

**Cues.** "driver of", "his car", "her car", "their car" (as whole words: "another car" is not "her car"), "passenger", "behind the wheel", "inside the vehicle", "occupant(s)", "motorcyclist". Also, with no cue word: the party struck is a vehicle with a possessor ("his vehicle was struck", "struck her SUV").

**Decision rules (D-117).**

- A cue does not count when it sits in the phrase for the one hitting: the subject of an active impact verb or the by-agent of a passive one (§3.2), the noun phrase that holds it ("the driver of the vehicle that struck him"), or what an active hitter struck with ("struck her with his car").
- A cue in the struck party's own phrase always counts, and so does a cue anywhere else in the sentence, including a sentence with no impact verb ("The driver of the vehicle remained at the scene of the collision"). The grammar of such a sentence does not say whose vehicle it is.

| | Synthetic example |
|---|---|
| Counts | "The driver of a car and his passenger were hit by a truck." / "A man has died after his vehicle was struck by the driver of a stolen Audi." / "A motorcyclist was struck by a car." |
| Does not count | "A man was struck by the driver of a pickup truck." / "A man struck her with his car." / "A woman was struck from behind by a passenger car." |

## 4. Article labels

### 4.1 `driver_ever_mentioned` (yes / no)

**Definition.** Any sentence refers to a human driver: role noun (driver, motorist, operator), coreferent description, or name.

**Decision rules.**
- Primary count uses `newsroom` + `police_matched` sentences; a second count includes `quoted`.
- Any sentence counts, not only crash sentences. "The vehicle remained at the scene" does not count.
- Always reported split by `driver_exceptional`.

**Positive.** "A cyclist was struck on Bloor. … The driver, a 52-year-old man, remained at the scene." / "A pedestrian was hit by an SUV. … Police say the motorist was not injured."

**Negative.** "A cyclist was struck by a car on Bloor. … The vehicle remained at the scene." / "A pedestrian was hit by an SUV. … The victim was taken to hospital. … The road was closed for several hours."

### 4.2 `driver_exceptional` (yes / no)

**Definition.** The article describes the driver through exceptional behaviour: fled, impaired, a Criminal Code charge, or street racing / stunt driving.

**Decision rules (D-12).**
- Fled: "fled", "failed to remain", "hit-and-run", "drove away".
- Impaired: alcohol or drug impairment, stated or charged.
- Criminal Code charges: dangerous operation, impaired operation, criminal negligence, failure to stop after an accident.
- Street racing and stunt driving count.
- Highway Traffic Act charges (careless driving, failing to yield) do **not** count. They are recorded in a separate field `driver_hta_charge`.
- Speeding alone and a suspended licence alone do not count.

**Positive.** "The driver fled the scene and police are searching for a dark sedan." / "The driver, 29, was charged with impaired operation causing bodily harm."

**Negative.** "The driver remained at the scene and is cooperating with police." / "The driver was charged with careless driving under the Highway Traffic Act."

### 4.3 `thematic_frame` (yes / no)

**Definition.** The article mentions road design, crash trends, policy, statistics, or expert comment beyond the single episode. Computed from sentence-level `thematic_cue` (yes/no) on every body sentence; the article is thematic if any sentence is.

**Decision rules (D-13).**
- Counts: crash counts or rates, road design, policy (Vision Zero, speed limits, bike lanes), and any speaker (expert, advocate, politician) who refers to a cause, pattern, or fix beyond this crash.
- Does not count: details of this crash, police appeals, victim biography, a politician's condolences.

**Positive.** "It is the 12th pedestrian death on Toronto roads this year, according to police data." / "Advocates have called for a protected bike lane on this stretch of Bloor since 2019."

**Negative.** "Police are asking anyone with dashcam footage to come forward." / "The councillor said her thoughts are with the victim's family."

### 4.4 `police_overlap` (0–1, or null)

**Definition.** Share of the article's non-quoted body sentences with `text_source = police_matched` (D-14). Null when the article has no linked release, never zero.

**Positive (high).** A four-sentence brief with three sentences lightly edited from the release → 0.75. / A brief that copies the release's first two paragraphs → about 1.0.

**Negative (low or null).** A feature with interviews and one sentence from the release among 30 → about 0.03. / No linked release → null.

### 4.5 `severity`

Values: `fatal`, `injury`, `no_injury`, `unknown`. Recorded for both the article (what it reports when fetched) and the crash (the worst outcome across its articles) (D-15). "Life-threatening", "critical", "serious", "minor" → `injury`.

| Value | Positive | Negative |
|---|---|---|
| `fatal` | "A cyclist has died after being struck…" / "…was pronounced dead at the scene." | "…taken to hospital with life-threatening injuries." / "…sustained minor injuries." |
| `injury` | "…taken to hospital with serious injuries." / "…treated for minor injuries at the scene." | "…died in hospital." / "…was not injured." |
| `no_injury` | "No one was hurt." / "The cyclist was shaken but uninjured." | "…suffered a broken leg." / "…was killed." |
| `unknown` | "Police have not said whether anyone was hurt." / no injury information | Any of the above |

### 4.6 `road_users`

Multi-valued set: `pedestrian`, `cyclist`, `driver`, `transit_vehicle`. TTC bus or streetcar → `transit_vehicle`; add `driver` only if a driver or operator is mentioned (D-16). Articles without `pedestrian` or `cyclist` leave the crash set.

**Positive (`cyclist`, `transit_vehicle`).** "A cyclist was struck by a streetcar on King Street." / "A TTC bus hit a cyclist on Dufferin."

**Negative (for `cyclist`).** "A pedestrian was struck by a streetcar." / "A car hit a pedestrian on Dufferin."

### 4.7 `crash_id`

Links articles about the same crash: same date (± 1 day), same intersection or block, consistent road users.

**Same crash.** "A cyclist was struck on Bloor at Spadina Tuesday morning." and "Driver charged after cyclist hit at Bloor and Spadina on Tuesday."

**Different crash.** "A cyclist was struck at Bloor and Spadina on Tuesday." and "A cyclist was struck at Bloor and Bathurst on Tuesday."

### 4.8 `article_type`

Values: `initial`, `follow_up`, `roundup`. Primary analysis uses `initial`; `follow_up` is reported separately; `roundup` is excluded in v1.

**Decision rules (D-17).** `initial` is defined per outlet: the outlet's first article on the crash. Articles are labeled by the content fetched; the fetch timestamp is stored.

| Value | Positive | Negative |
|---|---|---|
| `initial` | "A cyclist is in hospital after being struck by a driver on Bloor on Tuesday morning." / "Police are investigating after a pedestrian was hit in Scarborough overnight." | "A driver has been charged in last week's crash that killed a cyclist." / "Three pedestrians were struck in separate collisions on Friday." |
| `follow_up` | "Police have identified the cyclist killed on Bloor last Tuesday." / "A vigil was held Sunday for the pedestrian killed on Finch." | The two `initial` positives |
| `roundup` | "Three pedestrians were struck in separate collisions across the city on Friday." / "Two cyclists were killed in Toronto this weekend." | The two `initial` positives |

### 4.9 `driver_not_agent` count (derived summary, not a labeling target)

**Definition.** For an article's non-quoted crash sentences, body and headline counted separately and leaving out `hitter = unclear`: how many (k of n) do not show a driver doing the hitting.

A sentence counts if `hitter` is `none`, `vehicle`, `other`, `person` or `vru`, or if `vru_as_actor` is yes. `accident_term` is counted on its own line, not in the group. This replaces the v1.7 rule, which used `voice` and `driver_reference` (D-106, D-109).

A second figure, `driver_not_agent_people`, groups `person` with `driver` (people against objects). It is reported next to the main figure, with the `person` share, and is the one compared with earlier studies, which contrast people with objects.

Reader-facing groups (only groups with at least one sentence are shown; a sentence can appear in more than one group only through `vru_as_actor`):

| Group | Rule | Reader wording (extension) |
|---|---|---|
| Driver shown hitting (not counted) | `hitter = driver` and `vru_as_actor` no | headline: "k of n sentences about the crash shows a driver doing the hitting" |
| No one | `hitter = none` | "We didn't find anyone shown hitting" |
| Vehicle | `hitter = vehicle` | "A vehicle shown hitting" |
| Something else | `hitter = other` | "Something other than a person shown hitting" |
| Person not called a driver | `hitter = person` | "A person shown hitting, but not called a driver" |
| Pedestrian or cyclist | `hitter = vru` or `vru_as_actor` yes | "The pedestrian or cyclist shown as acting" |
| Left out | `hitter = unclear` | listed, not counted |

**Decision rules.** As in v1.7: no weights and no score; a Wilson interval only when n ≥ 3; the extension pools newsroom and police-matched text, while pipeline tables split them.

**Counted.** "A cyclist was struck near Spadina Avenue on Monday night." (none) / "A car hit a cyclist on Bloor." (vehicle) / "It struck a woman." (other) / "A cyclist was struck by a car whose driver fled." (vehicle: the car is shown hitting)

Also counted, in the person group: "A man struck a woman at the crosswalk."

**Not counted.** "A driver struck a cyclist on Queen Street West." / "A cyclist was struck by a driver." / "A man driving a van hit a cyclist."

## 5. Recorded exceptions (recorded, not penalized)

- Hit-and-run with an unknown driver: `driver_reference = absent` is expected. A `hit_and_run` flag is stored.
- Text inside quotation marks: scored separately via `text_source`.


---

# Part B: bike lane and transit coverage (v1.5, draft)

Status: v1.5 draft (2026-11-20). Part A (sections 0–5) is unchanged. Examples are synthetic, as in Part A. Every stance label has examples on both sides, so the definitions do not favour either position.

## 7. Scope and units (v1.5)

### 7.1 `topic` (article; any of `crash`, `bike_lane`, `transit`)

- **`bike_lane`:** the article is mainly about on-street cycling infrastructure in Toronto or policy on it: bike lanes, cycle tracks, the bike network plan, Bill 212 lane removals and the court cases about them.
- **`transit`:** the article is mainly about public transit in Toronto: TTC or GO service, fares, funding, construction and new lines (Ontario Line, Eglinton Crosstown, Finch West).
- **`crash`:** Part A scope.
- "Mainly about" means the topic is named in the headline or is the subject of the first two body paragraphs. An article that mentions bike lanes once, in a crash story, is not `bike_lane`.
- A crime or police incident that happens on transit (a stabbing at a subway station, an assault on a bus) is not `transit` (D-76).
- The Toronto rules from Part A apply (D-40, D-54, D-58).

**Positive (`bike_lane`).** Headline "Council votes to keep the Bloor bike lanes" / lead "The province will begin removing the bike lanes on Yonge Street next week."
**Negative (`bike_lane`).** A crash story whose last paragraph says "The street has a painted bike lane." / A story about bike theft.
**Positive (`transit`).** Headline "TTC fares to rise 10 cents in January" / lead "The Eglinton Crosstown opened to riders on Sunday."
**Negative (`transit`).** A crash story in which a TTC bus struck a pedestrian (that is `crash`) / A story about Highway 401 lane closures.

### 7.2 Units

- **Sentence labels** (`policy_frame`, stance labels) apply to every headline and body sentence of a `bike_lane` or `transit` article.
- **Quote labels** (`source_role`) apply to each quote: a direct quote span, or indirect speech with a named or described speaker ("the councillor said").
- `text_source` (section 3.1) is computed for every sentence. Rates are reported by `text_source` and never pooled across `quoted` and `newsroom`. A quoted speaker's stance is the speaker's, not the outlet's.

## 8. Quote label

### 8.1 `source_role`

The role of the person or body quoted, from how the article identifies them.

| Value | Definition | Positive | Negative |
|---|---|---|---|
| `politician_city` | Mayor, city councillor, or their office | "\"The lanes stay,\" Coun. Lee said." / "The mayor's office said the plan is under review." | A city staffer (`agency_staff`) / A provincial minister (`politician_province`) |
| `politician_province` | Premier, MPP, provincial minister, or their office | "\"Drivers need relief,\" the transportation minister said." / "An MPP said the bill goes too far." | A federal MP (`other`) / A city councillor |
| `agency_staff` | Non-elected staff of the City, TTC, Metrolinx or another public agency | "A TTC spokesperson said service will resume Monday." / "City staff estimate the work will cost $12 million." | A police officer (`police`) / The TTC chair, if a councillor (`politician_city`) |
| `police` | Police officers or police spokespeople | "Const. Ali said officers will step up enforcement." | A paramedic (`other`) |
| `vru_advocate` | Cyclists, pedestrians, or groups that advocate for them | "\"I ride this route every day,\" said a cyclist." / "Cycle Toronto called the ruling a relief." | A driver who also cycles but is quoted as a driver (`driver_group`) |
| `driver_group` | Drivers, taxi or truck drivers, or groups that speak for them | "\"My commute doubled,\" one driver said." / "A drivers' association welcomed the bill." | A business owner talking about deliveries (`business`) |
| `business` | Business owners, BIAs, chambers of commerce, developers | "The BIA says sales fell after the lanes went in." / "A café owner said customers now arrive by bike." | A business-school professor (`expert`) |
| `expert` | Academics, planners, engineers, researchers speaking as experts | "A University of Toronto researcher said the data show fewer injuries." | A planner who works for the City (`agency_staff`) |
| `resident` | Residents or transit riders speaking for themselves | "\"The bus never comes,\" said a rider at Kennedy station." / "A resident said the street is quieter now." | A resident who heads a cycling group (`vru_advocate`) |
| `other` | Anyone else, including federal politicians, courts, unions and paramedics | "The judge wrote that the removal violates the Charter." | Any of the above |
| `unknown` | The article gives no role | "\"It's a mess,\" one person said." | Any of the above |

Decision rules:
- Use the role the article gives in that quote. If a person has two roles, use the one the article states next to the quote.
- Court rulings are `other`; v1.5 reports court quotes separately in the Bill 212 timeline.
- `agency_staff` is added to the PLAN.md list because transit stories quote TTC and Metrolinx staff often, and they fit no listed role (D-63).
- A body speaking as itself takes the role of its people: "the Ministry of Transportation" or "the province" is `politician_province`; "the city" or a City notice is `agency_staff`; a court ruling or decision is `other` (D-66).
- Opposition MPPs and party critics are `politician_province`. Ride-hail drivers are `driver_group` (D-66).
- A bare surname takes the role the article gives that person at first mention (D-66).
- The TTC board chair and city committee chairs are councillors: `politician_city`. A document (report, statement, release, briefing note) takes the role of the body that issued it. A company spokesperson is `business` (D-77).

## 9. Sentence labels (v1.5)

### 9.1 `policy_frame`

The main frame of the sentence, from the Policy Frames Codebook (Boydstun et al.). Five frames are kept; the rest collapse into `other`. Use `none` when the sentence has no policy content (event detail, scheduling, attribution).

| Value | Definition | Positive | Negative |
|---|---|---|---|
| `economic` | Costs, funding, budgets, business revenue, jobs | "Removing the lanes will cost the province $48 million." / "The fare increase will raise $30 million a year." | "The lanes opened in 2023." (`none`) |
| `safety` | Injury, death, crash risk, personal security | "Injuries on the street fell after the lanes were built." / "Riders say they feel unsafe on late-night buses." | "Traffic slowed during construction." (`quality_of_life`) |
| `quality_of_life` | Travel time, congestion, convenience, noise, daily life | "Drivers say the commute now takes 20 minutes longer." / "The new line will cut travel times for riders in the east end." | "The project is over budget." (`economic`) |
| `political` | Elections, party positions, government action as political conflict, jurisdiction between city and province | "The premier campaigned on removing the lanes." / "Council and the province are at odds over the plan." | "The court ruled the removal unconstitutional." (`legality`) |
| `legality` | Laws, courts, Charter rights, regulations, legal challenges | "The court ruled that the removal violates the Charter." / "The bill exempts the work from environmental assessment." | "The premier said he will keep his promise." (`political`) |
| `other` | Any other Boydstun frame: capacity and resources, morality, fairness, policy evaluation, public opinion, cultural identity, external regulation | "A poll found 55 per cent of residents support the plan." (public opinion) | Any of the above |
| `none` | No policy content | "Work begins Monday at 7 a.m." / "She spoke at a news conference." | Any of the above |

Decision rule: when a sentence carries two frames, use the one in the main clause.

### 9.2 Stance labels

Each stance label names one target. A sentence gets a value for every target; most sentences are `none` for most targets. Stance is the position the sentence states, either as its own claim or as the stated position of a named or described source (a person, group, government or other body). A position reported in neutral words still counts: "The province says the lanes slow traffic" is `oppose`.

- A stance needs an evaluation or an explicit position: the target is good or bad, works or fails, is needed or wasteful, or someone supports, opposes, praises, criticizes, or calls for or against it.
- Plans, actions, votes, schedules and facts with no stated evaluation are `none` ("The province plans to remove the lanes"; "Council voted 15–10 on the motion").
- Whose stance it is comes from where the sentence sits, not from the label: quoted text (`text_source` = `quoted`), attributed newsroom text (a newsroom sentence that names its source), and the outlet's own unattributed text are reported separately. An attributed stance is the source's position, never the outlet's.
- `stance_holder` (`source` | `outlet` | `none`), labeled on the measurement sample (D-87): who holds the stated position. `source` when every position in the sentence belongs to a named or described person, group, government or other body, quoted or reported, including actions that state a position ("Advocates rallied against the removal"; "Bradford vows to remove the lanes"; "Supporters of the removal argue the lanes cause congestion"). `outlet` when the sentence states a position as its own unattributed claim ("The lanes have made Bloor safer"; "The costly, delayed line"). `none` when every stance is `none`.
- Report the position as stated. Do not judge whether the source is right.
- Removal and cancellation: opposing the removal, cancellation or restriction of a target is support for it ("Advocates rallied against the removal of the Bloor lanes" is `support`); calling for removal is `oppose`. A government plan or action to remove a target, with no stated evaluation, is `none` ("The province is removing the lanes on Yonge Street").

#### 9.2.1 `stance_infrastructure` (`support` | `oppose` | `none`): toward cycling infrastructure

| Value | Positive | Negative |
|---|---|---|
| `support` | "\"These lanes save lives,\" a cyclist said." / "The lanes have made the street safer for everyone." | "The lanes cost $5 million." (`none`, a fact without evaluation) |
| `oppose` | "\"The lanes have choked this street,\" a driver said." / "The lanes have been a disaster for local shops." | "The province plans to remove the lanes." (`none`) |
| `none` | "Council will vote on the lanes Thursday." / "The ministry said the work will start in May." | Either positive above, or "The province says the lanes slow traffic." (`oppose`) |

#### 9.2.2 `stance_cyclists` (`positive` | `negative` | `none`): toward cyclists as people

Kept separate from infrastructure because coverage can favour cycling while criticizing cyclists (Rissel et al. 2010).

| Value | Positive | Negative |
|---|---|---|
| `positive` | "Most cyclists follow the rules and just want to get home safely." / "Cyclists have as much right to the road as anyone." | "A cyclist was struck at the intersection." (`none`) |
| `negative` | "Cyclists blow through red lights here every day." / "\"They think the road belongs to them,\" a driver said of cyclists." | "Police issued tickets to cyclists and drivers." (`none`) |
| `none` | "About 6,000 cyclists use the lanes each day." / "Cycle Toronto represents riders." | Either positive above |

#### 9.2.3 `stance_transit` (`support` | `oppose` | `none`): toward transit projects, funding or service expansion

Complaints about service quality alone are `none` here; they usually carry the `quality_of_life` frame.

| Value | Positive | Negative |
|---|---|---|
| `support` | "\"The city needs this line,\" a resident said." / "The extension will finally give the east end real transit." / "The mayor says the city needs more express buses." | "The line opens in 2031." (`none`) |
| `oppose` | "\"This subway is a waste of money,\" a councillor said." / "The project will tear up the neighbourhood for years for little gain." / "Residents' groups argue the line should stay underground." | "The project is behind schedule." (`none`) |
| `none` | "The TTC board meets Tuesday." / "Buses were delayed by 20 minutes." | Either positive above |

### 9.3 Feature, not a label

`loaded_language` is the score of `mediabiasgroup/da-roberta-babe-ft` on each sentence. It is reported as a descriptive feature next to the stance results, never as a stance label or labeling function. It was trained on US political news and does not measure stance on bike lanes or transit.


## 10. Comparison corpora (nice-to-haves, D-99 to D-101)

The comparison corpora use the v1 crash labels in §2 unchanged. They live in their own databases and never enter the Toronto results.

- **Urbanist outlets** (Spacing Toronto, The Local, Canadian Cycling Magazine): same Toronto filter and labels as v1.
- **Comparison cities** (Vancouver, Montreal): `is_toronto` is read as "in the outlet's city". The city filter follows the Toronto one: the city's own police (VPD; SPVM) wins, another force (RCMP, Sûreté du Québec, a suburban police service) or another municipality in the lead rules the article out.
- **City proper.** As for Toronto, the city means the municipality: Burnaby, Surrey, North and West Vancouver, Laval, Longueuil and the other suburbs are out. Vancouver Island is not Vancouver.
- **Crash reports only.** Comparison rates use initial reports whose headline is itself a crash sentence, in every group including Toronto. This keeps opinion and policy pieces that mention a crash out of the comparison.
- **No police matching outside Toronto.** No release archive was collected for other cities, so `text_source` there is `quoted` or `newsroom` only. City comparisons use **non-quoted text** (newsroom plus police-matched for Toronto), reported as its own measure and never as the v1 newsroom rate.

### 10.1 French (Radio-Canada, Montreal)

Same five grammatical labels and values. The rules (`nlp/rules_fr.py`) read Universal Dependencies parses.

| Label | French cues | Positive | Negative |
|---|---|---|---|
| crash sentence | impact verb (happer, heurter, frapper, percuter, renverser, faucher, écraser, emboutir, coincer, traîner, accrocher), "entrer en collision", or a collision noun (collision, accident, accrochage, carambolage, délit de fuite) plus a road user | "Un piéton a été happé par une voiture." | "La rue est fermée pour l'enquête." / "Le conducteur a été accusé de délit de fuite." (charge name) |
| `voice` = `agentless_passive` | être + participle, or se faire + infinitive, no "par" agent | "Une cycliste a été heurtée jeudi." / "Une cycliste s'est fait frapper." | "Un camion a percuté un cycliste." (`active`) |
| `voice` = `passive_with_agent` | passive + "par" agent (`obl:agent`) | "Un piéton a été happé par une voiture." | "Une cycliste a été heurtée." |
| `voice` = `intransitive` | "entrer en collision avec", or an impact verb with no struck road user | "Le cycliste est entré en collision avec une voiture." | |
| `voice` = `nominal` | collision noun, no impact verb | "Collision mortelle entre un piéton et un autobus" | |
| `driver_reference` | conducteur, conductrice, automobiliste, chauffeur, camionneur, chauffard → `person`; voiture, véhicule, camion, autobus, VUS … → `vehicle` | "Un conducteur a happé une piétonne." (`person`) | "Un camion a percuté un cycliste." (`vehicle`) |
| `accident_term` | the noun "accident" | "Un accident impliquant une cycliste…" | "…accusé d'avoir quitté les lieux d'un accident" (charge name) |

"Accident" is the usual word for a road crash in Quebec French, including in police communications, so `accident_term` rates are not comparable across languages and are reported for French without a cross-language comparison.

## Change log

- v1.10 (2026-12-16, on branch `study-correction-2`, not yet applied to the data): §3.2 `hitter` reads what the same sentence says the one hitting was doing: driving makes a `driver`, riding a bike, e-bike or e-scooter makes a `vru`, and a motorcycle rider stays a `person`. A part of a vehicle is the vehicle. *Someone* is a `person`. Ten general vehicle words added. §2.4: a motorcycle rider is no longer read as a cyclist shown as acting. The fixes come from the extension's row check, whose sentences are not study dev or test rows (D-130).
- v1.9 (2026-12-16, on branch `study-correction-2`, not yet applied to the data): §2.1, a verb joined to the impact verb carries the struck party ("struck and killed a pedestrian" is `active`). §3.3 `occupant_cue`, a derived attribute for the article filter: an occupant cue in the phrase for the one hitting no longer excludes an article, the possessive cues match whole words, and a struck vehicle with a possessor is a cue (D-116, D-117).
- v1.8 (2026-12-15): §3.2 `hitter`, a derived attribute: who or what the impact clause shows hitting. §4.9 now counts from `hitter`: sentences that do not show a driver doing the hitting, with `driver_not_agent_people` (people against objects) beside it. *Semi* and *U-Haul* added as vehicle words. The by-agent of a bare coordinated passive ("struck and killed by") is passed to the impact verb. Motorcyclists, suspects, accused and officers are `person` in `hitter` only. Rule labels rebuilt; published rates corrected (D-109).
- v1.7.1 (2026-11-28): §1.1 charge names include "leaving the scene of an accident" after a charge cue (D-108). Rule labels rebuilt for the affected articles.
- v1.7 (2026-11-28): §4.9 `driver_not_agent` count, a derived article summary for the extension and pipeline. No label changed (D-106).
- v1.1 (2026-11-21): settled five gaps the eval annotators found: general statements, charge names, emergency vehicles, separate car-only collisions, and bare person nouns (D-69). Test and dev crash labels were redone under v1.1.

- v1.0 (2026-11-19): "hit-and-run" added as a collision noun (D-31).
- v1.0 (2026-11-19): resolved all draft flags (D-01 to D-17); added "accident" as a collision noun, the `vru_sentence` unit, `thematic_cue`, `attributed`, `driver_hta_charge`; extended the impact verb list.
- v1.5 draft (2026-11-20): added Part B (sections 7–9): `topic`, `source_role` (with `agency_staff`, D-63), `policy_frame`, `stance_infrastructure`, `stance_cyclists`, `stance_transit`, and the `loaded_language` feature. Part A unchanged.
- v1.5 draft, revised 2026-11-22: stance (9.2) now counts a position attributed to a source, not only the sentence's own claim; attributed newsroom sentences are reported as their own text source (D-81). Earlier v1.5 stance labels were made under the old rule. Same day: added the removal rule to 9.2 (D-83). Same day: added `stance_holder` to 9.2, labeled on the measurement sample, because the attributed-sentence detector misses many reported positions (D-87). Same day: spelled out `attributed` (section 3) to include reported positions and position-stating actions (D-91).
- v1.6 (2026-11-22): §10 comparison corpora (urbanist outlets, Vancouver and Montreal, French Radio-Canada). No v1 label changed; French cues and the non-quoted comparison measure added (D-99 to D-101).

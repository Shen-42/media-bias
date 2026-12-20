# Related work: prior studies, labels, and rates

This document lists the prior studies this project builds on, the labels and rates each reported, and how each differs from this project.

Only part of it is verified. A date in the Verified column means the figures were checked against the paper. A "?" means they were not, and come from secondary descriptions. Fevyer & Aldred (2022) could not be read (the open copy returned HTTP 403). Blank cells mean unknown.

## Crash coverage: content analyses and experiments

| Study | Country | Sample | Unit | Labels used | Rates reported | Verified | Relation to this project |
|---|---|---|---|---|---|---|---|
| Ralph, Iacobucci, Thigpen & Goddard (2019), TRR 2673(2) | US | 200 local news articles (100 pedestrian, 100 cyclist), Feb–Mar 2018, hand-coded (p. 665) | Sentence (focus, agency, object-based language, sentence types); article (counterfactuals, thematic framing, crash term) | Focus, agency (voice), object-based language (driver_reference), counterfactuals (vru_conduct_detail), thematic framing, "accident" | One-third of crash sentences had no agent; in agentive sentences the VRU was the focus 74%; object-based language 81% when a driver or vehicle was mentioned; driver absent from the article 27% (p. 667). "A VRU was hit by a car" 40% of body sentences, 29% of titles (p. 667). Counterfactuals in one-third of articles; thematic elements in 16% (p. 668). "Accident" 47% of body sentences, 11% of titles (p. 669). | Yes (2026-11-20, author PDF) | Same dimensions, coded by hand on a two-month US sample. This project codes a full Toronto corpus with rules over 2023–2026 and adds the police release comparison. Agent and object-based rates are close to this project's; "accident" is far rarer here ([write-up](writeup.md)). |
| Goddard, Ralph, Thigpen & Iacobucci (2019), *TRIP* 3, 100073 | US | 999 adults recruited through Prolific, representative on age, sex and race (p. 3) | Reader response | Manipulated together, in one step: pedestrian focus, no agent, the vehicle as actor, "accident", and a dark-clothing counterfactual vs. driver focus, an agent, a person as actor, "crash", and no counterfactual; then thematic context added (Table 2, p. 3) | Share of blame, mean of 100: driver 50.2 → 65.5 → 54.9; pedestrian 43.1 → 30.0 → 28.6 (Table 4, p. 5; version 1 vs. 2 p < 0.01 for both). Support for sidewalks, a crosswalk and a lower limit 85.3% → 85.2% → 93.4% (Table 5, p. 6) | Yes (2026-12-15, publisher PDF) | Tests effects on readers with stories written for the experiment. This project does not test effects; it measures how often the tested patterns occur. |
| von Schneidemesser & Caviola (2025), *Traffic Safety Research* 9, e000106 (German replication of Goddard et al.) | Germany | 1,537 readers (experiment) | Reader response | Manipulated: status-quo vs. agent-focused wording (active verbs, "collision", person instead of vehicle); then added context and removed an exonerating cause | Pedestrian blame 48.9% → 44.4% → 33.2%; driver blame 43.5% → 48.1% → 54.8% (abstract) | Yes (2026-11-28, author manuscript) | Each step changes several features at once, so no per-feature weight can be taken from it ([scoring.md](scoring.md)). |
| Scheffels, Bond & Monteagut (2019), "Framing the bicyclist", *TRR* 2673(6), 628–637 | US (Hillsborough County, Florida) | 189 reports of 94 cyclist deaths, 2009–2018 | Article (critical discourse analysis) | Qualitative: episodic vs. thematic, focus on the cyclist | Mostly episodic (qualitative) | Reference checked in two citing papers; not read | Qualitative, one county. This project counts the same patterns with rules. |
| Fevyer & Aldred (2022), *Mobilities* | UK (London, *Evening Standard*, 2012–2019) | | | Driver reference (person vs. vehicle); exceptional ("rogue") drivers | | ? | One outlet. Source of `driver_exceptional`. This project compares several outlets. |
| te Brömmelstroet (2020), "Framing systemic traffic violence: Media coverage of Dutch traffic crashes", *Transportation Research Interdisciplinary Perspectives* 5, 100109 | Netherlands | 368 local reports | Headline, body, article | Person vs. transport mode for victim and other party; active/passive; crash noun; incident vs. pattern; focus; stated cause | "Accident" nouns (ongeluk/ongeval) in 57% of articles; 95% mention at least one driver (Table 3) | Yes (2026-11-28, repository PDF) | Includes non-fatal crashes and all vehicle types; source of the non-fatal decision. This project limits scope to crashes involving a pedestrian or cyclist. |
| Reymond & Rérat (2026), *Findings*, doi:10.32866/001c.157545 | Switzerland (French-language) | 204 articles, 2020–2024 | Sentence (179 headlines, 311 body); article | Five dimensions plus explicit vs. undetermined causality | Explicit agent in 27% of headlines and 59% of body sentences; 93% of articles episodic | Yes (2026-11-28, HTML text; tables are images) | Same five-dimension structure. Did not assess police influence; this project does. |
| Von Schneidemesser et al. (2025), *Mobilities* | Germany, Austria, Switzerland | | | Passive voice, metonymy, reflexive verbs | | ? | Reflexive verbs have no English equivalent; passive and metonymy map to `voice` and `driver_reference`. |
| Parachute (2020), Vision Zero media audit | Canada | | | Vision Zero policy coverage | | ? | Closest Canadian precedent. Covers policy coverage, not sentence-level crash framing. |

## Which deaths and crashes get covered

| Study | Country | Sample | Unit | Labels used | Rates reported | Verified | Relation to this project |
|---|---|---|---|---|---|---|---|
| Christensen, "Gatekeeping Bias in Local Media Coverage of Pedestrian and Cyclist Fatalities" (working paper; the author's CV lists a 2026 UC Berkeley Ph.D. dissertation, "The Political Consequences of Elite News Consumption and Media Gatekeeping") | | | | Victim race, mode of transport, gender, age | The abstract reports little evidence of racial disparities in coverage of pedestrian deaths, and says mode, gender and age affect the likelihood of coverage. No figure was read. | Abstract only (2026-12-20, author's website and CV); paper and dissertation not read | The same question for deaths. This project models police-recorded deaths and serious injuries in one city (`analysis/ksi_model.py`), has no victim race or gender, and adds time of day and neighbourhood income. |
| White, Stuart & Morrissey (2021), "Whose Lives Matter? Race, Space, and the Devaluation of Homicide Victims in Minority Communities", *Sociology of Race and Ethnicity* 7(3), 333–349 | US (Chicago) | 2,245 news articles about all 762 homicide victims in 2016 | Victim | Amount of coverage; recognition of "complex personhood"; victim race; neighbourhood racial composition; multilevel models | Victims killed in predominantly Black neighbourhoods got less coverage than those killed in non-Hispanic White neighbourhoods (abstract, which gives no figure) | Abstract only (2026-12-20, Crossref record); full text not read | Homicides, not crashes. It models how much coverage a victim got; this project models whether a collision got any report, with neighbourhood income in place of racial composition. |

## Police press releases

| Study | Country | Sample | Unit | Labels used | Rates reported | Verified | Relation to this project |
|---|---|---|---|---|---|---|---|
| Ralph, Goddard, Thigpen & Davis (2022), "Intervening at the blotter, not the broadcast" | US | | | | Journalists draw heavily from police releases (qualitative claim, not checked) | ? | Studies releases on their own. This project links each article to its release. |
| Laker (2024), Foundation for Integrated Transport | UK | 227 police releases | Release | "Accident" use; vehicles described as autonomous agents | 70% describe vehicles as autonomous agents; "accident" rare | ? | Releases only. Gives a reference rate for `driver_reference = vehicle` in police text. |

## Automated tools

| Study | Country | Sample | Unit | Labels used | Rates reported | Verified | Relation to this project |
|---|---|---|---|---|---|---|---|
| Zhao et al. (2025), "Bike Frames", ICWSM | US | 31,480 headlines; 1,500 annotated | Headline | Accident detection, fault, cyclist perception | | ? | Headlines only, hosted LLM, US. Not used as an evaluation set here (different unit, labels, country). Reports that outlet information improves prediction. |
| Vision Zero Reporting (Lang, 2021) | | | Article | Six problems based on Ralph et al.; letter grade | | ? | Method and code not public. This project shows per-sentence evidence, not grades. |

## Quotes, frames, and bias (supporting methods)

| Study | Country | Sample | Unit | Labels used | Rates reported | Verified | Relation to this project |
|---|---|---|---|---|---|---|---|
| Asr et al. (2021), Gender Gap Tracker, *PLoS ONE* | Canada | Seven English outlets | Quote | Quote and speaker extraction | | ? | Not reused: quote detection here uses spaCy and regular expressions ([licenses.md](licenses.md)). It counts sources by gender; this project counts them by role. |
| Rissel et al. (2010) | Australia (Sydney, Melbourne) | | Article | Cycling vs. cyclists framing | Cycling coverage more positive than negative; cyclist coverage more negative (direction only) | ? | Source of the cycling vs. cyclists split in the bike lane and transit labels. |
| Card et al. (2015), Media Frames Corpus; Boydstun et al., Policy Frames Codebook | US | | | 15 policy frames | | ? | Source of the policy frames used for bike lane and transit coverage. |
| Spinde et al. (2021), BABE | | 3,700 expert-labeled sentences | Sentence | Media bias (loaded language) | | ? | Feature only. Trained on US political news. This project rejects its outlet-based distant labels. |
| Horych et al. (2025), Anno-lexical, NAACL Findings | | 48k LLM-labeled sentences | Sentence | Lexical bias | Trained classifier beat each annotator LLM by 5–9% | ? | Uses a local model (Qwen) as one Snorkel input, not the only labeler. |

## Reporting guidelines (suggestions, not labels)

| Source | Country | Use here |
|---|---|---|
| Road Collision Reporting Guidelines (Laker & Active Travel Academy, 2021) | UK | Edge-case reference for the codebook; rewrite suggestions, labeled as suggestions |
| Ralph et al., Guide to Improving Police Press Releases About Car Crashes (Rutgers) | US | Same |

## Label mapping for bike lane and transit coverage

| Codebook label | Prior work | How it maps |
|---|---|---|
| `stance_infrastructure`, `stance_cyclists` | Rissel et al. (2010), Sydney and Melbourne newspapers | Rissel et al. coded "cycling" and "cyclists" separately and found coverage of cycling more positive than coverage of cyclists. This project keeps the same split as two sentence-level stance targets. Rates not yet verified against the paper. |
| `policy_frame` | Boydstun et al., Policy Frames Codebook; Card et al. (2015), Media Frames Corpus | Five of the 15 Boydstun frames are kept (economic, health and safety, quality of life, political, legality); the rest are `other`. The Media Frames Corpus covers US policy issues, not transport, so it is not used for training. |
| `source_role` | Asr et al. (2021), Gender Gap Tracker | The Gender Gap Tracker counts sources by gender in Canadian outlets. This project counts them by role; `agency_staff` is added for TTC, Metrolinx and City staff (D-63). |
| `loaded_language` (feature) | Spinde et al. (2021), BABE | BABE scores general loaded language in US political news. Reported as a feature only, not as stance. |
| `driver_not_agent` count (article summary, D-106; from `hitter` since D-109) | Ralph et al. (2019) agency and object-based language; von Schneidemesser et al. (2025) passive voice and metonymy; te Brömmelstroet (2020); Reymond & Rérat (2026) explicit agent | Groups the patterns that the reader experiments manipulated together (no agent, vehicle as agent, VRU as actor). None of these studies combines dimensions into a score; the count keeps each pattern visible. Closest prior rate: Reymond & Rérat find an explicit agent in 59% of Swiss body sentences; here 8% of Toronto body crash sentences show a driver doing the hitting, and 10% a driver or another person (codebook v1.10; 100% minus 92.3% and 90.4% in `score_reference.csv`). The definitions differ (theirs counts a vehicle as an agent), so the rates are not directly comparable. |

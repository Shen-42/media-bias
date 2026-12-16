# Toronto Crash Coverage Framing

[![CI](https://github.com/Shen-42/media-bias/actions/workflows/ci.yml/badge.svg)](https://github.com/Shen-42/media-bias/actions/workflows/ci.yml)
[![Summary site](https://img.shields.io/badge/site-shen--42.github.io%2Fmedia--bias-2ea44f)](https://shen-42.github.io/media-bias/)

**When Toronto news reports a crash, who gets named as the one who acted?** This project labels every crash sentence in Toronto local news for grammatical voice, how the driver is referred to, and whether "accident" is used. Each label comes with the rule that produced it. It measures framing and does not start from a conclusion about any outlet.

**[Read the summary](https://shen-42.github.io/media-bias/)**, or the full results in [`docs/writeup.md`](docs/writeup.md).

> The test labels behind every accuracy figure came from an LLM annotator (a Claude Code subagent given only the codebook and the raw sentences), not a human. Accuracy here means agreement with an LLM reading of the codebook. The pipeline itself calls no LLM APIs.

## Why this exists

The project started with the debate over Toronto's bike lanes. In October 2024, Premier Doug Ford's Ontario government announced a plan to remove the bike lanes on Bloor Street, Yonge Street and University Avenue. Bill 212 made it law on November 25, 2024. Cycle Toronto challenged it in court. The Ontario Superior Court found the removal unconstitutional in July 2025, and the Court of Appeal reversed that ruling in August 2026. The province began removing the lanes in September 2026. Safety was a central argument in that debate, and much of what readers learn about road safety comes from crash reports. This project measures how those reports are worded. It does not take a side on the policy. Bike lane and transit coverage itself is measured separately, with stance and policy frames, in the [write-up's addendum](docs/writeup.md#addendum-bike-lane-and-transit-coverage-v15).

Studies in the US, UK and elsewhere found that crash reports often hide the driver: "a cyclist was hit by a car" rather than "a driver hit a cyclist" ([Ralph et al. 2019](https://doi.org/10.1177/0361198119825637)). This project checks how often Toronto outlets do this, and how much of that wording comes from Toronto Police news releases rather than the newsroom.

In 1,684 newsroom crash sentences from CityNews, CTV and Global (2023–2026):

- 52% are passives with an agent ("a pedestrian was struck by a vehicle").
- When a driver or vehicle appears in the impact clause, it is the vehicle 83% of the time.
- "Accident" appears in 0.7% of crash sentences. Ralph et al. found it in 47%.
- Sentences that restate a police release use the active voice about three times as often as newsroom sentences (30% vs 11%).

## What you can do

- **Label an article you are reading.** The Chrome extension counts how many of an article's crash sentences show a driver doing the hitting, and marks the words behind each count. It runs in your browser and sends no page text anywhere ([`PRIVACY.md`](PRIVACY.md)).
- **Read the evidence.** Every label shows the rule and the words that produced it. There is no article score or grade ([why](docs/scoring.md)).
- **Compare sources.** Rates are split into newsroom, police-matched and quoted text, with 95% confidence intervals.
- **Rerun it.** The whole pipeline runs locally on an 8 GB laptop.

To install the extension, get it from the [Chrome Web Store](https://chromewebstore.google.com/detail/crash-framing-labels/hcgjpegpfefnjjjeoipkmjomfcfholnj). To run a build yourself, download the zip from the [latest release](https://github.com/Shen-42/media-bias/releases/latest), unzip it, and use **Load unpacked** on `chrome://extensions` (Developer mode on).

## How it works

Articles come from outlet sitemaps, and police releases come from the Wayback Machine. spaCy dependency rules label each crash sentence. Two fuzzier labels (conduct details, thematic framing) come from a SetFit model trained on Snorkel labels from lexicons, zero-shot NLI and a local Qwen model. No hand-labeled training data is used. Each sentence is marked as quoted, police-matched or newsroom text, and rates are reported for each.

Labels are defined in [`codebook.md`](codebook.md). The method is in [`docs/method.md`](docs/method.md).

## Run it locally

You need Python 3.11 and [Ollama](https://ollama.com/download).

```bash
python3.11 -m venv .venv && . .venv/bin/activate
pip install -e ".[dev]"
python -m spacy download en_core_web_trf
python -m spacy download en_core_web_sm
ollama pull qwen3:4b
pytest
```

For collecting articles, running the pipeline and building the extension, see [Development](docs/development.md).

## Links

| | | 
| --- | --- |
| Summary site | https://shen-42.github.io/media-bias/ |
| Results and limitations | [docs/writeup.md](docs/writeup.md) |
| Codebook (label definitions) | [codebook.md](codebook.md) |
| Method | [docs/method.md](docs/method.md) |
| Development (setup, pipeline, tests, extension) | [docs/development.md](docs/development.md) |
| Why counts, not a score | [docs/scoring.md](docs/scoring.md) |
| Prior studies compared | [docs/related-work.md](docs/related-work.md) |
| Outlets and collection | [docs/sources.md](docs/sources.md) |
| Judgment calls | [DECISIONS.md](DECISIONS.md) |
| Open items | [PROGRESS.md](PROGRESS.md) |
| Extension privacy | [PRIVACY.md](PRIVACY.md) |
| Issues | [GitHub issues](https://github.com/Shen-42/media-bias/issues) |

## Built with

Python, spaCy, fastcoref, Hugging Face transformers, SetFit, Snorkel, trafilatura, SQLite and Streamlit for the pipeline; Qwen3 4B through Ollama as one labeling function; React, Vite and Pyodide for the extension.

## Data and credits

- Article text stays in `data/` and is never committed. The repo publishes code, labels keyed by sentence ID, aggregate tables and short excerpts.
- Coding schemes follow Ralph, Iacobucci, Thigpen & Goddard (2019), Fevyer & Aldred (2022) and Reymond & Rérat; see [`docs/related-work.md`](docs/related-work.md).
- Suggested rewrites follow the [Road Collision Reporting Guidelines](https://www.rc-rg.com/) (Laker & Active Travel Academy, 2021).
- Model licenses are listed in [`docs/licenses.md`](docs/licenses.md).

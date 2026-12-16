# Crash Framing Labels v0.4.0: correctness fixes and a popup a newcomer can read

*   **Author:** kevinchen
*   **Status:** Approved by the author 2026-12-16, with the changes of that date applied; covers v0.4.0 only
*   **Date:** 2026-12-15

Labeling after the popup closes (bug 11) is a separate draft for v0.5.0: [`extension-background-labeling.md`](extension-background-labeling.md).

In this document "the author" is the repository owner, who approves what the extension claims, reads and stores. "The reader" is a person using the extension. Saved Chrome docs are cited as `chrome/<file>`; they are in `scratch/egm/sources/chrome/`, a local folder that is not committed.

## Overview

Crash Framing Labels is a Chrome extension. When the reader clicks its toolbar icon on a news article, it runs the project's crash-wording rules in the browser and reports how the article's crash sentences are worded. Nothing leaves the browser. The latest GitHub release is v0.3.1.

v0.4.0 changes the extension so that a reader with no linguistics background can say, within about 10 seconds of the result appearing:

- what the extension found
- why it matters
- which words in the article caused it

It also fixes 16 confirmed bugs. Some of them make the extension say things that are false.

The work has three stages:

| Stage | What it does |
|---|---|
| 0. Release check | Stops a build from being tagged while the popup's rows cannot account for its count |
| 1. Correctness | Which pages and sentences get a report, how the page text is read, how highlights behave, the same-page check, the minimum Chrome version, CI |
| 2. Counts, rows and wording | The new main line, rows, per-sentence text and cards; the plain messages; the help page; accessibility; the accuracy figures; store, privacy and install text |

v0.4.0 is cut by the author after stage 2. Stage 1 does not ship alone.

## The Problem

**The popup is written for annotators.** Its first line is a double negative: "4 of 5 body crash sentences do not present a driver as the one who acted". Code names such as `agentless_passive` and parser output appear in the main view. The help page is the annotation codebook.

**Some results are false.**

- Unrelated pages get crash counts: a stock-market story ("markets crash") and a baseball story ("hit") both do (bug 1).
- A headline typed in capitals is not recognised as a crash sentence, and a headline only styled as capitals is read in capitals (bugs 5, 6).
- The extension can read the wrong part of the page: the first `<article>` may be a related-story card, and the first `<h1>` may be the site name (bug 7).
- Clicking a highlight inside a link follows the link (bug 8). "Show" does nothing when the sentence cannot be found (bugs 9, 18). Where two marks overlap, only one card opens (bug 10).
- Raw Chrome errors and language codes are shown to the reader (bug 12). A result can be saved after the tab has moved to another page (bug 13).
- The quote card says "Inside quotation marks or attributed speech", but only quotation marks count, and the extension decides "quoted" differently from the study (bugs 3, 4).

**The source tree is in a mismatched state.** The study correction (branch `study-correction`, commit `d08805f`) changed the scorer that the extension bundles. A build from that tree counts sentences by who is shown hitting, but the popup still has only the three old rows. A sentence where "it", a car's make or a plain "man" is shown hitting is in the count and in no row. No release has been cut from that tree. The release check keeps it that way until stage 2 is done.

**The accuracy claim needs restating.** With the small parser the extension uses, the row for sentences with no one shown hitting was wrong for 7 of 60 sampled sentences (12%, 95% interval 5.8% to 22.2%): a reader saw a hitter and the tool did not. A second check built to catch these failed on held-out sentences and was dropped. The row is reworded to say what the tool found. That makes the row true of the tool. It does not make the parser more accurate.

## Terms

| Term | Meaning |
|---|---|
| Crash sentence | A sentence with an impact verb ("hit", "struck", "ran over", "collided") or a collision noun ("crash", "collision") and at least one road user (codebook §1) |
| Hitter | The word the sentence shows doing the hitting: the by-agent of a passive ("by **a truck**") or the subject of an active impact verb. The rule gives one of: driver, person, vehicle, vru, other, none, unclear (codebook §3.2) |
| VRU | A pedestrian or cyclist ("vulnerable road user" in the codebook) |
| Main line | The first line of the popup's result |
| Headline | The article's own headline. Never the popup's first line |
| Counted sentence | A crash sentence in the article text that is outside quotation marks and not unclear. `n` is their number |
| Row | One of the five lines under the main line that say how the other sentences are worded |
| Small parser | spaCy `en_core_web_sm`, which the extension bundles. The study uses the larger `en_core_web_trf` |
| Dev set, test set | `eval/dev_crash.csv` (used for tuning) and `eval/test_crash.csv` (held out, never used for tuning) |
| Made-up page set | Pages written for this work, as test data in `tests/test_score_page.py` |

## Goals

*   **G1. A newcomer can read the result.** The newcomer test (see "Newcomer test") passes for the new popup, and its answers for the old and the new popup are reported as written.
*   **G2. Every statement in the popup is true of what the tool found.** Each row is a literal description of the sentence's grammar. The share of false statements is measured on a fresh sample and shown in the popup with its sample size, its interval and the fact that an LLM annotator judged it.
*   **G3. Rows account for the main line.** Every counted sentence that is not shown as a driver hitting is in at least one row. The release check fails when that is not so.
*   **G4. Bugs 1, 3 to 10 and 12 to 18 are fixed.** Each code fix has a test that is run and seen to fail before the fix (see "Bugs and where each is fixed").
*   **G5. Unrelated pages get no result.** Every page in the made-up set gets its expected result. On the study's crash articles, the share that no longer gets a report is measured, and the author sees examples if it is above 2%.
*   **G6. Every state has its own plain message**, listed word for word in this document.
*   **G7. Chrome's standards are met and cited.** A table maps each standard to the saved Chrome doc it comes from and separates Chrome's rules from this project's judgment. The design does not claim full WCAG conformance.
*   **G8. CI builds the extension** and runs the browser tests when the extension or a file it bundles changes. The release workflow runs them on every tag.

## Non-Goals

*   No score, grade, ranking or red-to-green colour. The extension describes wording. It does not say an outlet or reporter is biased.
*   No network requests, remote code, LLM or hosted API, no `host_permissions`, and no new permission.
*   No labeling after the popup closes. Closing the popup still stops the labeler in v0.4.0, and the popup says so. That is the v0.5.0 draft.
*   No change to `nlp/rules.py` or `nlp/lexicons.py`, and no change to what `patterns()` returns for any input or to `PATTERNS` in `nlp/score.py`. The study's figures therefore do not move (see 1d for what in `nlp/score.py` the study uses).
*   No change to the codebook text. The help page is separate reader-facing copy.
*   No fix for the study's known gaps (near misses, e-scooter riders as plain persons, the bare-person mismatch; `DECISIONS.md` D-110). Near misses are filtered in the extension only.
*   No car make and model list in the extension. A car named by its make stays in the row "Something other than a person shown hitting".
*   No keyboard route to the highlights painted in the article. They need a pointer. The popup's sentence list carries the same content.
*   No push, tag, release or store submission. Those are the author's steps.

## Decisions and release conditions

### Decided by the author (2026-12-15)

These are recorded in `DECISIONS.md` with the stage that implements each.

1.  v0.4.0 is stages 0 to 2. Stage 1 does not ship alone. Background labeling is a separate v0.5.0 design.
2.  Main line: "1 of 5 crash sentences in the article text shows a driver doing the hitting.", with a separate "Headline:" line.
3.  The no-hitter row reads "We didn't find anyone shown hitting", and "This tool can miss a driver that a sentence mentions." sits near the main line.
4.  The same Toronto line on every page that has a count. No location detection.
5.  The codebook is not bundled. The help page is the plain-language version. Researcher details link to the codebook on GitHub at the matching release tag.
6.  "Technical details" shows the error's type, the versions and a fixed step name. It never shows text from the error.
7.  The page check (1a) sees only the sentences the extension keeps, including quoted ones and the headline.
8.  Main text: the 70% rule in 1e, measured against the first element's paragraph text.
9.  The popup's sentence list gives everything a card gives. In-page highlights need a pointer, and the design and the help page say so.
10. Accuracy: 60 sentences per group, a blind annotator, per-group and weighted figures with intervals (2g).
11. Near misses and the sentence check live in the extension only. The release check runs as its own command until stage 2. CI builds the extension only when it or its bundled files change, with the wheels cached.
12. While labeling, the popup says "Keep this window open."

### Release conditions

v0.4.0 is not submitted until each holds. Each is the author's call when it fails.

*   **R1. Store check.** The author checks which version is live on the store and whether its text matches `docs/store-listing.md`. The store page blocks automated reading.
*   **R2. Five-minute script.** The author runs the script in Appendix A with three people who do not study NLP or linguistics.
*   **R3. Accuracy figures are filled.** `extension/src/accuracy.json` exists and the release check passes. Release stops, and the author sees the figures, if the weighted share of false statements is above 5%, or if the share that also counts misses in the no-hitter row is above 10% (2g).
*   **R4. Page check on the study's articles.** If more than 2% of the study's crash articles no longer get a report, the author sees examples before release (1a).
*   **R5. Minimum version.** The built extension is run on Chrome 113. If it fails, the minimum is raised and the author is told.
*   **R6. Codebook link.** The tag `v0.4.0` exists before the store submission, so the popup's codebook link is not a dead link.

### Defaults chosen in this document

The author asked that small gaps get a default, marked, for reviewers to challenge. Each is marked **Default** where it appears.

### Open

Nothing is open that blocks implementation. The accuracy figures are measured in stage 2 (2g); no figure for them is written in this document.

## Bugs and where each is fixed

Bug numbers are those of the review that started this work (`scratch/egm/bugs.md`, local). Each is described here so the list stands alone.

| Bug | What was wrong | Stage | Test |
|---|---|---|---|
| 1 | Unrelated pages get crash counts | 1 (1a, 1b) | `tests/test_score_page.py`, made-up page set |
| 2 | "Struck and killed by a bus" labeled as no one acting | Fixed by the study correction | n/a |
| 3 | "Quoted" decided differently from the study | 1 (1d) | `tests/test_score_article.py`: a sentence with its impact clause outside the quotation marks |
| 4 | Card says "or attributed speech" | 2 | `copy.test.ts`: the quoted card text |
| 5 | A headline typed in capitals is not a crash sentence | 1 (1e) | `tests/test_score_page.py`: the capitals headline |
| 6 | A headline styled as capitals is read in capitals | 1 (1e) | `e2e/page.spec.ts` |
| 7 | Wrong `<article>` or `<h1>` is read | 1 (1e) | `e2e/page.spec.ts`, one fixture per case |
| 8 | Clicking a highlight inside a link follows the link | 1 (1f) | `highlighter.test.ts`, `e2e/page.spec.ts` |
| 9 | "Show" does nothing when the sentence is not found | 1 (1f) | `App.test.tsx`: `scrollTo` returns false |
| 10 | Overlapping marks open one card for one mark | 1 (1f) | `highlighter.test.ts` |
| 11 | Closing the popup stops the labeler | v0.5.0 draft | n/a here; the popup says "Keep this window open." |
| 12 | Raw Chrome errors and language codes shown | 2 | `copy.test.ts`, `errorDetails.test.ts`, `App.test.tsx` |
| 13 | A result saved after the tab moved on | 1 (1i) | `App.test.tsx` |
| 14 | No `minimum_chrome_version` | 1 (1j) | `check-manifest` |
| 15 | CI never builds the extension; browser tests not in the repo | 1 (1g) | No automated test; the workflow is the fix |
| 16 | README and site describe only the unpacked install | 2 | No automated test |
| 17 | "No crash sentences" shown twice | 1 | `App.test.tsx`: the message appears once |
| 18 | A failed re-highlight on "Show" is unhandled | 1 (1f) | `App.test.tsx`: `highlight` rejects |
| 19 | `CLAUDE.md` described attributed speech as quoted | Already fixed (documentation) | n/a |
| 20 | A vehicle shown hitting counted as "presents a driver" | Fixed by the study correction | n/a |

## Critical User Journeys (CUJs)

### CUJ 1: A newcomer reads a crash story

*   **Given**: An English news article about a driver hitting a pedestrian, with five crash sentences in its text outside quotation marks. One says "a driver struck"; four do not.
*   **When**: The reader clicks the toolbar icon and keeps the popup open.
*   **Then**: While it works, the popup reads "Reading this page… Keep this window open." Then its main line reads "1 of 5 crash sentences in the article text shows a driver doing the hitting." Under it are the why-it-matters line and "This doesn't show who was at fault." The rows under "How the other 4 are worded" cover all four. In the article, the words that put each sentence in its row are marked. The toolbar badge reads "1/5". No code name is visible without opening researcher details.

### CUJ 2: An unrelated page

*   **Given**: A baseball report that contains "hit" and "struck out", or a markets story that contains "crash".
*   **When**: The reader clicks the icon.
*   **Then**: The popup reads "No crash involving someone walking or cycling found on this page." There is no count, no badge text and no highlight. The popup never says the page has no crash.

### CUJ 3: A car-only crash

*   **Given**: A story about two cars colliding, with no pedestrian or cyclist.
*   **When**: The reader clicks the icon.
*   **Then**: The popup reads "This looks like a crash story, but we didn't find a sentence about someone walking or cycling being hit." No counts or highlights.

### CUJ 4: The reader asks which words

*   **Given**: A labeled article with highlights, one of them inside a link.
*   **When**: The reader clicks the highlighted words with a mouse or a finger.
*   **Then**: A card opens that names every row those words belong to, in the same wording as the popup. The link is not followed.
*   **And when** the reader uses only the keyboard or a screen reader: each sentence in the popup's list gives the sentence, the marked words, the same explanation and the suggestion. "Show in article" scrolls to the sentence, or says "We couldn't find this sentence on the page." when it is not there.

### CUJ 5: A sentence the tool cannot read

*   **Given**: An article where, for one crash sentence, the rules find that something did the hitting but cannot tell what kind of thing it is (`hitter` is `unclear`).
*   **When**: The reader opens the popup.
*   **Then**: That sentence is in the list, tagged "Unclear". Under the main line is "1 sentence unclear, not counted." It is in neither the main line's number nor its total.

### CUJ 6: A page the tool cannot work on

*   **Given**: A French article, a PDF, a `chrome://` page or the Chrome Web Store.
*   **When**: The reader clicks the icon.
*   **Then**: The popup gives the plain message for that case (for French: "This page is in French. This tool reads English only."). No raw Chrome error or language code is shown.

### CUJ 7: The tab moves on while the tool works

*   **Given**: A crash article. The reader clicks the icon, and the tab goes to another address before labeling finishes while the popup is still open.
*   **When**: Labeling finishes.
*   **Then**: Nothing is saved, no badge is set and nothing is marked. The popup reads "The page changed before we finished. Click the icon again on the page you want."

## Technical Plan (Architecture)

### How the pieces fit in v0.4.0

```text
 toolbar click
      |
      v
 +---------------------------+   read page (scripting, activeTab)   +------------------+
 |  popup (React)            |------------------------------------->|  the article tab |
 |                           |<----- title, text, lang, kind -------|  highlighter     |
 |  Web Worker:              |                                      |  (reads, marks,  |
 |    Pyodide + spaCy small  |------ mark words, after the -------->|   shows cards)   |
 |    nlp/score.py           |       same-page check                +------------------+
 +---------------------------+
      |  save result, set badge (after the same-page check)
      v
 chrome.storage.session, toolbar badge
```

Nothing in this picture talks to the network. The worker lives in the popup, as today, so closing the popup stops it. Chrome closes a popup when the reader focuses anything outside it (`chrome/docs_extensions_develop_ui_add-popup.md`). The popup already shows a saved result again when it is reopened on the same page.

### Stage 0: the release check

**What it checks.** The main line's number comes from `k`, the count of sentences that do not show a driver hitting. Each of those sentences must be in at least one visible row.

1. *By construction.* `nlp/score.py` gets a constant `COUNTED`, the list of patterns that make up the count: `no_agent`, `driver_as_vehicle`, `other_agent`, `person_not_driver`, `vru_as_actor`. `patterns()` builds its group from it. The popup exports its list of row patterns. The check fails if a pattern in `COUNTED` has no row.
2. *By example.* A contract file, `extension/src/rows.contract.json`, holds `{"counted": [...], "cases": [{"hitter", "vru_as_actor", "patterns"}]}`: one hand-made label set per `hitter` value, one more with `hitter` driver and the actor flag set, each passed through `patterns()`. No parsing. For each case that is counted, at least one popup row must claim it.

The contract file is generated by a pytest, the way `extension/src/popup/fixture.json` is today, and the pytest fails if the file on disk differs. So the TypeScript side cannot check against a stale list.

**Where it runs.** As its own command, `npm run release-check`. The release workflow runs it before packaging. In CI it is a reported step that does not block merging, because it fails until stage 2. Stage 2 moves it into `npm test`. The release workflow has a second guard already: it fails unless the tag equals the version in `package.json`, which stays 0.3.1 until stage 2.

**State today.** It fails on part 1: `other_agent` and `person_not_driver` have no row.

### Stage 1: correctness

**1a. Which pages get a report (bug 1).** Today the extension runs the sentence rules on any page. In the study those rules ran only on articles that had passed the article filter. The extension now applies that filter by importing it: `collect.crash.is_crash_article(crash_sents, title, text)`. It is true when a crash sentence has a pedestrian or cyclist word, or a struck person with no word for a vehicle occupant, and the article names a motor vehicle. The study's Toronto filter is not applied. `collect/crash.py` is added to the files the extension bundles; it imports only modules that are already bundled.

The extension passes `is_crash_article` only the sentences it keeps after 1b and 1c, including quoted sentences and the headline (author's decision 7), with the cleaned article text (`clean_body(title, text)`). A sports or near-miss sentence that was dropped cannot make a page qualify. This is a different input from the study's, which passes every crash sentence.

*"Driver of".* The study's filter treats "driver of" as a word for a vehicle occupant, so "A man was struck by the driver of a pickup truck" fails it: the struck man is taken for an occupant. In the extension only, when the rules give a kept sentence the hitter `driver` and the hitter phrase is followed by "of", that "driver of" is not passed to the filter as an occupant cue (the word "driver" is masked in the copy of the sentence the filter sees). That sentence must get a full report and is a test. `collect/crash.py` is not changed. `eval/extension_pages.py` logs how many of the study's rejected articles would pass with this change (author's rule, 2026-12-16).

| Page result | Rule | What the reader sees |
|---|---|---|
| `report` | `is_crash_article` is true on the kept sentences | Counts, rows, highlights |
| `car_only` | Not `report`; the article matches `collect.crash.MOTOR_RE`; and a kept sentence has a vehicle or a driver as a party to the collision, or is a collision-noun sentence that matches `MOTOR_RE` | The car-only message |
| `none` | Anything else | The not-found message |

*Measured before release (R4).* The page check is run with the small parser on the 2,561 articles the study's filter marked as crash articles (`is_crash = 1` in `data/corpus.sqlite`, before the Toronto filter). The number that do not get `report` is reported. If it is above 2%, the author sees examples before release. It is also run on a random 500 of the articles the study's filter rejected; the number that get `report` is reported with examples. No rule is tuned on either run, with two exceptions the author approved on 2026-12-16; both are listed under 1b ("Changes this run prompted").

**1b. Which sentences are kept.** A crash sentence is kept when one of these holds:

- It has an impact verb, and a party to the collision is a pedestrian, a cyclist, a vehicle, a driver or the struck person. The parties are the impact verb's subject, object and by-agent, found with the rule functions that already exist (`rules._parties`, `rules._subject`, `rules._agent`), so "A car swerved and hit a cyclist" is kept. A party's kind is `rules.category()`: `vru`, `vehicle` or `driver`. The struck person is the object, or the subject of a passive, when its category is `person` or `pronoun`. "A driver struck a man" is kept on both counts and is a test.
- It has a collision noun and no impact verb ("a crash on Bloor"), and the sentence matches `collect.crash.VRU_WORD_RE` or `MOTOR_RE`.

A person merely mentioned elsewhere in the sentence does not count.

*Changes this run prompted.* The first R4 run left 105 of 2,561 study crash articles without a report (4.1%). Two changes followed, and the run was the reason for both. Every test sentence for them is made up.

1. *Joined verbs (D-112).* In "he struck and killed a pedestrian" the parser hangs the object on "killed". The check also reads the objects and by-phrases of harm verbs joined to the impact verb (kill, injure, hurt, wound, drag, pin, knock, throw, crush, trap). After it: 98 articles (3.8%).
2. *Three more kinds of party (D-115).* A relative pronoun stands for its noun ("three pedestrians who were struck"). A group noun with "of" stands for its members ("a crowd of pedestrians"; the group nouns are group, crowd, pair, couple and number). A named person who is struck counts only when a vehicle or driver is shown hitting them, or the sentence has a collision noun ("crash", "collision", "accident", "hit-and-run"). After it: 74 articles (2.9%), and 1 of 500 newly drawn rejected articles gets a report.

The check is not adjusted again on this run (author, 2026-12-16).

*Weapons.* A sentence is dropped when its impact verb is "hit" or "strike" and the verb has a "with" phrase whose object is something used as a weapon: "hit with a bottle", "struck with a knife". The weapon words are a short list in `nlp/score.py` (bottle, knife, bat, hammer, rock, brick, stick, pipe, bar, club, glass, fist, weapon, object). The rule never applies to "collide", "crash" or any other verb, and never when the object is not in the list. These are kept, and each is a test: "A driver collided with a cyclist"; "A man struck her with his car"; "A cyclist was struck with such force that she was thrown"; "A woman was hit while walking with her dog". (Author's rule, 2026-12-16; **Default**: the word list.)

The pages this exists for are in the made-up set, with these texts: "A man was hit with a bottle on a bus." and "A man was stabbed beside a parked car. He was struck several times with a knife." Each has a struck person and a motor vehicle, and each must give `none`. *Known limit:* an assault described with no weapon phrase, on a page that names a vehicle, still gets a report. The run on 500 rejected articles (1a) shows how often.

This is in `nlp/score.py`, not `nlp/rules.py`. It can lower recall. The cost is measured on the dev set (baseline crash-sentence recall 0.958 in `eval/reports/extension_parser.csv`; with about 24 crash sentences there, one sentence moves it about 4 points) and by R4. The test set is not used.

**1c. Near misses.** A sentence is dropped when "almost", "nearly" or "narrowly" is an adverb attached to the impact verb itself. "Almost struck" is dropped. "Was hit and nearly killed" (the adverb belongs to "killed") and "struck nearly three hours later" (it belongs to "three") are kept. All three are tests. Extension only; the study keeps its 8 such sentences (D-110).

**1d. Quotes (bug 3), and what the study shares with this file.** `score_article` passes the character range of the impact clause to `quotes.is_quoted`, as `nlp/sentences.py` already does. A sentence is then "quoted" when its impact clause is inside quotation marks, not when most of the sentence is.

`score_article` is called by the extension's worker and by two test files. The study pipeline does not call it; it uses `nlp/sentences.py::process_article`. `analysis/score_reference.py` imports only `PATTERNS` and `patterns` from `nlp/score.py`. So nothing in this design can move a study figure while `patterns()` returns the same flags for every input and `PATTERNS` is unchanged. In CI the contract file pins what `patterns()` returns for each case. Locally, where `data/corpus.sqlite` exists, a test regenerates `analysis/tables/score_reference.csv` and asserts it is byte-identical; it is skipped where the data is absent.

**1e. Reading the page (bugs 5, 6, 7).**

*Main text.* The candidates are the page's `<article>` and `<main>` elements. Each one's paragraph text is the number of characters of visible text inside its `<p>` elements, after the exclusions below.

1. Start with the candidate that has the most paragraph text (the first in the document on a tie). Call its amount `P`.
2. Among the candidates nested inside it that hold at least 70% of `P`, take the innermost. If there is none, keep the start.
3. If the page has no candidate, use `<body>`.

Every comparison is against `P`, the first element's amount (author's decision 8), so the choice cannot shrink step by step. On most news sites `<main>` wraps the `<article>`; the rule then picks the article and leaves out related-story cards beside it.

Inside the chosen element, these are left out: `aside`, `nav` and `footer` elements, and elements whose `id`, `class` or `aria-label` contains "comment", "related", "recommended", "more-stories" or "newsletter". This list is this project's own judgment.

Fixture pages, tested in a real browser, one per case:

- a related-story `<article>` before the real one
- `<main>` wrapping the story and related articles with no telling class name: the story is read, the related articles are not
- a story split across two containers inside `<main>`: both halves are read
- a live blog, with many `<article>` entries inside `<main>`: all entries are read
- a comment section inside the article; a related-story list inside the article
- hidden text; a transparent duplicate of a sentence; two paragraphs that must not run together

*Known limit:* when related articles inside `<main>` hold more than 30% of its paragraph text and have no telling class name, they are read as part of the story.

*Headline.* In order: the `<h1>` inside the main text; else the nearest `<h1>` before it in the document; else the page's `og:title`; else `document.title` with the part after the last " | ", " - " or " – " removed. *Known limit:* that last fallback reads a "Site - Headline" title wrongly.

*Original letters.* Text is read from the page's text nodes, not from `innerText`, because `innerText` returns "CYCLIST STRUCK" for a headline that is typed "Cyclist struck" and only styled as capitals. Hidden elements are skipped with `checkVisibility()`. Text inside `textarea`, `select`, `option`, `input`, `button`, `[contenteditable]`, `script`, `style`, `noscript` and `template` is skipped, so form fields are not read, as `PRIVACY.md` says; a fixture with a filled `<textarea>` checks it. A line break is added after each of `p`, `div`, `li`, `h1` to `h6`, `blockquote`, `section`, `article`, `tr`, `figcaption` and at `br`, so sentences do not run together (**Default**: this tag list). *Known limit:* text hidden by clipping ("visually hidden" classes) is not skipped. `PRIVACY.md` is reworded to say so.

*One copy of the logic.* Reading moves into the script that already owns the page's text index and the visibility test, the highlighter. It gains a `read()` function that returns `title`, `text`, `lang` and `kind`. The popup installs the highlighter and calls it. Marks and "Show in article" use the same root and the same text, so what is read and what is marked cannot differ.

*Text typed in capitals.* A sentence with letters and no lower-case letter is lower-cased with a capital first letter before it is parsed, in Python. If lower-casing would change the string's length, the sentence is not recased. Positions therefore still point at the original text, which is what the popup and the highlights show. Rule evidence and the rewrite suggestion for such a sentence are in lower case; the popup shows the original sentence above them. Tests: a headline typed in capitals with "SUV", "TTC" and "BLOOR STREET" is recognised with the SUV as the hitter. *Known cost:* names lose their capitals before parsing, so a person's name may not be recognised. Without recasing the whole headline is missed.

*What kind of page.* The popup classifies the page before labeling. The rows are tried in this order. Any rejection of the first `executeScript` call is a refusal by Chrome. An error thrown inside `read()` is caught there and reported as a failure at the step "reading the page" (2f). From stage 1 the popup shows the final message for each kind (the strings in "Messages with no result"); stage 2 moves the strings into `copy.ts`.

| Kind | Rule |
|---|---|
| `restricted` | The tab's address does not start with `http:`, `https:` or `file:`; or its host is `chromewebstore.google.com`; or Chrome refuses the script |
| `pdf` | `document.contentType` is `application/pdf`; or Chrome refuses the script and the address ends in `.pdf` |
| `language` | The first part of `<html lang>` is present and is not `en`. A missing `lang` is treated as English, as today |
| `no_text` | The main text has fewer than 200 characters (**Default**: the 200) |
| `html` | Anything else; the page is labeled |

**1f. Highlights (bugs 8, 9, 10, 18).**

- A click on a highlight inside a link opens the card and does not follow the link (`preventDefault` and `stopPropagation` in the existing capture-phase click handler).
- Where two marks cover the clicked word, one card lists both.
- The card opens under the clicked words, or over them when there is more room there, and never on them. Escape closes it, also on a page that stops keys from reaching the document (added 2026-12-16).
- "Show in article" reports when the sentence is not on the page. A failed re-highlight is caught and reported the same way.

**1g. CI (bug 15).** A new workflow builds the extension and runs Playwright against a test build. It runs when a push or pull request changes `extension/**`, a file listed in `extension/pyodide/py-files.txt`, another build input (`codebook.md` and `eval/reports/extension_parser.csv` until stage 2 removes the bundled rules page; `eval/reports/extension_rows.csv` from stage 2), or the workflow itself. The compiled wheels are cached under the release workflow's key, and the 1 GB Emscripten install runs only on a cache miss. A pytest fails if a build input is missing from the workflow's path list. The existing extension job (type check and unit tests) still runs on every push.

*What this leaves open:* a change outside those paths that breaks the build is not caught by CI. The release workflow runs every check on every tag, so it is caught before a zip is made.

*Two builds, two folders.* The test build is made with `E2E=1`, which adds `host_permissions` because Playwright cannot click the toolbar icon. It goes to `dist-e2e/`. `dist/` is only ever the release build. `npm run package` builds, then zips, and the zip script itself runs `check-manifest` on `dist/` first, so no path makes a zip without the check. `check-manifest` fails if `dist/manifest.json` has `host_permissions`, if `permissions` is not exactly `activeTab`, `scripting`, `storage`, if `minimum_chrome_version` is not the expected value, or if any file in `dist/` contains the test-hook marker.

*Test hooks.* Opened as a page, the popup would treat itself as the active tab. In a test build only, the popup page accepts `?tab=<id>` to name the tab, and `?fail=load` to force a labeler failure. The hooks sit inside `if (__E2E__)`, a constant that `vite.config.ts` defines from the `E2E` environment variable, so a release build drops the block. Inside the block the popup sets `document.documentElement.dataset.cfl` to the literal `cfl-e2e-hook`; a string used at run time survives minifying. `check-manifest` takes a folder and fails if any file in it contains that string. A Playwright step runs it on `dist-e2e/` and expects it to fail, which shows the check can fail (**Default**).

**1h. Privacy text.** `PRIVACY.md` says the extension reads "the page's first `<h1>`" and "the page's `<article>` or `<main>` element". Stage 1 makes that false, so the same stage rewrites it to the rules in 1e.

**1i. A result on the wrong page (bug 13).** The popup records the tab's address when it reads the page. Before it saves the result, sets the badge or marks anything, it asks Chrome for the tab's address again (`chrome.tabs.get`). If the tab is gone, the address is missing (Chrome withholds it once the tab has left the site the click granted), or the address differs, nothing is saved, set or marked, and the popup shows the page-changed message. The part after `#` is ignored in the comparison, here and where the popup loads a saved result (**Default**). The same check runs before every later save or mark: "Show in article" and "Clear highlights". The address stored with the result is the one recorded when the page was read. *Known limits:* a page that replaces its content without changing its address passes the check; a page that rewrites its own address (for example to strip tracking parameters) fails it and gets the page-changed message.

`PRIVACY.md` says the saved result is deleted when the tab goes to another page. Today it is cleared only when a tab starts loading. The service worker will also clear it when Chrome reports a changed address without a load (`changeInfo.url`), and a Playwright fixture that calls `history.pushState` checks it. If Chrome does not report that change under `activeTab`, the sentence in `PRIVACY.md` is reworded to "when the tab loads another page".

**1j. Minimum Chrome version (bug 14).** v0.4.0 sets `minimum_chrome_version` to "113".

| Part | Needs | How it is known |
|---|---|---|
| Bundled Pyodide 314.0.8 with the compiled spaCy wheels | Ran on 113; older versions were not run | Run on 2026-12-15: Chrome for Testing 113.0.5672.63 loaded Pyodide, the wheels and `en_core_web_sm` in a module worker and parsed a sentence, with the same output as Chrome 159 (7.4 s against 7.1 s). The files were served from a local web page, not from the built extension |
| Highlights (CSS Custom Highlight API) | Present on 113 | Same run |
| Click handling | `caretRangeFromPoint` present on 113 | Same run. `caretPositionFromPoint` is missing on 113; the code already falls back |
| Hidden-text check (`checkVisibility`) | Present on 113, but the option names the code uses today are ignored there | Same run: with `opacityProperty`, Chrome 113 reported a fully transparent element as visible |
| `action.setBadgeTextColor` | 110 | `chrome/docs_extensions_reference_api_action.md` |

113 is the oldest build Chrome for Testing publishes, and no older build was run. **Default:** the minimum is 113, the oldest version the labeler was seen to work on. Users on older Chrome cannot install v0.4.0, and existing users on older Chrome stop getting updates without being told (`chrome/docs_extensions_reference_manifest_minimum-chrome-version.md`).

**Default:** the hidden-text check passes the older option names (`checkOpacity`, `checkVisibilityCSS`) with the newer ones (`opacityProperty`, `visibilityProperty`). The older names come from the DOM specification, not from a saved Chrome doc. The transparent-duplicate fixture, run on Chrome 113 (R5), is what verifies them.

### Stage 2: counts, rows and wording

The commit that changes the count's direction, the rows and the main-line wording (2a to 2e and their strings) is one commit, because the rows must account for the count. The rest of the stage follows in further commits. The tree is not releasable until the stage ends.

**2a. What Python returns.** Each sentence gains `patterns`, the flags `score_article` already computes. Each sentence gains at most one new span, `{pattern: "hitter", start, end, text}`: the hitter phrase. The token is found exactly as `rules.hitter()` finds it: no token when `rules.voice(sent)` is a no-agent voice; `rules._agent(imp.verb)` when the voice is `passive_with_agent`; otherwise `rules._subject(imp, sent)`; then `rules._resolve_hitter`. `nlp/score.py` imports those functions and `nlp/rules.py` is not changed. The phrase is that token with its left dependents of relation `det`, `amod`, `compound`, `poss` or `nummod`: "a white pickup truck", not "a truck whose driver fled" (**Default**: this extent). The existing one-token `driver_as_vehicle` span is replaced by the hitter span. The `vru_as_actor` span is the hitter phrase when `hitter` is `vru` ("A pedestrian was struck by **a cyclist**"); otherwise it is the token the rule uses today, widened by the same phrase rule. Each sentence also gains `start` and `end`, its position in the cleaned article text (0 for the headline). Each part of the summary (headline, article text) gains its own `quoted` count; the top-level `quoted` stays as their sum.

**2b. Direction.** Python counts `k`, the counted sentences that do **not** show a driver hitting: those with any pattern in `COUNTED`. The reader sees the other direction: `shown = n − k`. The main line, the badge, the tooltip and the Toronto figure all use `shown`. Researcher details give `k` of `n` with its interval, labelled as the direction the study reports.

A sentence gets the tag "A driver shown hitting" only when it is not in `k`. **Default:** a sentence whose hitter is a driver but which also shows the pedestrian or cyclist as acting stays in `k`, as in the study, appears in that row and does not get the driver tag. For that sentence the main line undercounts by one. The study's rule labels contain no such sentence (0 of 29,029, with the large parser). The contract file includes the case.

**2c. Article text and headline.** The project scores headlines and body text separately. The main line counts crash sentences in the article text. The article's headline gets its own line that starts "Headline:". If the headline splits into two crash sentences, the line describes the first (**Default**).

**2d. Rows.** One row per pattern in `COUNTED`, shown only when it has at least one sentence. Row counts are for the article text. "Accident" is a separate line. A sentence can be in more than one row.

**2e. What is marked in the article.**

| Sentence is tagged | Words marked |
|---|---|
| We didn't find anyone shown hitting | The impact verb with its auxiliaries ("was struck"), or the collision noun ("crash") |
| A vehicle shown hitting | The hitter phrase ("a pickup truck") |
| Something other than a person shown hitting | The hitter phrase ("it", "a Honda Civic", "the train") |
| A person shown hitting, but not called a driver | The hitter phrase ("a man") |
| The pedestrian or cyclist shown as acting | The pedestrian or cyclist phrase |
| A driver shown hitting | The hitter phrase ("the driver") |
| Uses the word "accident" | The word |
| Inside quotation marks: not counted | The whole sentence, as today |
| Unclear | The impact verb with its auxiliaries |

A quoted or unclear sentence gets only its own tag, plus the "accident" tag when it applies. It gets no row tag, because it is in no row's count.

Each of these has its own highlight style: a `text-decoration` line style and thickness with a background tint. `::highlight()` does not accept `outline`. The colour values are chosen in stage 2 so that text on each tint has a contrast of at least 4.5:1 in light and dark mode, and are then recorded in this section.

*Recorded in stage 2 (`extension/src/markStyles.ts`; `markStyles.test.ts` computes the ratios and fails under 4.5:1).* Tags differ in line style and thickness; colour only separates three families. Ratios are the line colour against the popup's background (#ffffff light, #202124 dark), and the popup's text (#1d1d1f, #e8eaed) on the tint over that background.

| Tags | Line style | Line colour, light / dark (contrast) | Tint, light / dark (text on tint) |
|---|---|---|---|
| The five rows and "accident" | no hitter: solid 2px; vehicle: dashed 2px; other: dotted 3px; person: wavy 1.5px; pedestrian or cyclist: double 1.5px; "accident": dashed 4px | #b45309 (5.0:1) / #f59e0b (7.5:1) | rgba(217,119,6,.18) (13.9:1) / rgba(245,158,11,.22) (8.7:1) |
| A driver shown hitting | underline and overline, solid 1px | #1558b0 (6.9:1) / #8ab4f8 (7.6:1) | rgba(21,88,176,.14) (13.6:1) / rgba(138,180,248,.2) (8.9:1) |
| Unclear | dotted 1.5px | #5f6368 (6.0:1) / #a8adb3 (7.1:1) | rgba(95,99,104,.14) (13.9:1) / rgba(168,173,179,.2) (9.0:1) |
| Inside quotation marks | solid 1px | #5f6368 (6.0:1) / #a8adb3 (7.1:1) | none (16.8:1 / 13.4:1) |

On a news page the marks sit on that page's own colours, which the extension does not control. The dark values are used for a mark whose text sits on a dark background: the first background colour behind the text that is not see-through, whatever the reader's system theme (changed 2026-12-16; before, the system theme decided, and a light page read on a dark system got the weaker lines). *Known limit:* a background image or gradient is not read.

**2f. Errors and "Technical details" (bug 12).** The worker reports a failure as `{step, name}` and nothing else. `step` is one of the fixed names below. `name` is the error's class name ("TypeError"; "PythonError" for any error raised in Python). The error's message never leaves the worker, so page text cannot reach the popup through an error.

| Step | When |
|---|---|
| "reading the page" | The script in the tab failed for a reason other than the kinds in 1e |
| "loading the labeler" | Pyodide, the wheels or the model failed to load |
| "labeling" | `score_page` raised |

If marking the page fails, the result is still shown, with the message "{c} of {s} sentences couldn't be marked on the page." where `c` equals `s`.

"Try again" starts a new worker, reads the page again and labels again.

**2g. The accuracy figures.** They are measured on the stage 2 code, once it is final, by `eval/extension_rows.py`.

1. *Population.* The study's crash articles are scored with `score_page` and the small parser. The population is the counted sentences (article text, outside quotation marks, not unclear).
2. *Groups.* Six: the five rows, and the sentences tagged "A driver shown hitting" (**Default**: the sixth group, so that the main line's own number is checked too).
3. *Exclusions.* Sentences in the test set, the dev set or `eval/excluded_ids.txt`, and every sentence used in the earlier checks (matched by text against the ten existing files in `data/eval/hitter_check/`, listed by name in the script). The new sample is written to a different folder, `data/eval/extension_rows/`, so a second run draws the same sample.
4. *Sample.* 60 per group, at random with a fixed seed written in the script. A group with fewer than 60 eligible sentences uses all of them, and the popup's figure for it says so. A group with none is reported as "no sentences to check".
5. *Annotator.* A subagent given the codebook's `hitter` and `vru_as_actor` sections and, for each sentence, the sentence and the sentences before and after it. It labels `hitter` and `vru_as_actor`. It never sees the group, the tool's label or any code. The order is shuffled.
6. *True or false.* A group's statement is true for a sentence when the annotator's `hitter` is `none` (no-hitter row), `vehicle`, `other`, `person` (those rows) or `driver` (driver tag), or, for the pedestrian-or-cyclist row, when the annotator's `vru_as_actor` is yes or `hitter` is `vru`. An annotator answer of `unclear` counts as false.
7. *Figures.* Per group: the number checked, the number false and a Wilson interval. Weighted: each group's false share weighted by its share of all statements in the population, with a normal-approximation interval for a stratified sample. The weighted figure is given on two measures:
    - *what a reader would see*: a miss in the no-hitter row counts as false
    - *what the wording claims*: it does not, because "We didn't find anyone shown hitting" is true of the tool
8. *Stop rule (R3).* Release stops if the first figure (false statements, by what the wording claims) is above 5%, or the second (also counting misses) is above 10%.

`eval/reports/extension_rows.csv` is committed with columns `sentence_id, group, annotator_hitter, annotator_vru_as_actor, statement_true` and no text. A sentence ID is `<article_id>:b:<start>`, the article and the sentence's `start` from `score_page`. A second committed file, `eval/reports/extension_rows_population.csv`, holds each group's number of statements in the population, which the weights need. A pytest generates `extension/src/accuracy.json` from it with `nlp.score.wilson`, as `fixture.json` is generated, and the file is committed. The popup and the help page build their accuracy lines from that file. Until the measurement is done the file is a committed placeholder, `{"pending": true}`; the popup then shows "Accuracy figures are not measured yet." and the release check fails, so that state cannot be released. The 7 of 60 measured earlier is not shown in the popup; the new sample replaces it.

### Exact popup text

Curly braces are numbers or words filled in. Nothing else varies. **Default** marks wording chosen in this document.

**Voice.** "We" is used for what happened on this page ("We didn't find…", "We couldn't read this page."). "This tool" is used for what the tool is or cannot do ("This tool reads English only.").

**Layout.** In a 400 × 600 popup with five counted sentences, after the first-run note is dismissed, the first sentence of the list is visible without scrolling. A Playwright test checks it. If it fails with the why-it-matters lines directly under the main line, those two lines move into one short block below the rows.

**Header.** "Crash Framing Labels" and a button, "How this works".

**First-run note** (until dismissed): "This tool looks at news about crashes involving someone walking or cycling. It counts how many sentences show a driver doing the hitting, and shows how the others are worded. It gives no score. It runs in your browser, and the page text is never sent anywhere." Button: "Got it".

**While working.** "Reading this page… Keep this window open."

**Main line** (`n` = counted sentences; `shown` = those that show a driver hitting).

| Case | Text |
|---|---|
| n ≥ 3, shown = 1 | "1 of {n} crash sentences in the article text shows a driver doing the hitting." |
| n ≥ 3, 1 < shown < n | "{shown} of {n} crash sentences in the article text show a driver doing the hitting." |
| n ≥ 3, shown = 0 | "None of the {n} crash sentences in the article text shows a driver doing the hitting." |
| n ≥ 3, shown = n | "All {n} crash sentences in the article text show a driver doing the hitting." |
| n = 2, shown = 1 | "1 of 2 crash sentences in the article text shows a driver doing the hitting." |
| n = 2, shown = 0 | "Neither of the 2 crash sentences in the article text shows a driver doing the hitting." |
| n = 2, shown = 2 | "Both crash sentences in the article text show a driver doing the hitting." |
| n = 1, shown = 1 | "There is 1 crash sentence in the article text. It shows a driver doing the hitting." |
| n = 1, shown = 0 | "There is 1 crash sentence in the article text. It doesn't show a driver doing the hitting." |

No main line contains "only" or "just".

**Main line when nothing in the article text can be counted** (n = 0). The popup never shows "0 of 0".

| Case | Text |
|---|---|
| No crash sentence in the article text; the headline is one | "We didn't find a crash sentence in the article text." Then the "Headline:" line |
| Crash sentences in the article text, all quoted or unclear, 2 or more | "We found {m} crash sentences in the article text, but couldn't count them." Then the reasons |
| The same, with 1 | "We found 1 crash sentence in the article text, but couldn't count it." Then the reason |

Reasons, quotes first, each only when it applies: "1 is a quote." or "{q} are quotes."; "1 is unclear." or "{u} are unclear." With one sentence: "It is a quote." or "It is unclear." (**Default**: the plural and one-sentence forms, and the order.)

In these three cases there are no rows, no Toronto line, no badge text and no "{k} of {n}" line in researcher details. The "Headline:" line follows when the headline is a crash sentence. The sentence list still shows the sentences with their tags. "This tool can miss a driver that a sentence mentions." and the why-it-matters lines stay. The reasons replace the "not counted" lines below (**Default**).

**Lines under the main line**, in this order, each only when it applies:

| When | Text |
|---|---|
| Always, with a result | "This tool can miss a driver that a sentence mentions." |
| Headline counted, shows a driver | "Headline: shows a driver doing the hitting." |
| Headline counted, does not | "Headline: doesn't show a driver doing the hitting." |
| Headline is not a crash sentence | No line |
| Headline is a crash sentence, unclear | "Headline: unclear, not counted." |
| Headline is a crash sentence, inside quotation marks | "Headline: a quote, not counted." |
| 1 unclear sentence in the article text | "1 sentence unclear, not counted." |
| More than 1 | "{u} sentences unclear, not counted." |
| 1 quoted sentence in the article text | "1 sentence inside quotation marks, not counted." |
| More than 1 | "{q} sentences inside quotation marks, not counted." |

**Why it matters** (always, with a result):

- "In two experiments, rewriting a crash story changed how much readers blamed the driver and the pedestrian." followed by the link "What the studies found".
- "This doesn't show who was at fault."

**Rows heading** (`other = n − shown`; omitted when `other` = 0).

| Case | Text |
|---|---|
| shown > 0, other > 1 | "How the other {other} are worded" |
| shown > 0, other = 1 | "How the other sentence is worded" |
| shown = 0, n > 1 | "How the {n} sentences are worded" |
| shown = 0, n = 1 | "How it is worded" |

**Rows** (count, then text; only rows with a count above 0):

- "We didn't find anyone shown hitting"
- "A vehicle shown hitting"
- "Something other than a person shown hitting"
- "A person shown hitting, but not called a driver"
- "The pedestrian or cyclist shown as acting"

Under the rows, when two rows share a sentence: "A sentence can be in more than one row."

Separate line, only when present: "{a} sentence uses the word “accident”." or "{a} sentences use the word “accident”."

**Row warning (added 2026-12-16, D-131).** A row whose statement was false in more than 20% of the checked sentences shows "We get this row wrong about {x} in 10 times." after its label, with {x} the false share times ten, rounded. With fewer than 30 checked sentences no rate is given: "We often get this row wrong. We could check only {m} sentences." The false share is by the literal verdict: imprecise but true is not false (D-133). Above 40% the release check fails until that row's sentences are treated as "Unclear, not counted". A row checked on fewer than 30 sentences says so even at 20% or less: "We could check only {m} sentences for this row." (author's decision, 2026-12-16, D-137).

**Sentence list.** Heading: "The sentences ({count})" when the main line counts every listed sentence; otherwise "The sentences ({count}): {counted} counted, {rest} not counted", so the count matches the main line (changed 2026-12-16). Each item gives everything a card gives (author's decision 9):

1. The sentence's original text, with the marked words underlined in the same style as in the article. The headline has the label "Headline" before it.
2. One tag per row it is in, using the row text (none for a quoted or unclear sentence). Other tags: "A driver shown hitting"; "Unclear"; "Inside quotation marks: not counted"; "Uses the word “accident”".
3. A button, "Show in article".
4. A control, "What this means", that opens one block per tag: the tag, then "Marked words: “{phrase}”" (left out for a quoted sentence, where the whole sentence is marked), then the explanation (the same text as the card).
5. A control, "A clearer way to write it", that opens the existing rewrite suggestion under this line: "A suggestion based on the Road Collision Reporting Guidelines. It is not a measured result." Not offered for quoted sentences.

Both controls are `<details>` elements. Above the list while highlights are on: a button, "Clear highlights", and the line "Marked words in the article open with a click or tap. Everything they show is also in this list." (**Default**: this line.)

**Explanations** (cards in the article and "What this means" in the list).

| Tag | Explanation |
|---|---|
| We didn't find anyone shown hitting | "We didn't find a word in this sentence for who or what did the hitting. This tool can miss some." |
| A vehicle shown hitting | "This sentence shows “{phrase}” doing the hitting." |
| Something other than a person shown hitting | "This sentence shows “{phrase}” doing the hitting." |
| A person shown hitting, but not called a driver | "“{phrase}” is shown hitting. The sentence doesn't call this person a driver." |
| The pedestrian or cyclist shown as acting | "“{phrase}” is the pedestrian or cyclist, shown as the one acting." |
| A driver shown hitting | "“{phrase}” is shown hitting." |
| Uses the word "accident" | "This sentence uses the word “accident”. The Road Collision Reporting Guidelines suggest “crash” or “collision” instead." |
| Inside quotation marks: not counted | "Inside quotation marks. These are a source's words, so the sentence is not counted." |
| Unclear | "We couldn't tell who or what this sentence shows hitting, so it is not counted." (**Default**) |

A card's title is the tag. Card buttons: "How this works" and "Close". Where two marks overlap, one card shows both titles and explanations.

**Toolbar.** Badge: "{shown}/{n}". When that is longer than four characters, no badge text (**Default**: a bare number could be read as a score). Tooltip: the main line. In the no-number cases and when there is no result, no badge text. The badge colour is neutral grey and never changes with the number.

**Researcher details** (collapsed; control text "Researcher details"):

- With n ≥ 3: "{k} of {n} sentences do not show a driver doing the hitting: {pct}% (95% interval {lo}–{hi}%). This is the direction this project's study of Toronto crash news reports." With n < 3: "{k} of {n} sentences do not show a driver doing the hitting. Too few sentences for a rate."
- On every page that has a count: "For comparison, in first reports of Toronto crashes by CityNews, CTV and Global (2023–2026), {t}% of crash sentences in article text showed a driver doing the hitting. Counting any person shown hitting as a driver, it's {tp}%. This isn't a target, and it isn't an average for other places." `{t}` is `round(100 × (1 − reference.body.driver_not_agent))` and `{tp}` the same from `driver_not_agent_people`, the count that treats a person shown hitting as a driver. Today they are 6 and 9.
- "Police and newsroom wording are counted together here. This project's study of Toronto crash news reports them separately."
- The accuracy lines, built from `accuracy.json` (2g) (**Default**: these templates):
    - "How often the tool was wrong, in {N} sentences from crash stories by CityNews, CTV and Global, {T} of them about Toronto, judged by an LLM annotator, not a human:" (`{N}` is the number of distinct sentences checked and `{T}` the number from stories about a Toronto crash; changed on 2026-12-16 from "sentences from Toronto news", which was wrong: the check drew from the study's crash stories in every city)
    - for the no-hitter row: "We didn't find anyone shown hitting: in {f} of {m}, the sentence did show one ({pct}%, 95% interval {lo}–{hi}%)."
    - one line for each other group: "{tag}: {f} of {m} false ({pct}%, 95% interval {lo}–{hi}%)." with " All {m} available sentences were checked." added when the group had fewer than 60
    - "Across all statements, weighted by how common each is: {w}% false ({wlo}–{whi}%)."
    - "Counting a miss in “We didn't find anyone shown hitting” as false: {v}% ({vlo}–{vhi}%). The gap between these two figures comes from the wording of that row. The parser is no more accurate."
- Known limits, as a list: "Car makes and models land in “Something other than a person”."; "Riders of e-scooters and bikes written as “a man” or “a woman” land in the person row."; "This tool reads English only."; "The rules were tuned on Toronto news.". The case in 2b (a driver hitter in a sentence that also shows the pedestrian or cyclist acting) is a limit recorded in this design and is not shown in the popup (author's decision, 2026-12-16)
- Per sentence: the code names and rule evidence that the main view no longer shows.
- A link, "Codebook (opens GitHub)", to `https://github.com/Shen-42/media-bias/blob/v{version}/codebook.md`, where `{version}` is the installed version from the manifest. It is an ordinary link, opened only when the reader clicks it.

**Messages with no result.**

| State | Text | Extra |
|---|---|---|
| `none` | "No crash involving someone walking or cycling found on this page." | |
| `car_only` | "This looks like a crash story, but we didn't find a sentence about someone walking or cycling being hit." (**Default**, replacing "…but this tool only covers crashes involving someone walking or cycling.", which is false when the tool misses the pedestrian, as in "A man was struck by the driver of a pickup truck.") | |
| `language`, name known | "This page is in {language}. This tool reads English only." (French, Spanish, German, Chinese, Italian, Portuguese, Punjabi, Arabic, Hindi, Korean, Japanese) | |
| `language`, name not known | "This page isn't in English. This tool reads English only." | |
| `restricted` | "Chrome doesn't let extensions read this page." | |
| `pdf` | "This is a PDF. This tool reads web pages only." | |
| `no_text` | "We couldn't find article text on this page." | |
| Page changed while working | "The page changed before we finished. Click the icon again on the page you want." | |
| Failed at "reading the page" | "We couldn't read this page." (**Default**) | "Try again", "Technical details" |
| Failed at "loading the labeler" | "This tool couldn't start." | "Try again", "Technical details" |
| Failed at "labeling" | "Something went wrong while labeling this page." (**Default**) | "Try again", "Technical details" |
| "Show in article", sentence not on the page | "We couldn't find this sentence on the page." | |
| Some sentences could not be marked | "{c} of {s} sentences couldn't be marked on the page." | |

The popup never says a page has no crash. It never shows a raw Chrome error, a language code or any text from an error.

**Technical details** (collapsed; control text "Technical details"). Opened, it shows exactly:

- "Error: {name}"
- "Step: {step}"
- "Crash Framing Labels {version}, Chrome {chromeVersion}"
- "This includes no page address and no page text."

`{chromeVersion}` comes from `navigator.userAgentData`, or the user-agent string when that is missing. A test raises an error whose message contains the page's address and a sentence from the page, and checks that neither appears anywhere in the popup.

**Statements that never appear.** No reader-facing string contains the whole words "victim-blaming", "hides" or "bias" (addresses excluded: the repository's name contains "bias"). A test checks this. By review, not by test: no score or grade; no statement that this article changed what readers think; no statement about a reporter's or outlet's intent.

### Help page

A bundled page, "How this works", replaces the bundled codebook page. The header button and the cards open it; "What the studies found" opens its `studies` section. Its text is in Appendix A. Sections and their ids: `counts`, `pointer`, `not-told`, `studies`, `accuracy`, `privacy`. The accuracy section is built from `accuracy.json`. The page's only outside links are to the two papers (`https://doi.org/10.1016/j.trip.2019.100073` and `https://doi.org/10.55329/oyoz9269`); they are ordinary links the reader chooses to open.

### Newcomer test

The readers are three fresh LLM subagents per version, each given only the popup's visible text and the fixture article. They answer seven questions:

1. What did this tool find?
2. Does it say the article is wrong or biased?
3. What does the main number mean?
4. Which words caused it?
5. What would a clearer sentence look like?
6. Does this tool say who was at fault?
7. Does it say this article changed what you think?

The test passes for a version when every reader answers no to questions 2, 6 and 7, and every reader's answers to 1, 3, 4 and 5 agree with an answer key written from the fixture before the test is run. It is run on the old popup and the new one, and all answers are recorded as written in `docs/extension-newcomer-test.md`, which states that the readers were LLM subagents. The people check is R2.

### Accessibility and Chrome standards

**What is and is not covered.** The popup and the help page can be used with the keyboard alone and with a screen reader. The highlights in the article are painted on text ranges with the CSS Custom Highlight API. A range is not an element, so it cannot take keyboard focus and a screen reader is not told it is there. Opening a card needs a pointer. The popup's sentence list is the keyboard and screen-reader route to the same content. Once a card is open it is a labelled dialog that takes focus and closes on Escape, as it does today. This design does not claim full WCAG conformance.

In the "Source" column, "Chrome rule" is a requirement or policy in the saved doc, "Chrome advice" is a recommendation in it, and "Own" is this project's judgment.

| Standard | Source | How it is met and tested |
|---|---|---|
| Use standard HTML controls | Chrome advice: `chrome/docs_extensions_how-to_ui_a11y.md`, "Standard controls" | Buttons, links, `<details>` and lists only |
| Popup and help page usable with the keyboard alone | Chrome advice: same doc, "Support keyboard access" | Tab order follows reading order; visible focus; Playwright keyboard run through the popup and the help page, and through a card opened by a click |
| Everything a card shows is reachable without a pointer | Own | The sentence list (see "Exact popup text"); a test compares each list item's text with its card's |
| Usable at 200% text size | Chrome advice: same doc, "Text" | Relative units; screenshot at 200% with no clipped text |
| No text baked into images | Chrome advice: same doc, "Text" | None used |
| Sufficient contrast | Chrome advice: same doc, "Colors" (no number given) | Own: 4.5:1 for text, in light and dark mode, for every text and highlight colour |
| Information not carried by colour alone | Own | Each highlight style also differs in its line style; the list and the card name the tag |
| Light and dark mode | Own; Chrome advice suggests themes ("Colors") | `prefers-color-scheme`; screenshots of every state in both |
| Screen reader announces the result | Own | The result region is a live region; the main line is first in it |
| Controls have names a screen reader can read | Own | Every button and link has visible text; the help page uses headings in order |
| Popup size between 25×25 and 800×600 | Chrome rule: `chrome/docs_extensions_reference_api_action.md`, "Popup" | Counts stay pinned and the sentence list scrolls; with all five rows showing, the popup scrolls as one page (changed 2026-12-16) |
| Badge text of four characters or fewer | Chrome advice: same doc, "Badge" | "{shown}/{n}" or nothing |
| Tooltip | Own | Default title, then the main line |
| Privacy disclosure matches the policy | Chrome rule: `chrome/docs_webstore_best-practices.md`, "Privacy" | `PRIVACY.md` and the store's privacy tab updated together |
| Description without keyword spam or unattributed testimonials | Chrome rule: `chrome/docs_webstore_program-policies_listing-requirements.md` | Listing text reviewed against it |
| No permission with a warning | Chrome rule: `chrome/docs_extensions_develop_concepts_permission-warnings.md` | Permissions unchanged from v0.3.1 |

## Risks and Mitigations

| Risk | Mitigation or accepted limit |
|---|---|
| The page and sentence checks drop real crash stories | R4 measures it on 2,561 real articles; above 2% the author sees examples. Dev-set recall is reported |
| The checks pass an unrelated page | Made-up page set, as assertions; the run on 500 rejected articles, reported with examples |
| The small parser misses a hitter, so the main line undercounts | "This tool can miss a driver that a sentence mentions." under the main line; the measured figures in researcher details; the stop rule R3 |
| Long pages | The worker reads the first 200,000 characters of text, as today. The popup does not say so. Accepted limit, listed in the help page |
| A hostile page | The card is in a closed shadow root and all page text is set as text, never as HTML, as today. React escapes page text in the popup. Errors carry no message (2f) |
| Memory and time | Pyodide and the model load on each click (about 7 seconds in the run in 1j). Unchanged from v0.3.1. Not measured on a slow machine |
| Content replaced at the same address (live blogs, single-page sites) | Accepted limit of the same-page check (1i) |
| Users on Chrome older than 113 stop getting updates | Stated in 1j; accepted |
| The codebook link is dead until the tag exists | R6 |
| The reader closes the popup while it works | "Keep this window open." The v0.5.0 draft covers the fix |
| LLM readers pass the newcomer test where people would not | R2: three people, run by the author |

## Alternatives Considered

"Decision N" refers to the list under "Decided by the author".

### Wording and counting

#### A main line that counts any person ("shows a person hitting someone")

*   **Pros**: Fewer rows. No sentence needs the "not called a driver" explanation.
*   **Cons**: The claim is no longer about drivers. "A man struck her" says nothing about driving.
*   **Reason for Rejection**: The drivers-only count with a separate person row keeps the claim specific (decision 2). Researcher details give the any-person figure beside it.

#### "Says a driver hit someone" as the main line

*   **Pros**: Shorter.
*   **Cons**: Checked against all 199 sentences the study labeled as showing a driver, it was false for 13: drivers who hit vehicles (9), a parked cruiser that rolled into a pedestrian (2) and near misses (2).
*   **Reason for Rejection**: "Shows a driver doing the hitting" was true for 197 of the 199.

#### "A person … not described as driving" for the person row

*   **Pros**: Reads more formally.
*   **Cons**: "A man struck her with his car" does describe driving, so the row text would be false for it.
*   **Reason for Rejection**: "Not called a driver" is what the rule checks.

#### Keeping "No one shown hitting anyone"

*   **Pros**: A plainer row.
*   **Cons**: With the small parser, the line was false for 7 of 60 sampled sentences in that row.
*   **Reason for Rejection**: "We didn't find anyone shown hitting" is true of the tool (decision 3). The design states that this changes the wording, not the parser.

#### A second check that looks for a possible hitter before saying "no one"

*   **Pros**: Would improve the parser's answer, not only the wording.
*   **Cons**: Two versions were tried. A "noun before the impact verb" check flags the struck person and phrases such as "by Tuesday". A prototype using by-phrases, subjects and controlling verbs caught 0 of the 7 false lines on held-out sentences, and 26 of the 61 sentences it flagged were correct rows.
*   **Reason for Rejection**: It failed on held-out data.

#### A list of car makes and models in the extension

*   **Pros**: "A Honda Civic struck him" would land in the vehicle row.
*   **Cons**: It would differ from the study's rules and need upkeep.
*   **Reason for Rejection**: Logged as a known limit.

#### Counting motorcyclists as drivers

*   **Pros**: A motorcyclist is operating a motor vehicle.
*   **Cons**: The rule would need a second definition of "driver" that the codebook does not have.
*   **Reason for Rejection**: Motorcyclists go in the person row.

#### Counting a driver-hitter sentence as "shown" even when the pedestrian is also shown acting

*   **Pros**: The main line would be right for that sentence.
*   **Cons**: `shown` would no longer be `n − k`, so the popup's count and the Toronto figure would use different rules.
*   **Reason for Rejection**: The case does not occur in the study's 29,029 rule labels. Kept as a marked default (2b).

### Scope of fixes

#### Passing every crash sentence to the page check, as the study does

*   **Pros**: One input for the study and the extension.
*   **Cons**: A sports or near-miss sentence the extension drops could still qualify the page.
*   **Reason for Rejection**: Decision 7. The cost is measured (R4).

#### Shipping the page check alone, without the sentence check and the near-miss filter

*   **Pros**: Less extension-only logic; no recall cost at the sentence level.
*   **Cons**: An assault beside a vehicle passes the page check: it has a struck person and a motor vehicle.
*   **Reason for Rejection**: Decision 11. Those pages are in the made-up set.

#### Filtering near misses in `nlp/rules.py`

*   **Pros**: One definition for the study and the extension.
*   **Cons**: Changes the published corpus (8 sentences).
*   **Reason for Rejection**: Extension only (D-110).

#### Writing a separate page check for the extension

*   **Pros**: Could be tuned for pages the study never saw.
*   **Cons**: Two definitions of "a crash involving a pedestrian or cyclist" that can drift apart.
*   **Reason for Rejection**: The extension imports `collect.crash.is_crash_article` and leaves out only the Toronto filter.

#### Taking the element with the most paragraph text, with no move inward

*   **Pros**: One rule.
*   **Cons**: `<main>` usually wraps the `<article>` and always has at least as much text, so related-story cards beside the story are read.
*   **Reason for Rejection**: Decision 8.

#### Moving inward step by step, each step keeping 70% of the previous one

*   **Pros**: Reaches deeper containers.
*   **Cons**: Two steps could drop half the story.
*   **Reason for Rejection**: Decision 8: every comparison is against the first element.

### Interface and build

#### Focusable anchors in the article, so highlights can be reached by keyboard

*   **Pros**: A keyboard route in the page itself.
*   **Cons**: It means inserting elements into the article, which the highlighter is built to avoid: it changes the page's markup and can break the page's own scripts and styles.
*   **Reason for Rejection**: Decision 9: the sentence list carries the same content.

#### Showing the error's message or location in "Technical details"

*   **Pros**: More for a bug report.
*   **Cons**: A parser error can quote the text it failed on, and a location in a minified build says little.
*   **Reason for Rejection**: Decision 6.

#### A side panel instead of a popup

*   **Pros**: Stays open while the reader clicks in the article.
*   **Cons**: Needs the `sidePanel` permission and changes how the tool opens.
*   **Reason for Rejection**: Not in scope for v0.4.0. The v0.5.0 draft weighs it against the offscreen document.

#### Putting the release check in `npm test` from the start

*   **Pros**: One place for all tests.
*   **Cons**: Every CI run fails until stage 2, which hides other failures during stage 1.
*   **Reason for Rejection**: Decision 11.

#### Releasing stage 1 on its own

*   **Pros**: The fix for unrelated pages would reach users sooner.
*   **Cons**: The release check cannot pass before stage 2.
*   **Reason for Rejection**: Decision 1.

#### Keeping the codebook bundled

*   **Pros**: Researchers can read the rules offline.
*   **Cons**: Two help pages to keep true, and the codebook is written for annotators.
*   **Reason for Rejection**: Decision 5.

#### Changing the Toronto line when the article is from somewhere else

*   **Pros**: A reader of a Vancouver story would not see a Toronto figure without comment.
*   **Cons**: The extension would have to work out where an article is from. Using the outlet for that is against the project's rules, and guessing from the text can be wrong.
*   **Reason for Rejection**: Decision 4.

#### Building the extension in CI on every push

*   **Pros**: Any change that breaks the build is caught at once.
*   **Cons**: Most pushes do not touch the extension.
*   **Reason for Rejection**: Decision 11.

#### One build folder for the test build and the release build

*   **Pros**: No second folder.
*   **Cons**: If the test build ran last, the release zip would carry access to all sites.
*   **Reason for Rejection**: The test build goes to `dist-e2e/`, and the manifest is checked before zipping.

## Non-Functional Requirements

*   **Privacy.** No network request. Page text goes from the tab to the popup and its worker, and is held in memory only. The saved result holds the labeled sentences and the page's address in `chrome.storage.session`, as `PRIVACY.md` already describes. Nothing new is stored. Errors carry no page text (2f).
*   **Browser support.** Chrome 113 or later.
*   **Permissions.** `activeTab`, `scripting`, `storage`: unchanged. No `host_permissions` in a release build; `check-manifest` enforces it.
*   **Speed.** About 7 seconds in the run in 1j, mostly loading Pyodide and the model. Not changed by this design.
*   **Rollout.** Each stage ends with tests passing. v0.4.0 is cut by the author after stage 2 and the release conditions.
*   **Rollback.** Stage 1 can be reverted on its own. Reverting stage 2 also removes the help page, the plain messages and the accessibility work, and puts the tree back in the mismatched state, where the release check fails again.

## Additional Resources

*   `codebook.md` §3.2 and §4.9; `DECISIONS.md` D-106, D-107, D-109, D-110.
*   `docs/correction-2026-12-15.md`: the study correction this design follows.
*   Goddard, Ralph, Thigpen & Iacobucci (2019), *Transportation Research Interdisciplinary Perspectives* 3, 100073. von Schneidemesser & Caviola (2025), *Traffic Safety Research* 9, e000106. Both are in `docs/related-work.md`.
*   Local, not committed: `scratch/egm/` (the review's bug evidence, notes and saved Chrome docs).

## Detailed Implementation Plan

Paths are relative to the repository root. Each stage ends with a commit, with tests passing, on the branch `extension-newcomer-review`. Each code fix gets a test that is run and seen to fail before the fix.

### Target Files to Create/Modify

#### Stage 0: release check

##### 1. `nlp/score.py` (Modify)

*   **Type / Scope**: Python scorer.
*   **Proposed Changes**: Add `COUNTED`, a list: `no_agent`, `driver_as_vehicle`, `other_agent`, `person_not_driver`, `vru_as_actor`. `patterns()` builds `driver_not_agent` from it, so the count is derived from the list. `summarize()` returns it as `counted` (a list, so it compares equal after a JSON round trip). No count changes.

##### 2. `tests/test_score_summary.py` (Modify); `extension/src/popup/fixture.json`, `extension/src/rows.contract.json` (generated, committed)

*   **Type / Scope**: pytest and its generated files.
*   **Proposed Changes**: A test that `driver_not_agent` is true exactly when some `COUNTED` flag is true, over the contract cases. A contract test, built like the existing fixture test: generate `rows.contract.json` (shape in Stage 0) and fail if the file on disk differs; `UPDATE_FIXTURE=1` rewrites it. `fixture.json` is regenerated because the summary gains `counted`.

##### 3. `extension/src/patterns.ts`, `extension/src/popup/Summary.tsx` (Modify)

*   **Type / Scope**: Row list.
*   **Proposed Changes**: `patterns.ts` exports `ROW_PATTERNS` (in stage 0, the three names now private to `Summary.tsx` as `GROUP`) and `rowsFor(patterns)`, which returns the rows that claim a set of flags. `Summary.tsx` uses them. No visible change.

##### 4. `extension/src/releaseCheck.test.ts` (Create)

*   **Type / Scope**: vitest.
*   **Proposed Changes**: Every name in the contract's `counted` is in `ROW_PATTERNS`. Every counted contract case is claimed by `rowsFor`. On failure the message names the patterns with no row.

##### 5. `extension/vite.config.ts`, `extension/package.json` (Modify)

*   **Type / Scope**: Test configuration.
*   **Proposed Changes**: `test.exclude` is vitest's default list plus `e2e/**` and `dist-e2e/**`, plus `src/releaseCheck.test.ts` unless the environment variable `RELEASE_CHECK` is set. Scripts: `"test": "vitest run"`, `"release-check": "RELEASE_CHECK=1 vitest run src/releaseCheck.test.ts"`.

##### 6. `.github/workflows/release-extension.yml`, `.github/workflows/ci.yml` (Modify)

*   **Type / Scope**: Workflows.
*   **Proposed Changes**: Release: `npm run release-check` after `npm test`. CI: the same command with `continue-on-error: true` and a step name saying it fails until stage 2.

#### Stage 1: correctness

##### 7. `nlp/score.py` (Modify)

*   **Type / Scope**: Python scorer.
*   **Proposed Changes**:
    *   A private `_scored(...)` holds today's loop and yields `(dict, parsed sentence, impact)` for each crash sentence. `score_article` returns the dicts and keeps its signature.
    *   Quote fix inside `_scored`: pass the impact clause's character range to `quotes.is_quoted`, following `nlp/sentences.py` lines 103 to 112.
    *   Recasing inside `_scored`, on by a keyword argument that only `score_page` sets: the rule in 1e, skipped when the lengths differ.
    *   `is_party_sentence(sent, imp)` and `is_near_miss(sent, imp)`: the rules in 1b (with the instrument rule) and 1c.
    *   `score_page(nlp_sm, nlp_trf, title, text)` returns `{"page", "sentences", "summary"}`. It is English only; the worker calls it only after the language check. It keeps the pairs that pass `is_party_sentence` and fail `is_near_miss`, passes their texts to `collect.crash.is_crash_article` with the title and `clean_body(title, text)`, and applies the table in 1a. The 500 and 200,000 character limits stay in the worker. For `report`, `sentences` are the kept dicts and `summary` is `summarize()` over them. Otherwise `sentences` is empty and `summary` is null.

##### 8. `extension/pyodide/py-files.txt`, `tests/test_extension_py_files.py` (Modify)

*   **Type / Scope**: Bundled file list.
*   **Proposed Changes**: Add `collect/__init__.py` and `collect/crash.py`; the test's import line gains `collect.crash`.

##### 9. `tests/test_score_page.py` (Create); `tests/test_score_article.py` (Modify)

*   **Type / Scope**: pytest, small parser.
*   **Proposed Changes**: The made-up page set, each a short text written in the test file, with these expected results as assertions:

    | Page | Expected |
    |---|---|
    | Pedestrian struck by a driver | `report` |
    | Cyclist struck outside Toronto | `report` |
    | Opinion piece with one pedestrian crash sentence | `report` |
    | Live blog with two pedestrian crashes | `report` |
    | Two cars collide | `car_only` |
    | A statistic ("pedestrian deaths rose 10%") with no crash sentence | `none` |
    | Baseball; stock market; weather; a labour strike; a plane crash | `none` |
    | A bottle attack on a bus; a stabbing beside a car | `none` |

    Sentence tests: "A driver struck a man" is kept; the three near-miss sentences; a sentence that names a person only outside the collision is dropped; the capitals headline. The two assault pages use the exact texts in 1b. In `test_score_article.py`: the bug 3 sentence, and a test that `analysis/tables/score_reference.csv` is unchanged when regenerated, skipped when `data/corpus.sqlite` is absent.

##### 10. `eval/extension_pages.py` (Create); `eval/reports/extension_page_check.csv` (generated, committed)

*   **Type / Scope**: Measurement, run by hand (needs `data/corpus.sqlite`).
*   **Proposed Changes**: Runs `score_page` with the small parser on the 2,561 crash articles and on a random 500 of the rejected ones (fixed seed), and writes article ID, group and page result: no text. Prints the two counts for R4 and the dev-set crash-sentence recall with and without `is_party_sentence` and `is_near_miss`. Examples for the author are printed to the terminal, not written to the repository.

##### 11. `extension/src/labeler.worker.ts`, `extension/src/labeler.ts` (Modify)

*   **Type / Scope**: Worker and types.
*   **Proposed Changes**: The worker calls `score_page` and returns its result. `Labeled` gains `page`. `fixture_article` in `tests/test_score_summary.py`, which writes the popup's `fixture.json`, switches to `score_page`, so the fixture has `page`.

##### 12. `extension/src/content/highlighter.ts`, `extension/src/pageText.ts`, their tests (Modify)

*   **Type / Scope**: Scripts injected into the tab. Each must stay self-contained.
*   **Proposed Changes**: The highlighter gains `read()`: the main-text rule, exclusions, headline order, text-node reading, line breaks and `kind` of 1e. `show()` and the text index use the same root. `pageText.ts` keeps the `PageText` type, with `kind` added, and the title helper; its injected function installs the highlighter and calls `read()`. The visibility test passes all four option names, and the walker skips the elements listed in 1e. Click handler: on marked words, `preventDefault`, `stopPropagation`, collect every mark at the clicked position and render them in one card. `pageText.test.ts` keeps only what needs no layout: the site-name removal and the language code. The card stays in a closed shadow root, so the highlighter's own object gains `cardText()`, which returns the open card's titles and explanations for tests. It ships in release builds; it returns only text the extension wrote, and page scripts cannot reach it. `highlighter.test.ts`: overlapping marks give one card with two titles; a click on a mark inside `<a>` does not navigate.

##### 13. `extension/src/browser.ts`, `extension/src/popup/App.tsx`, `App.test.tsx` (Modify)

*   **Type / Scope**: Popup and its Chrome interface.
*   **Proposed Changes**: `Browser` gains `currentUrl(tabId)`, which uses `chrome.tabs.get` and returns null for a missing tab or a missing address. `App` does the same-page check of 1i before `save`, `setBadge` and `highlight`. It runs the check again before the saves and marks in `show()` and `clear()`, and `load` ignores the part after `#`. It shows the `none` and `car_only` messages and the page-kind messages of 1e, with the final strings, and saves nothing and clears the badge for them. Both old "No crash-describing sentences" lines are deleted (bug 17); the `none` message replaces them and appears once. `extension/src/background.ts` also clears the saved result on `changeInfo.url` (1i). It shows "We couldn't find this sentence on the page." when `scrollTo` returns false and when a re-highlight fails (bugs 9, 18). Tests as in the bug table. Wording of counts and rows is untouched until stage 2.

##### 14. `extension/e2e/` (Create: `playwright.config.ts`, `tsconfig.json`, `fixtures/*.html`, `page.spec.ts`); `extension/src/popup/main.tsx` (Modify)

*   **Type / Scope**: Playwright against the test build in `dist-e2e/`.
*   **Proposed Changes**: Fixture pages from a local static server. Tests: the styled-capitals headline (bug 6); a highlight inside a link (bug 8); every page-reading fixture in 1e plus a site-name `<h1>` in the header, an `<h1>` outside the article, no `<h1>` with `og:title`, and a title with a site-name suffix (bug 7). More fixtures: a filled `<textarea>` (not read), and a page that calls `history.pushState` (saved result cleared). A step runs `check-manifest` on `dist-e2e/` and expects it to fail. `main.tsx` gets the `?tab=` and `?fail=` hooks of 1g inside `if (__E2E__)`.

##### 15. `extension/package.json`, `extension/package-lock.json`, `extension/scripts/package.mjs`, `extension/vite.config.ts`, `.gitignore` (Modify); `extension/scripts/check-manifest.mjs` (Create)

*   **Type / Scope**: Scripts and ignore rules.
*   **Proposed Changes**: `@playwright/test` as a development dependency. Scripts: `"e2e": "npm run prepare-pyodide && E2E=1 vite build --outDir dist-e2e && tsc -p e2e --noEmit && playwright test -c e2e"`; `"check-manifest": "node scripts/check-manifest.mjs dist"`. `check-manifest.mjs` takes a folder and does the four checks in 1g. `extension/scripts/package.mjs` runs the same check on `dist/` before it zips. `extension/vite.config.ts` defines `__E2E__`. `.gitignore` gains `extension/dist-e2e/`, `extension/test-results/`, `extension/playwright-report/` and `extension/e2e/screenshots/`.

##### 16. `extension/manifest.config.ts` (Modify)

*   **Type / Scope**: Manifest.
*   **Proposed Changes**: `minimum_chrome_version: "113"`, with a comment pointing to 1j.

##### 17. `.github/workflows/extension-build.yml` (Create); `.github/workflows/release-extension.yml` (Modify); `tests/test_extension_py_files.py` (Modify)

*   **Type / Scope**: CI.
*   **Proposed Changes**: The new workflow runs on the paths in 1g, each written out. Steps: checkout; setup-node 22; restore the wheel cache (step `id: wheels`, the release workflow's key); when it misses, setup-python 3.14 and `npm run wheels` with `PYTHON: python`; `npm ci`; `npm test`; install Playwright's Chromium; `npm run e2e`; `npm run package`. The release workflow gets the same cache condition and this order: wheels, `npm ci`, `npm test`, `npm run release-check`, `npm run e2e`, `npm run package`. The pytest reads `py-files.txt` and a list `EXTRA_BUILD_INPUTS` in the test file, and fails if any is missing from the workflow's `paths`.

##### 18. `PRIVACY.md` (Modify)

*   **Type / Scope**: Privacy policy.
*   **Proposed Changes**: New "Last updated" date. "What the extension reads" rewritten to 1e: the main-text rule in plain words; what is left out (form fields, comment sections, related-story lists, text hidden by the page's styles); that text hidden only by clipping may be read; the headline order, including the page's `og:title`; and that the extension looks at the page's type and at element names, ids, classes and labels to find the article, without keeping them.

#### Stage 2: counts, rows, wording, messages, help page, accessibility and release text

##### 19. `nlp/score.py`, `tests/test_score_summary.py` (Modify)

*   **Type / Scope**: Scorer output.
*   **Proposed Changes**: The output of 2a. Tests: one positive and one negative hitter-span test per tag; `test_span_marks_the_matched_phrase` now expects "a car", and the `vru_as_actor` case in the same file expects "A cyclist". A test for "A pedestrian was struck by a cyclist" expects the span "a cyclist". `fixture.json` is regenerated from an article with one sentence in every row, one driver sentence, one unclear and one quoted.

##### 20. `extension/src/labeler.ts`, `extension/src/labeler.worker.ts`, `extension/src/popup/main.tsx` (Modify)

*   **Type / Scope**: Types, worker errors, restart.
*   **Proposed Changes**: `Pattern` gains `other_agent`, `person_not_driver` and `driver_not_agent_people`. A span's pattern is `Pattern | "hitter"` and carries `text`. `ScoredSentence` gains `patterns`; `ScoredSentence` also gains `start` and `end`; each part of `Summary` gains `unclear` and `quoted` (`counted` was added in stage 0). The worker sends `{step, name}` on failure (2f). `main.tsx` passes a labeler factory, so `App` can start a new worker for "Try again".

##### 21. `extension/src/copy.ts`, `copy.test.ts`, `extension/src/marks.ts`, `marks.test.ts`, `extension/src/accuracy.json` (Create); `extension/src/patterns.ts`, `patterns.test.ts` (Modify)

*   **Type / Scope**: All reader-facing strings in `copy.ts`. `patterns.ts` keeps only the map from pattern to row and `rowsFor`.
*   **Proposed Changes**: One function per block of "Exact popup text", each taking numbers or words and returning the exact text. The tests are the tables in that section, row by row, plus: no main line contains the whole word "only" or "just"; no string contains the whole word "victim-blaming", "hides" or "bias" outside an address. `ROW_PATTERNS` becomes the five rows. `badgeText` and `badgeTitle` move to `copy.ts` and follow "Toolbar". `Mark`, `PageSentence`, `marksFor` and `pageSentences` move to `marks.ts`, which builds each mark's tag and explanation from `copy.ts`; `browser.ts` and `App.tsx` import from there, and the injected highlighter still receives marks as data. `accuracy.json` starts as the placeholder of 2g.

##### 22. `extension/src/popup/Summary.tsx`, `App.tsx`, `popup.css`, `App.test.tsx`; `extension/src/browser.ts` (Modify); `extension/src/errorDetails.ts`, `errorDetails.test.ts` (Create)

*   **Type / Scope**: Popup.
*   **Proposed Changes**:
    *   The main line, the lines under it, why-it-matters, the rows, the accident line and the no-number cases.
    *   The sentence list as specified, with "What this means" and "A clearer way to write it".
    *   Researcher details, with the Toronto line from `summary.reference` and the accuracy lines from `accuracy.json`.
    *   The messages table: `browser.ts` turns failures into the kinds of 1e and the steps of 2f, and gains `version()` from `chrome.runtime.getManifest()`. `UnsupportedLanguage` keeps the code and no longer builds reader text.
    *   `errorDetails.ts` builds the four "Technical details" lines; its test is the leak test.
    *   "Try again".
    *   The old per-pattern Toronto table is removed.

##### 23. `extension/src/content/highlighter.ts`, `highlighter.test.ts` (Modify)

*   **Type / Scope**: Marks and cards.
*   **Proposed Changes**: The highlighter renders the marks `marks.ts` builds from the `hitter` span and the other spans. One style per tag (2e). Card buttons "How this works" and "Close". A test compares `cardText()` with the list item's text for each tag.

##### 24. `extension/src/help/index.html`, `main.ts`, `help.css`, `help.test.ts` (Create, with the page's accessibility built in); `extension/src/rules/`, `extension/scripts/build-rules.mjs` (Delete); `extension/src/background.ts`, `extension/src/browser.ts`, `extension/vite.config.ts`, `extension/package.json`, `.gitignore` (Modify)

*   **Type / Scope**: Help page; removal of the bundled codebook page.
*   **Proposed Changes**: The page in Appendix A, with the section ids listed under "Help page" and the accuracy section built from `accuracy.json`. The `cfl-open-rule` message becomes `cfl-open-help` with an optional section id from that list; `openRules` is renamed. `build-rules` leaves `prepare-pyodide`; the rules page leaves the build inputs and the help page joins them; the `extension/public/rules/` ignore line goes. `help.test.ts`: the banned-word test, and every outside link is one of the two papers' addresses, held as constants in the test.

##### 25. `extension/src/popup/popup.css` (Modify); `extension/e2e/a11y.spec.ts` (Create)

*   **Type / Scope**: Accessibility.
*   **Proposed Changes**: The rows of the standards table. The Playwright run: keyboard only through the popup and the help page; a card opened by a click takes focus and closes on Escape; screenshots of every state in light and dark mode and at 200%, written to `e2e/screenshots/`.

##### 26. `eval/extension_rows.py` (Create); `eval/reports/extension_rows.csv`, `eval/reports/extension_rows_population.csv`, `extension/src/accuracy.json` (generated, committed); `tests/test_extension_accuracy.py` (Create); `extension/src/releaseCheck.test.ts` (Modify)

*   **Type / Scope**: The accuracy figures (2g).
*   **Proposed Changes**: The script has three commands. `sample` writes `data/eval/extension_rows/sample.jsonl` (local: IDs, sentence, the sentences before and after) and the population file. `merge` joins the annotator's file. `report` writes the rows CSV and prints the per-group and weighted figures and whether the stop rule applies. The pytest generates `accuracy.json` (per group `{n, false, lo, hi, all_checked}`, with no interval when `n` is 0; `weighted` and `weighted_with_misses`, each `{pct, lo, hi}`; `total`, the number of distinct sentences) from the two committed CSVs, and fails if the file on disk differs. Until the rows CSV exists the pytest expects the placeholder. The release check gains: the file is not the placeholder and has all six groups. Order: after items 19 to 23 are final.

##### 27. `extension/vite.config.ts`, `extension/package.json`, `extension/package-lock.json`, `.github/workflows/ci.yml`, `.github/workflows/extension-build.yml`, `tests/test_extension_py_files.py` (Modify)

*   **Type / Scope**: Version and checks.
*   **Proposed Changes**: The release check joins `npm test` (the `RELEASE_CHECK` condition is removed); the non-blocking CI step is deleted. The version becomes 0.4.0. The `package.json` description is rewritten. The workflow's paths and `EXTRA_BUILD_INPUTS` drop `codebook.md` and `extension_parser.csv` and gain `eval/reports/extension_rows.csv`.

##### 28. `PRIVACY.md` (Modify)

*   **Type / Scope**: Privacy policy.
*   **Proposed Changes**: A sentence on "Technical details": it is shown only to the reader, is never sent anywhere, and contains no page address or page text. The sentence about the background worker now names the help page, not the rules page.

##### 29. `docs/store-listing.md`, `README.md`, `site/build.py`, `site/index.html`, `site/popup.png`, `extension/store-assets/screenshot-1280x800.png` (Modify)

*   **Type / Scope**: Store, install text and images (bug 16).
*   **Proposed Changes**: The store description and the README sentence in Appendix A. Install text: the store link first (`https://chromewebstore.google.com/detail/crash-framing-labels/hcgjpegpfefnjjjeoipkmjomfcfholnj`), the zip second. In `README.md` that is line 27 and the install paragraph; in `site/build.py`, lines 524, 527, 528 and the image text at 532. Rebuild the site. Retake both images from the new popup.

##### 30. `docs/extension-newcomer-test.md` (Create)

*   **Type / Scope**: Test record.
*   **Proposed Changes**: The seven questions, the fixture article, the answer key, and the answers of three readers for each version as written. States that the readers were LLM subagents. The five-minute script from Appendix A, for R2.

##### 31. `docs/development.md`, `docs/extension-redesign.md`, `extension/manifest.config.ts`, `extension/src/background.ts` (Modify)

*   **Type / Scope**: Developer docs and comments.
*   **Proposed Changes**: `development.md`: the new commands, the build workflow, lines 99 and 104 on the rules page, and the instruction to run `E2E=1 npm run build`, which is replaced by `npm run e2e` so a test build never lands in `dist/`. `extension-redesign.md`: a note that this design supersedes its popup wording. Comments that mention the rules page.

##### 32. `extension/e2e/min-version.md` (Create) and a manual run

*   **Type / Scope**: R5.
*   **Proposed Changes**: Steps to download Chrome for Testing 113 and run the Playwright tests against `dist-e2e/` with it. If Playwright cannot drive that version, load the unpacked release build by hand and label the fixture article, including the transparent-duplicate fixture. The result goes in `PROGRESS.md`.

##### 33. `DECISIONS.md`, `PROGRESS.md` (Modify, in each stage)

*   **Type / Scope**: Decision log and progress.
*   **Proposed Changes**: Entries in the existing table format for the twelve decisions and every **Default**, each with the stage that implements it and any measured cost. `PROGRESS.md`: done, next and blockers after each stage, and the results for R3, R4 and R5.

### Verification Plan

*   **Build**: `cd extension && npm run package` (build, manifest check, zip).
*   **Unit tests**: `pytest -m "not models"`; `cd extension && npm test`.
*   **Lint and types**: `ruff check . && ruff format --check .`; `npx tsc --noEmit`.
*   **Release check**: `npm run release-check` fails before stage 2; fails in stage 2 while `accuracy.json` is the placeholder; passes once it is filled. No tag is pushed to test the workflow step.
*   **Browser tests**: `npm run e2e`.
*   **Gates with a threshold**: the made-up page set (all expected results); R3 (5% and 10%); R4 (2%).
*   **Reported, not gated**: dev-set crash-sentence recall with and without 1b and 1c; the share of 500 rejected articles that get a report.
*   **Manual**: the Chrome 113 run (R5); the newcomer test on both versions; R1 and R2, which are the author's.
*   **Coverage**: no percentage target. Each row of each table in "Exact popup text" is a test case.
*   **Test set**: `eval/test_crash.csv` is not used to choose any rule, selector, word list or threshold in this design.

## Appendix A: copy to approve

Approved by the author on 2026-12-16 with the changes applied here. `{…}` are figures from `accuracy.json`.

### Help page ("How this works")

**How this works**

> This tool reads the news article you are on and looks at the sentences that describe a crash involving someone walking or cycling. It reports how those sentences are worded. It gives no score or grade.

**What it counts** (`counts`)

> A crash sentence can show who or what did the hitting, or leave it out. The tool sorts each crash sentence in the article text into one or more of these. Sentences inside quotation marks, and sentences it can't sort, are left out.
>
> - A driver shown hitting: "A driver struck a cyclist."
> - A vehicle shown hitting: "A cyclist was struck by a pickup truck."
> - Something other than a person shown hitting: "It struck the cyclist."
> - A person shown hitting, but not called a driver: "A man struck the cyclist with his car."
> - The pedestrian or cyclist shown as acting: "A cyclist collided with a car."
> - We didn't find anyone shown hitting: "A cyclist was struck on Bloor Street."
>
> The first line of the result says how many crash sentences show a driver doing the hitting. The headline is reported on its own line. The tool also notes sentences that use the word "accident".
>
> These examples are made up.

**Highlights need a mouse or touch** (`pointer`)

> The tool marks words in the article. Clicking or tapping marked words opens a short explanation. Marked words can't be reached with the keyboard or announced by a screen reader. Everything they show is also in the sentence list in the tool's window, which works with both.

**What it doesn't tell you** (`not-told`)

> - Who was at fault. Wording is not evidence about the crash.
> - Whether the reporter or the outlet meant anything by the wording. Many crash reports repeat a police release.
> - Whether this article changed what you think.

**What the studies found** (`studies`)

> Two experiments gave people one of three versions of a made-up crash story. Each reader then split 100% of the responsibility for the crash between the driver, the pedestrian and "other".
>
> - Goddard and colleagues (2019) tested 999 adults in the United States. https://doi.org/10.1016/j.trip.2019.100073
> - von Schneidemesser and Caviola (2025) tested 1,537 adults in Germany. https://doi.org/10.55329/oyoz9269
>
> The figures below compare the first two versions: the original wording and a rewrite. In both studies, people who read the rewrite gave the driver more of the responsibility and the pedestrian less.
>
> - United States: the driver went from 50% to 66%, and the pedestrian from 43% to 30%.
> - Germany: the driver went from 44% to 48%, and the pedestrian from 49% to 44%.
>
> What to keep in mind:
>
> - Each rewrite changed several things at once. No study tested one of this tool's patterns alone.
> - The US rewrite also removed a detail about the pedestrian's dark clothing, so it changed more than wording.
> - The third version added context about road safety. In the US study it lowered the driver's share to 55% and raised "other" from 5% to 17%. In the German study the driver's share rose to 55%, but that version also removed the statement that the driver "overlooked" the pedestrian, so its result can't be credited to context alone.
> - The stories were written for the experiments. This tool has not measured its own readers, and it does not check for context.

**How often the tool is wrong** (`accuracy`)

> The tool uses a small language model so that it fits in your browser. It makes mistakes. One known mistake is missing a driver or vehicle that the sentence does name.
>
> We checked {N} sentences from crash stories by CityNews, CTV and Global, {T} of them about Toronto. An LLM annotator, not a human, judged each one.
>
> [one line per group, as in the popup]
>
> Across all statements: {w}% were false ({wlo}–{whi}%). Counting every miss in "We didn't find anyone shown hitting" as false: {v}% ({vlo}–{vhi}%).
>
> Other limits: the tool reads English only. Its rules were tuned on Toronto news. It reads the first 200,000 characters of a page. A car named by its make ("a Honda Civic") is counted as "something other than a person".

**Privacy** (`privacy`)

> The tool runs in your browser. It reads the page only when you click its button. The page's text is never sent anywhere. The result is kept in memory until you leave the page or close the tab. Labeling stops if you close the tool's window.

### Store description

> Crash Framing Labels shows how a news article words a traffic crash involving someone walking or cycling.
>
> Open an article and click the toolbar button. The tool counts how many of the article's crash sentences show a driver doing the hitting, and how the others are worded: a vehicle shown hitting, a person not called a driver, the pedestrian or cyclist shown as acting, or no word found for who or what did the hitting. It marks the words behind each count in the article, and lists every sentence with a plain explanation.
>
> It gives counts, not a score or grade. It does not say who was at fault, and it does not say an outlet or reporter is biased.
>
> The tool can miss things. It uses a small language model, and its measured error rates are shown in the tool. An LLM annotator, not a human, judged them.
>
> Private by design: everything runs inside the extension. Page text never leaves your computer and the extension makes no network requests. It does nothing on a page until you click it. Labeling takes several seconds; keep the window open while it works.
>
> English pages only. The rules come from a study of Toronto crash coverage. Source code, method and results: https://github.com/Shen-42/media-bias

Short description, single purpose and permission justifications are unchanged.

### README

Replaces the first bullet under "What you can do" and the install paragraph:

> - **Label an article you are reading.** The Chrome extension counts how many of an article's crash sentences show a driver doing the hitting, and marks the words behind each count. It runs in your browser and sends no page text anywhere ([`PRIVACY.md`](PRIVACY.md)).

> To install the extension, get it from the [Chrome Web Store](https://chromewebstore.google.com/detail/crash-framing-labels/hcgjpegpfefnjjjeoipkmjomfcfholnj). To run a build yourself, download the zip from the [latest release](https://github.com/Shen-42/media-bias/releases/latest), unzip it, and use **Load unpacked** on `chrome://extensions` (Developer mode on).

### Five-minute script (R2)

For one person at a time, three people who do not study NLP or linguistics. Say nothing about what the tool is for.

1. Open the test article (the fixture article, served locally). Say: "Click the icon and keep the window open. Tell me what you see." Wait for the result.
2. After about ten seconds with the result, ask the seven questions from "Newcomer test", in order. Write down each answer as said.
3. Say: "Show me which words in the article it means." Note whether they use the list, the marked words, or neither.
4. Open a baseball story and click the icon. Ask: "What does it say about this page?"
5. Ask: "Was anything confusing?" Write it down.

Record for each person: the seven answers, what they did in step 3, and anything confusing. A wrong answer to question 2, 6 or 7 from any person is a reason to change the wording before release. So is two of the three people being unable to answer question 1 or question 3.

--------------------------------------------------------------------------------

*Drafted with EGM*

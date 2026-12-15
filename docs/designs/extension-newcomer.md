# Crash Framing Labels: correctness fixes and a popup a newcomer can read

*   **Author:** kevinchen
*   **Status:** Proposed (updated with the author's decisions of 2026-12-15, before review)
*   **Date:** 2026-12-15

Source: `scratch/egm/concepts_brief.md` (local). Evidence for each bug is in `scratch/egm/bugs.md`. Saved Chrome docs are in `scratch/egm/sources/chrome/` and are cited below as `chrome/<file>`.

--------------------------------------------------------------------------------

## Overview

Crash Framing Labels is a Chrome extension (v0.3.1 on the Chrome Web Store). When the user clicks its toolbar icon on a news article, it runs the project's crash-wording rules in the browser and reports how the article's crash sentences are worded. Nothing leaves the browser.

This design changes the extension so that a reader with no linguistics background can say, within about 10 seconds of clicking the icon:

- what the extension found
- why it matters
- which words in the article caused it

It also fixes 20 confirmed bugs. Some of them make the extension say things that are false.

The work is split into four stages. Each stage can be tested and merged on its own:

1. **Correctness.** Which pages get a report, how the page text is read, how highlights behave, and near misses.
2. **Counts, rows and wording.** The new main line, the rows under it and the per-sentence text. These land together, because the rows must account for the count. The help page, the plain messages for pages the tool cannot work on, and the accessibility of all of it land here too.
3. **Labeling after the popup closes.** The offscreen document, cancelling, and the time limit.
4. **v0.5.0 text and checks.** Accessibility of the states stage 3 adds, and the `offscreen` text in the privacy policy and store listing.

The stages ship as two releases (author's decision, 2026-12-15):

| Release | Stages | Also in the release |
|---|---|---|
| v0.4.0 | 1 and 2 together. Stage 1 does not ship alone | Everything v0.4.0 would otherwise make false (what `PRIVACY.md` says the extension reads, the store listing's description, the screenshot, the install text, the help page); accessibility of the popup, the highlight card and the help page; plain messages with "Technical details"; the same-page check before a result is saved (bug 13); `minimum_chrome_version` 113 |
| v0.5.0 | 3 and 4 | Background labeling, cancelling, the time limit; accessibility of those new states; the `offscreen` text in `PRIVACY.md` and the store listing; `minimum_chrome_version` 116 |

The help page was in stage 4 in the author's first staging. It is in stage 2 (agreed by the author), because the v0.4.0 popup links to it ("How this works", "What the studies found") and v0.4.0 stops bundling the codebook.

A release check, added first, stops a build from being tagged while the popup's rows cannot account for its count. That is the state of the source tree today (see The Problem).

## The Problem

**A newcomer cannot read the popup.** The headline is a double negative: "4 of 5 body crash sentences do not present a driver as the one who acted". Code names such as `agentless_passive` and parser output appear in the main view. The help page is the annotation codebook, written for annotators.

**Some results are false.** Confirmed in `bugs.md`:

- Unrelated pages get crash counts: a stock-market story ("markets crash") and a baseball story ("hit") both do (bug 1).
- An all-caps headline is not recognised as a crash sentence, and a page whose headline is only styled as capitals is read in capitals (bugs 5, 6).
- The extension can read the wrong part of the page: the first `<article>` may be a related-story card, and the first `<h1>` may be the site name (bug 7).
- Clicking a highlight inside a link follows the link (bug 8). "Show" does nothing when the sentence cannot be found (bugs 9, 18). Where two marks overlap, only one card opens (bug 10).
- Closing the popup stops the labeler, so a reader who clicks away loses the result (bug 11).
- Raw Chrome errors and language codes are shown to the reader (bug 12). A result can arrive after the tab has moved to another page (bug 13).
- The quote card says "Inside quotation marks or attributed speech", but only quotation marks count (bugs 3, 4, 19).

**The source tree is in a mismatched state.** The study correction (branch `study-correction`, commit `d08805f`) changed the shared scorer, which the extension bundles. A build from that tree counts sentences by who is shown hitting, but the popup still has only the three old rows. A sentence where "it", a car's make or a plain "man" is shown hitting is in the headline count and in no row. The Toronto rate shown beside the old wording would be 94%. Nothing has shipped in that state: the store and the GitHub release still carry v0.3.1 with the old rules. The release check exists to keep it that way until stage 2 is done.

**The extension's accuracy claim needs restating.** With the small parser the extension uses, the row for sentences with no one shown hitting was wrong for 7 of 60 sampled sentences (12%, 95% interval 5.8% to 22.2%): a reader saw a hitter and the tool did not. A second check built to catch these failed on held-out sentences and was dropped. The row is reworded to describe what the tool found. That makes the line true. It does not make the parser more accurate.

## Goals

*   **G1. Readable in 10 seconds.** In the newcomer test (three fresh readers per version, given only the popup's visible text and the article), every reader answers "what did it find", "why does it matter" and "which words" correctly for the new version, and answers **no** to "does this tool say who was at fault?" and "does it say this article changed what you think?". Answers are reported as written, for the old and the new version.
*   **G2. Every statement in the popup is true of the rule behind it.** Each row is a literal description of the sentence's grammar ("shown hitting"). The measured share of false lines is reported, with its sample size and the fact that the annotator was an LLM. Two figures are given: about 6% before the rewording and under 2% after, with the plain statement that the drop comes from the wording.
*   **G3. Rows account for the headline.** For any article, every counted sentence appears in at least one row, and the release check fails when that is not so.
*   **G4. Bugs 1 and 3 to 19 are fixed, each with a test that fails before the fix.** (Bug 2 and bug 20 were fixed by the study correction.) Bug 19 was a documentation error and is already fixed.
*   **G5. No result on an unrelated page.** On the made-up page set (each page state, plus sports, markets, weather, strikes, plane crashes and assaults near vehicles), misses and false alarms are counted and reported. When the tool is unsure, it shows nothing.
*   **G6. Labeling survives the popup closing**, using an offscreen document that exists only between the click and the result. A test confirms it is closed after success, failure and timeout.
*   **G7. Every state has its own plain message**, listed word for word in this document. Messages that do not depend on the offscreen document ship in v0.4.0.
*   **G8. Chrome standards are met and cited.** A table maps each standard (keyboard, screen reader, contrast, zoom, light and dark mode, permissions, listing) to the saved Chrome doc it comes from, and separates Chrome's rules from this project's own judgment. The popup, the highlight card and the help page meet it in v0.4.0; v0.5.0 covers the states it adds.
*   **G9. CI builds the extension** and runs the browser tests, so a broken build cannot be merged unnoticed.

## Non-Goals

*   No score, grade, ranking or red-to-green colour. The extension describes wording. It does not say an outlet or reporter is biased.
*   No network requests, remote code, LLM or hosted API, and no `host_permissions`. The only new permission is `offscreen`, approved by the author with limits (decision D3).
*   No change to `nlp/rules.py` or `nlp/lexicons.py`. Everything in this design lives in the extension's own path (`nlp/score.py`, `extension/`), so the published study figures do not move.
*   No change to the codebook text. The help page is separate reader-facing copy.
*   No fix for the study's known gaps (near misses, e-scooter riders as plain persons, the bare-person mismatch; D-110). Near misses are filtered in the extension only.
*   No car make and model list in the extension. A car named by its make stays in the row "Something other than a person shown hitting".
*   No side panel. The popup stays a popup.
*   No push, tag, release or store submission. Those are the author's steps.

## Open Questions

### Decided by the author on 2026-12-15

*   **Releases.** v0.4.0 is stages 1 and 2. v0.5.0 is stages 3 and 4. Stage 1 does not ship alone.
*   **Main line.** "1 of 5 crash sentences in the article text shows a driver doing the hitting.", followed by a separate "Headline:" line.
*   **Toronto line.** The same line on every page, labelled as Toronto news, with a statement that it is not a target or an average for other places. The extension does not try to detect where an article is from.
*   **Time limit.** "Still working" after 10 seconds. Stop after 60 seconds with an error and a "Try again" button.
*   **Codebook.** Not bundled. The help page is the plain-language version. Researcher details link to the codebook on GitHub at the matching release tag.
*   **Technical details.** A collapsed control with the raw error, without the page's address or text.
*   **Release check placement and CI scope.** As in Stage 0 and Stage 1g below.
*   **"Headline:" line when the headline is not counted.** Not a crash sentence: no line. Unclear: "Headline: unclear, not counted." Inside quotation marks: "Headline: a quote, not counted."
*   **No countable sentence in the article text.** Two main lines, given under "Exact popup text". Never "0 of 0".
*   **Minimum Chrome version in v0.4.0.** Set from what the bundled files need, checked by running them (see "Minimum Chrome version").
*   **What moves into v0.4.0.** Accessibility of the popup, the card and the help page; the plain messages with "Technical details"; the same-page check (bug 13); a "Try again" button on "The tool couldn't start".
*   **Earlier questions.** Commit `6ca9ba3` stays on `study-correction`. The dated records in `docs/scoring.md`, `docs/extension-redesign.md` and `PROGRESS.md` stay as they are.

### Conditions, not questions

*   **C1. Stage 3 stops if the `offscreen` permission shows an install warning.** Chrome's permission list shows none (`chrome/docs_extensions_reference_permissions-list.md`). The packed-build check in stage 3 confirms it. If Chrome shows a warning, work stops and the author is asked.
*   **C2. Before v0.4.0: the author checks which version is live on the store and whether its text matches `docs/store-listing.md`.** The store page blocks automated reading.
*   **C3. Before v0.4.0 is submitted: the author runs the five-minute script** with three people who do not study NLP or linguistics.
*   **C4. v0.4.0 cannot ship with the accuracy lines blank.** They are measured on the stage 2 build, on a fresh sample, and say that an LLM annotator judged it. The release check fails while they are missing.
*   **C5. Stage 3 measures a first run on a slowed CPU.** If it takes more than 30 seconds, the author is told before the 60-second limit is kept.
*   **C6. Before v0.4.0: the built extension is run on Chrome 113**, and before v0.5.0 on Chrome 116. If either fails, the minimum is raised and the author is told. A minimum above 116 would apply to both releases.

### Still undecided

*   **U1. The accuracy lines** (see C4). Their figures do not exist until the stage 2 build is measured. Nothing is filled in for them anywhere in this document.

### Defaults chosen in this document

The author asked that small gaps get a default, marked, for reviewers to challenge. Each is marked "Default chosen in this document, for reviewers to challenge:" where it appears. They are:

*   the singular forms and the order of the reasons in the "couldn't count them" case
*   no rows and no Toronto line in the "couldn't count them" case
*   the badge shows no text, and the tooltip is the main line, in both no-number cases
*   "The tool couldn't start" moves to v0.4.0 with the other plain messages
*   113, not 110, as the v0.4.0 minimum Chrome version, because 113 is the oldest version the labeler was run on
*   both spellings of the hidden-text options are passed, so Chrome before 121 also skips hidden text
*   the 4 times CPU slowdown (agreed by the author)

## Critical User Journeys (CUJs)

### CUJ 1: A newcomer reads a crash story

*   **Given**: An English news article about a driver hitting a pedestrian, with five crash sentences in its text outside quotation marks. One says "a driver struck"; four do not.
*   **When**: The reader clicks the toolbar icon.
*   **Then**: Within the labeling time, the popup's first line reads "1 of 5 crash sentences in the article text shows a driver doing the hitting." Under it are the why-it-matters line and "This doesn't show who was at fault." The rows under "How the other 4 are worded" add up to cover all four. In the article, the words that put each sentence in its row are marked. The toolbar badge reads "1/5". No code name is visible without opening researcher details.

### CUJ 2: An unrelated page

*   **Given**: A baseball report that contains "hit" and "struck out", or a markets story that contains "crash".
*   **When**: The reader clicks the icon.
*   **Then**: The popup reads "No crash involving someone walking or cycling found on this page." There is no count, no badge number and no highlight. The popup never says the page has no crash.

### CUJ 3: A car-only crash

*   **Given**: A story about two cars colliding, with no pedestrian or cyclist.
*   **When**: The reader clicks the icon.
*   **Then**: The popup reads "This looks like a crash story, but this tool only covers crashes involving someone walking or cycling." No counts or highlights.

### CUJ 4: The reader clicks away while it works

*   **Given**: A crash article. The reader clicks the icon and, two seconds later, clicks back on the page, which closes the popup.
*   **When**: Labeling finishes.
*   **Then**: The badge shows the count for that tab. Reopening the popup shows the result at once, without labeling again. No offscreen document is left open.
*   **And when** the reader instead navigates the tab to another page before labeling finishes: no badge appears on the new page and no result is saved for it.

### CUJ 5: The reader asks which words

*   **Given**: A labeled article with highlights, one of them inside a link.
*   **When**: The reader clicks the highlighted words.
*   **Then**: A card opens that names every row those words belong to, in the same wording as the popup. The link is not followed. Pressing "Show" on a sentence in the popup scrolls to it, or says "We couldn't find this sentence on the page" when it is not there.

### CUJ 6: A sentence the tool cannot read

*   **Given**: An article where, for one crash sentence, the rules find a hitter slot but cannot tell who fills it.
*   **When**: The reader opens the popup.
*   **Then**: That sentence is in the list, marked "Unclear". Under the main line is "1 sentence unclear, not counted". It is in neither the main line's number nor its total.

### CUJ 7: A page the tool cannot work on

*   **Given**: A French article, a PDF, a `chrome://` page or the Chrome Web Store.
*   **When**: The reader clicks the icon.
*   **Then**: The popup gives the plain message for that case (for French: "This page is in French. The tool reads English only."). No raw Chrome error or language code is shown.

### CUJ 8: A release is attempted too early

*   **Given**: A source tree where the scorer counts a sentence that no popup row can show (the state after the study correction and before stage 2).
*   **When**: A `v*` tag is pushed.
*   **Then**: The release workflow fails at the release check, before packaging, and names the patterns that have no row.

## Technical Plan (Architecture)

### How the pieces fit after all four stages

```text
 toolbar click
      |
      v
 +----------+  1 read page (scripting, activeTab)   +--------------------+
 |  popup   |-------------------------------------->|  the article tab   |
 | (React)  |<---- title, text, lang ---------------|  pageText()        |
 |          |                                       |  highlighter       |
 |          |  2 "label this" {tabId, url, page}    +--------------------+
 |          |-----------------+                               ^
 +----------+                 v                               | 6 mark words
      ^              +------------------+                     |   (best effort)
      |              |  service worker  |---------------------+
      | 7 storage    |  background.ts   |
      |   change     |  - job record    |  3 create (reason WORKERS)
      |              |  - save result   |-------------------+
      |              |  - set badge     |                   v
      |              |  - close doc     |        +----------------------+
      +--------------|                  |<-------|  offscreen document  |
                     +------------------+ 5 result|  Web Worker:         |
                                          or error|  Pyodide + spaCy sm  |
                                                  |  nlp/score.py        |
                                                  +----------------------+
                                                   4 label, with a timer
```

Nothing in this picture talks to the network. Every arrow is a message inside the extension or a script run in the tab the user clicked on.

The stages change it in this order:

| Stage | Release | What changes | Where |
|---|---|---|---|
| 0 | n/a | Release check | `extension/` tests, release workflow |
| 1 | v0.4.0 | Which pages and sentences get a report; how text is read; highlight behaviour; near misses; quotes; the same-page check; minimum Chrome version; CI; what `PRIVACY.md` says is read | `nlp/score.py`, `pageText.ts`, `highlighter.ts`, popup, manifest, `PRIVACY.md` |
| 2 | v0.4.0 | Main line, rows, per-sentence text, cards, badge, researcher details, help page, plain messages and "Technical details", accessibility, store description, screenshot, install text | `nlp/score.py` (output only), `patterns.ts`, popup, `src/help/`, docs |
| 3 | v0.5.0 | Boxes 3 to 5 above (today the worker lives in the popup); cancelling; the time limit | `background.ts`, new offscreen page, popup |
| 4 | v0.5.0 | Accessibility of the states stage 3 adds; `offscreen` text in the privacy policy and store listing | popup styles, docs |

`nlp/rules.py` and `nlp/lexicons.py` are not touched in any stage.

### Stage 0: the release check

**What it checks.** The headline number counts every sentence that does not show a driver hitting. Each of those sentences must be in at least one visible row. The check has two parts:

1. *By construction.* Python publishes the list of patterns that make up the count (a new constant in `nlp/score.py`, called `COUNTED` here: `no_agent`, `driver_as_vehicle`, `other_agent`, `person_not_driver`, `vru_as_actor`). The popup has a list of rows. The check fails if any pattern in `COUNTED` has no row.
2. *By example.* A small contract file holds one made-up sentence per `hitter` value, with the flags Python gives it. For each sentence that is counted, at least one popup row must claim it. For the fixture article, the number of distinct sentences across the rows must equal the headline count.

**How Python and TypeScript stay in step.** The contract file (`extension/src/rows.contract.json`) is generated from `nlp.score`, the same way `fixture.json` is today, and a pytest fails if the file on disk differs from what Python produces. So the TypeScript side cannot check against a stale list.

**Where it runs.** As its own command, `npm run release-check`. The release workflow runs it before packaging, so a `v*` tag pushed too early fails and no zip is built. In CI it runs as a reported step that does not block merging, because it is expected to fail until stage 2. Stage 2 moves it into `npm test`, where it blocks merging too.

**State today.** It fails on part 1: `other_agent` and `person_not_driver` have no row.

The author agreed to this placement (2026-12-15). From stage 2 the check also fails while the accuracy lines are missing (C4).

### Stage 1: correctness

**1a. Which pages get a report (bug 1).** Today the extension runs the sentence rules on any page. In the study those rules only ran on articles that had passed the article filter. The extension now applies the same filter, by importing it: `collect.crash.is_crash_article` (a pedestrian or cyclist word in a crash sentence, or a struck person with no occupant cue; and a motor vehicle in the article). The Toronto filter is not applied. `collect/crash.py` is added to the files the extension bundles, so there is one definition.

The page result is one of three:

| Result | Rule | What the reader sees |
|---|---|---|
| Report | `is_crash_article` is true and at least one sentence passes the sentence check | Counts, rows, highlights |
| Car-only crash | `is_crash_article` is false, the article names a motor vehicle, and at least one crash sentence has a vehicle or driver as a party to the collision | The car-only message; no counts or highlights |
| Nothing found | Anything else | The not-found message |

**1b. Which sentences are counted.** On a page that passes, a sentence is kept only when a pedestrian, a cyclist, a struck person or a motor vehicle is a party to the collision: the subject, object or by-agent of the impact verb. For a sentence with a collision noun and no impact verb ("a crash on Bloor"), the sentence itself must contain a pedestrian or cyclist word or a motor vehicle word. A person merely mentioned elsewhere in the sentence does not count. When neither test passes, the sentence is dropped. This is in `nlp/score.py`, not `nlp/rules.py`.

This lowers recall. It is measured on the dev set before and after (baseline 0.958, n = 30, so one sentence moves it about 3 points) and on the made-up page set. The test set is not used.

**1c. Near misses.** A sentence is dropped when "almost", "nearly" or "narrowly" is an adverb attached to the impact verb itself. "Almost struck" is dropped. "Was hit and nearly killed" (the adverb belongs to "killed") and "struck nearly three hours later" (it belongs to "three") are kept. All three are tests. Extension only; the study keeps its 8 sentences (D-110).

**1d. Quotes (bugs 3, 4).** `score_article` passes the character range of the impact clause to `quotes.is_quoted`, as `nlp/sentences.py` already does. A sentence is then "quoted" when its impact clause is inside quotation marks, not when most of the sentence is. The card text becomes "Inside quotation marks" (stage 2 wording).

**1e. Reading the page (bugs 5, 6, 7).** `pageText()` changes in three ways.

*Main text.* Among `<article>` and `<main>` elements, take the one with the most text inside `<p>` elements; if there is none, the body. Inside it, leave out comment sections and related-story lists. They are recognised by element (`aside`, `nav`, `footer`) and by `id`, `class` or `aria-label` containing "comment", "related", "recommended", "more-stories" or "newsletter". This list is this project's own judgment. It is tested in a real browser on made-up fixture pages, one Playwright fixture per case, not on live sites.

*Headline.* In order: the `<h1>` inside the main text; else the nearest `<h1>` before it in the document; else the page's `og:title`; else `document.title` with the site name removed (the part after the last " | ", " - " or " – ").

*Original letters.* Text is read from the page's text nodes, not from `innerText`, because `innerText` returns "CYCLIST STRUCK" for a headline that is typed "Cyclist struck" and only styled as capitals. Hidden elements are skipped (`checkVisibility()`), and a line break is added between block elements so sentences do not run together. The highlighter matches against the same text.

Text that really is typed in capitals is recased before parsing, in Python: a sentence with no lower-case letters is lower-cased with a capital first letter. Recasing never changes length, so every character position still points at the original text. The popup and the highlights always show the original. Tests: a headline typed in capitals containing "SUV", "TTC" and "BLOOR STREET" is recognised as a crash sentence with the SUV as the hitter, and the text shown and highlighted is the original; a headline only styled as capitals reaches Python in its typed form.

*Known cost:* names in a headline typed in capitals lose their capitals before parsing, so a person's name may not be recognised as a name. Without recasing the whole headline is missed.

**1f. Highlights (bugs 8, 9, 10, 18).**

- A click on a highlight inside a link opens the card and does not follow the link (`preventDefault` and `stopPropagation` in the existing capture-phase click handler).
- Where two marks cover the clicked word, one card lists both.
- "Show" reports when the sentence is not on the page, and a failed re-highlight is caught and reported the same way.

**1g. CI (bug 15).** A new workflow builds the extension and runs Playwright against the built extension. It runs only when a push or pull request changes `extension/`, a Python file the extension bundles (the files in `extension/pyodide/py-files.txt`), their data (`config/config.toml`, `analysis/tables/score_reference.csv`, and from stage 2 `eval/reports/extension_rows.csv`), or the workflow itself (author's decision). The compiled wheels are cached under the same key the release workflow uses, so the 1 GB Emscripten download happens only when the wheel build script changes. A pytest fails if a file in `py-files.txt` is missing from the workflow's path list. The existing extension job (type check and unit tests) still runs on every push.

*What this leaves open:* a change outside those paths that breaks the build is not caught by CI. The release workflow runs the build, the manifest check and the Playwright tests on every tag, so it is caught before a zip is made.

The Playwright tests cover bugs 6, 7 and 8 and are committed under `extension/e2e/`. They use the existing `E2E=1` build, which adds `host_permissions` for tests only because Playwright cannot click the toolbar icon. A build check asserts that a build without `E2E` has no `host_permissions`. `@playwright/test` is a new development dependency; nothing is added to the shipped package.

**1h. Privacy text.** `PRIVACY.md` says the extension reads "the page's first `<h1>`" and "the page's `<article>` or `<main>` element". Stage 1 makes that false, so the same merge rewrites it to the rules in 1e.

**1i. A result on the wrong page (bug 13).** Today the popup saves the result, sets the badge and marks the page without checking that the tab still shows the page it read. In stage 1 the popup records the tab's address when it reads the page. Before it saves, sets the badge or marks anything, it asks Chrome for the tab's address again. If the address differs, or the tab is gone, nothing is saved, no badge is set, nothing is marked, and the popup shows the page-changed message. Stage 3 replaces this with the job record, which does the same check in the service worker.

**1j. Minimum Chrome version.** v0.4.0 sets `minimum_chrome_version` to "113". What each part needs, and how it was checked:

| Part | Needs | How it is known |
|---|---|---|
| Bundled Pyodide 314.0.8 with the compiled spaCy wheels | Runs on 113; older versions not tested | Run on 2026-12-15: Chrome for Testing 113.0.5672.63 loaded Pyodide, the wheels and `en_core_web_sm` in a module worker and parsed a sentence, with the same output as Chrome 159 (7.4 s against 7.1 s). The files were served from a local web page, not from the built extension |
| WebAssembly features | Covered by the run above | Pyodide's loader refers to JavaScript Promise Integration, but Chrome 113 does not have it and the labeler ran, so it is optional here |
| Highlights (CSS Custom Highlight API) | Present on 113 | Checked in the same run. Not checked on older versions |
| Click handling | `caretRangeFromPoint` present on 113 | Checked in the same run. `caretPositionFromPoint` is missing on 113; the code already falls back |
| Hidden-text check (`checkVisibility`) | Present on 113, but the option names the code uses are ignored there | Checked in the same run: with `opacityProperty`, Chrome 113 reported a fully transparent element as visible. Chrome's docs for this were not saved, so the version where the new names start is not stated here |
| `action.setBadgeTextColor` | 110 | `chrome/INDEX.md` |

113 is the oldest Chrome that Chrome for Testing publishes, so nothing older could be run. *Default chosen in this document, for reviewers to challenge:* the minimum is 113, the oldest version the labeler was seen to work on, not 110, the highest version the docs require. The cost is that users on Chrome 110 to 112 cannot install v0.4.0.

*Default chosen in this document, for reviewers to challenge:* the hidden-text check passes both the old and the new option names, so Chrome 113 also skips hidden text. A Playwright fixture with a transparent duplicate sentence checks it.

The answer is below 116, so v0.5.0 keeps 116. The download of Chrome 116 failed during drafting, so 116 has not been run yet. Before each release the built extension itself is run on its minimum version (C6).

### Stage 2: counts, rows and wording

These land in one merge. After it, the release check passes and moves into `npm test`. The version becomes 0.4.0.

**2a. What Python returns.** `score_article` already computes the pattern flags for each sentence to find the spans. It now also returns them, and returns the span of the hitter phrase (the words the sentence shows hitting), found with the same rule functions that set `hitter`. The summary is unchanged except that it carries `COUNTED`. No rule changes.

**2b. Direction.** Python counts `k`, the sentences that do **not** show a driver hitting. The reader sees the other direction: `shown = n − k`. Headline, badge, tooltip and the Toronto figure all use `shown`. The researcher details give `k` of `n` with its interval, labelled as the direction the study reports.

**2c. Article text and headline.** The project scores headlines and body text separately. The main line counts crash sentences in the article text. The article's own headline gets a separate line that starts "Headline:" (author's decision). When the article text has no sentence that can be counted, the main line says so in words and gives no number (author's decision); the cases are listed under "Exact popup text".

**2d. Rows.** One row per pattern in `COUNTED`, shown only when it has at least one sentence. "Accident" is a separate line, shown only when present. A sentence can be in more than one row (for example a cyclist "colliding with" a car, in a sentence that also has no hitter).

**2e. What is marked in the article.**

| Row | Words marked |
|---|---|
| We didn't find anyone shown hitting | The impact verb with its auxiliaries ("was struck"), or the collision noun ("crash") |
| A vehicle shown hitting | The hitter phrase ("a pickup truck") |
| Something other than a person shown hitting | The hitter phrase ("it", "a Honda Civic", "the train") |
| A person shown hitting, but not called a driver | The hitter phrase ("a man") |
| The pedestrian or cyclist shown as acting | The pedestrian or cyclist phrase |
| A driver shown hitting (not a row; shown on the sentence) | The hitter phrase ("the driver") |
| "Accident" | The word |

### Exact popup text

Curly braces are numbers or words filled in. Nothing else varies. Text marked **Undecided** is not written.

**Header.** "Crash Framing Labels" and a button labelled "How this works".

**First-run note** (until dismissed): "This shows how the crash sentences on this page are worded. It counts sentences. It gives no score or grade. It runs in your browser, and the page text is never sent anywhere." Button: "Got it".

**While working.**

| State | Text |
|---|---|
| Working, offscreen document in use (stage 3) | "Reading this page… You can close this window. The result will appear on the toolbar icon." |
| Working for more than 10 seconds (stage 3, both routes) | "Still working…" added under the line above |
| Working, in v0.4.0, and in the fallback route after it | "Reading this page… Keep this window open." |

**Main line** (`n` = counted crash sentences in the article text, `shown` = those that show a driver hitting).

| Case | Text |
|---|---|
| n ≥ 3, shown = 1 | "1 of {n} crash sentences in the article text shows a driver doing the hitting." |
| n ≥ 3, 1 < shown < n | "{shown} of {n} crash sentences in the article text show a driver doing the hitting." |
| n ≥ 3, shown = 0 | "None of the {n} crash sentences in the article text shows a driver doing the hitting." |
| n ≥ 3, shown = n | "All {n} crash sentences in the article text show a driver doing the hitting." |
| n = 2, shown = 1 | "1 of 2 crash sentences in the article text shows a driver doing the hitting." |
| n = 2, shown = 0 | "Neither of the 2 crash sentences in the article text shows a driver doing the hitting." |
| n = 2, shown = 2 | "Both crash sentences in the article text show a driver doing the hitting." |
| n = 1, shown = 1 | "The 1 crash sentence in the article text shows a driver doing the hitting." |
| n = 1, shown = 0 | "The 1 crash sentence in the article text doesn't show a driver doing the hitting." |

No "only" and no "just" in any case.

"Crash sentences" makes no claim about what the whole page is about, so the line is also true on an opinion piece with one crash sentence and on a live blog with several crashes. "In the article text" tells the reader that the article's headline is not in this count; it has its own line (author's decision, 2026-12-15, replacing both earlier wordings).

**Main line when nothing in the article text can be counted** (`n` = 0; author's decision). The popup never shows "0 of 0".

| Case | Text |
|---|---|
| No crash sentence in the article text; the headline is one | "We didn't find a crash sentence in the article text." Then the "Headline:" line |
| Crash sentences in the article text, all quoted or unclear, 2 or more | "We found {m} crash sentences in the article text, but couldn't count them." Then the reasons |
| The same, with 1 | "We found 1 crash sentence in the article text, but couldn't count it." Then the reason |

Reasons, quotes first, each only when it applies: "1 is a quote." or "{q} are quotes."; "1 is unclear." or "{u} are unclear." With one sentence: "It is a quote." or "It is unclear." The author's example is "1 is a quote. 1 is unclear." *Default chosen in this document, for reviewers to challenge:* the plural and one-sentence forms, and quotes before unclear.

In all three cases there are no rows, no Toronto line and no badge number. The "Headline:" line follows when the headline is a crash sentence. The sentence list still shows the sentences with their tags. "This tool can miss some." and the two why-it-matters lines stay. *Default chosen in this document, for reviewers to challenge:* no rows and no Toronto line in the two "couldn't count" cases (the author set this for the first case), and the reasons replace the "not counted" lines below.

**Lines under the main line**, in this order, each only when it applies:

| When | Text |
|---|---|
| Always, with a result | "This tool can miss some." |
| Article headline counted, shows a driver | "Headline: shows a driver doing the hitting." |
| Article headline counted, does not | "Headline: doesn't show a driver doing the hitting." |
| Headline is not a crash sentence | No line |
| Headline is a crash sentence, unclear | "Headline: unclear, not counted." |
| Headline is a crash sentence, inside quotation marks | "Headline: a quote, not counted." |
| u = 1 unclear sentence | "1 sentence unclear, not counted" |
| u > 1 | "{u} sentences unclear, not counted" |
| q = 1 quoted sentence | "1 sentence inside quotation marks, not counted" |
| q > 1 | "{q} sentences inside quotation marks, not counted" |

**Why it matters** (always, with a result, including the no-number cases):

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

Separate line, only when present: "{a} sentence uses the word “accident”" / "{a} sentences use the word “accident”".

**Sentence list.** Heading: "The sentences ({count})". Each sentence shows the article's original text, a "Show in article" button, and one tag per row it is in, using the row text above. Other tags:

| Sentence | Tag |
|---|---|
| Shows a driver hitting | "A driver shown hitting" |
| Unclear | "Unclear" |
| Quoted | "Inside quotation marks: not counted" |
| Article headline | "Headline" (before the text) |

Under each sentence, a control "A clearer way to write it" opens the existing rewrite suggestion, with this line above it: "A suggestion based on the Road Collision Reporting Guidelines. It is not a measured result." It is not offered for quoted sentences.

Button above the list while highlights are on: "Clear highlights".

**Cards in the article** (opened by clicking marked words). Title: the row text. Body:

| Row | Card text |
|---|---|
| We didn't find anyone shown hitting | "We didn't find a word in this sentence for who or what did the hitting. This tool can miss some." |
| A vehicle shown hitting | "“{phrase}” is what this sentence shows hitting." |
| Something other than a person shown hitting | "“{phrase}” is what this sentence shows hitting." |
| A person shown hitting, but not called a driver | "“{phrase}” is shown hitting. The sentence doesn't call this person a driver." |
| The pedestrian or cyclist shown as acting | "“{phrase}” is the pedestrian or cyclist, shown as the one acting." |
| A driver shown hitting | "“{phrase}” is shown hitting." |
| "Accident" | "This sentence uses the word “accident”." |
| Quoted | "Inside quotation marks. These are a source's words, so the sentence is not counted." |

Card buttons: "How this works" and "Close". Where two marks overlap, one card shows both titles and bodies.

**Toolbar.** Badge: "{shown}/{n}", or "{shown}" alone when that is longer than four characters. Tooltip: the main line. No badge when there is no result. In the no-number cases there is no badge number (author's decision). *Default chosen in this document, for reviewers to challenge:* the badge then has no text at all, and the tooltip is the main line. The badge colour stays neutral grey and never changes with the number.

**Researcher details** (collapsed; control text "Researcher details"):

- With n ≥ 3: "{k} of {n} sentences do not show a driver doing the hitting: {pct}% (95% interval {lo}–{hi}%). This is the direction the study reports." With n < 3: "{k} of {n} sentences do not show a driver doing the hitting. Too few sentences for a rate."
- On every page that has a count, the same line: "For comparison, in Toronto news (CityNews, CTV and Global, 2023–2026): In {t}% of crash sentences in article text, a driver was shown doing the hitting. Counting any person shown hitting as a driver, it's {tp}%. This isn't a target, and it isn't an average for other places." (author's wording). The numbers are read from the bundled reference table (today 6% and 9%), in the same direction as the main line. The extension does not try to detect where the article is from.
- "Police and newsroom wording are counted together here. The study reports them separately."
- **Undecided (U1): the accuracy lines.** They state measured figures, and the measurement for the final build does not exist yet. Stage 2 measures a fresh random sample from every row with the extension's parser and writes the lines from that. v0.4.0 cannot ship with them blank (C4). Fixed parts: every figure names its sample size; the text says "judged by an LLM annotator, not a human"; the "We didn't find anyone shown hitting" row gives the share where a reader did see a hitter (7 of 60, 12%, interval 5.8% to 22.2%, until remeasured); and both false-line figures appear, about 6% under the old wording and under 2% under the new, with "The drop comes from the wording. The parser is no more accurate."
- Known limits, as a list: car makes land in "Something other than a person"; riders of e-scooters and bikes written as "a man" land in the person row; the tool reads English only; the rules were tuned on Toronto news.
- Per sentence: the code names and rule evidence that the main view no longer shows.
- A link, "Codebook (opens GitHub)", to `codebook.md` at the release tag that matches the installed version (`https://github.com/Shen-42/media-bias/blob/v{version}/codebook.md`). It is an ordinary link, opened only when the reader clicks it. The codebook is no longer bundled (author's decision).

**Messages with no result.** All of these ship in v0.4.0 except the too-long message, which needs the time limit (v0.5.0).

| State | Text |
|---|---|
| Nothing found | "No crash involving someone walking or cycling found on this page." |
| Car-only crash | "This looks like a crash story, but this tool only covers crashes involving someone walking or cycling." |
| Language, name known | "This page is in {language}. The tool reads English only." (French, Spanish, German, Chinese, Italian, Portuguese, Punjabi, Arabic, Hindi, Korean, Japanese) |
| Language, name not known | "This page isn't in English. The tool reads English only." |
| Chrome page, Web Store, another extension's page | "Chrome doesn't let extensions read this page." |
| PDF | "This is a PDF. The tool reads web pages only." |
| No article text | "We couldn't find article text on this page." |
| Page changed while working | "The page changed before we finished. Click the icon again on the page you want." |
| Labeler would not start | "The tool couldn't start." with a button, "Try again" |
| Took too long (60 seconds; stage 3) | "This took too long, so we stopped." with a button, "Try again" |
| "Show in article", sentence not on the page | "We couldn't find this sentence on the page." |
| Some sentences could not be marked | "{m} of {t} sentences couldn't be marked on the page." |

The popup never says a page has no crash. It never shows a raw Chrome error or a language code outside "Technical details".

**Technical details** (v0.4.0). Under "The tool couldn't start", "We couldn't find article text on this page." and, from v0.5.0, "This took too long", a collapsed control, "Technical details", for bug reports (author's decision). Opened, it shows:

- "Error: {name}", the error's type
- "Where: {file}:{line}", a location in the extension's own code
- "Crash Framing Labels {version}, Chrome {version}"
- "This includes no page address and no page text."

The error's message is shown only when it is one of the extension's own fixed messages. Any other message is left out, because a parser error can quote the text it failed on. A test passes an error whose message contains the page's address and a sentence from the page, and checks that neither appears.

"Try again" reads the page again and labels again. *Default chosen in this document, for reviewers to challenge:* "The tool couldn't start" ships in v0.4.0 with the other plain messages, because without it a labeler failure in v0.4.0 would still show a raw error.

**Words that never appear:** "victim-blaming", "hides", "bias", a score or grade, any statement that this article changed what readers think, any statement about a reporter's or outlet's intent.

### Stage 3: labeling after the popup closes, cancelling and the time limit

Chrome closes a popup, and any worker inside it, when it loses focus. The labeler moves into an offscreen document, a hidden extension page that outlives the popup.

**Sequence.**

1. The popup reads the page from the tab (it holds the click's `activeTab` grant) and sends the service worker one message: the tab ID, the page URL and the page text.
2. The service worker writes a job record to `chrome.storage.session`: tab ID, URL and start time. The page text is not stored.
3. It checks for an open offscreen document with `runtime.getContexts({contextTypes: ["OFFSCREEN_DOCUMENT"]})` and creates one if there is none, with reason `WORKERS`.
4. The offscreen document starts the Web Worker (Pyodide, spaCy, `nlp/score.py`), starts a 60-second timer, labels, and sends the result or an error back. If the timer fires first, it stops the worker and reports a timeout.
5. The service worker looks up the job record. If the tab is gone, or its URL is no longer the job's URL, the result is dropped. Otherwise it saves the result under the tab, sets the badge and marks the words in the page (best effort).
6. In every case (result, error, timeout, tab closed, tab navigated) the service worker closes the offscreen document and deletes the job record.
7. The popup, if still open, shows the result when the saved result for its tab appears in storage. If it was closed, the badge shows the count and the next click shows the saved result at once.

**Why the job record is in storage.** Chrome can stop an idle service worker. The offscreen document's message starts it again, and the record tells it which tab and URL the result belongs to.

**Cancelling.** The existing listeners for a tab starting to load and for a tab closing also cancel that tab's job and close the document. One offscreen document can be open per extension, so a click on a second tab while the first is still working cancels the first job. The first tab then has no result, and its popup, if open, shows the page-changed message.

**Fallback.** If the document cannot be created, the popup labels in its own worker, as today, and shows "Keep this window open."

**Limits set by the author (D3) and where each is met.**

| Limit | Met by |
|---|---|
| Reason `WORKERS` | Step 3. `chrome/docs_extensions_reference_api_offscreen.md`, Reasons |
| Created only after the user clicks the icon | Step 1 is the only trigger |
| Closed when labeling finishes, fails or times out; tested | Step 6; Playwright asserts no `OFFSCREEN_DOCUMENT` context after each of the three |
| Only `chrome.runtime` works there, so the service worker saves and sets the badge | Steps 4 and 5. Same doc, "Concepts and usage" |
| Result tied to tab and URL; cancel on close or navigation | Steps 2, 5 and "Cancelling" |
| `minimum_chrome_version` covers everything used | "116" in v0.5.0: offscreen 109, `action.setBadgeTextColor` 110, the labeler 113 (1j), `runtime.getContexts` 116 (`chrome/INDEX.md`). `offscreen.hasDocument()` needs Chrome 150 and is not used |
| No install warning, confirmed twice | Permission list shows none (`chrome/docs_extensions_reference_permissions-list.md`). Packed-build check in stage 3 (`chrome/docs_extensions_develop_concepts_permission-warnings.md`, "By manually packing the extension"). **A warning stops the work** |
| `PRIVACY.md` and store justification | Stage 4, in the same release (v0.5.0); drafts are in the brief |

*A cost to know about:* from v0.5.0, users on Chrome older than 116 cannot install, and existing users on older Chrome stop getting updates without being told (`chrome/docs_extensions_reference_manifest_minimum-chrome-version.md`). Chrome 116 is from 2023.

**Time limit** (author's decision). The popup shows "Still working…" once 10 seconds have passed since the job's start time. At 60 seconds labeling stops with the too-long message and a "Try again" button, which reads the page again and starts a new job. The fallback route in the popup uses the same two limits.

Labeling takes about 8 seconds on the author's machine. Stage 3 measures a first run, with nothing cached, on a slowed CPU (Chrome's CPU throttling, applied to the page that runs the labeler). The slowdown factor is this document's choice: 4 times. The time is reported. If it is more than 30 seconds, the author is told before the 60-second limit is kept (C5).

### Stage 2, continued: help page and release text (v0.4.0)

**Help page.** A bundled page, "How this works", is the plain-language version of the rules. It replaces the bundled codebook page, which is removed (author's decision). The popup's header button, the cards and the "What the studies found" link open it. Sections: what the tool counts, with one example sentence per row; what it does not tell you (who was at fault; whether this article changed anyone's mind); what the studies found; how often the tool is wrong; privacy. The privacy section describes v0.4.0 as it is (labeling happens while the popup is open) and is updated in stage 4.

"What the studies found" says, with both papers named and linked:

- Goddard et al. 2019: 999 US adults. von Schneidemesser & Caviola 2025: 1,537 German adults.
- In both, readers of the rewritten story blamed the driver more and the pedestrian less. Share of blame out of 100, original story to rewritten story: in the US study the driver went from 50 to 66 and the pedestrian from 43 to 30; in the German study the driver went from 44 to 48 and the pedestrian from 49 to 44.
- The US rewrite also dropped a detail about the pedestrian's dark clothing, so it was not a change of wording only. The German rewrite changed wording only.
- Each rewrite changed several things at once. No study tested one pattern alone.
- The stories were written for the experiments. This tool has not measured its own readers.
- Adding context raised driver blame in the German study. In the US study it lowered driver blame and raised blame on other things. This tool does not check for context.

The links are ordinary links the reader chooses to open. The extension itself requests nothing.

**Text that v0.4.0 would make false.** Updated in the stage 2 merge: the store listing's description of what the popup shows (`docs/store-listing.md`), the store screenshot and the site's popup image, and the install text in `README.md` and `site/build.py` (store link first, zip second; the sentence "counts the crash sentences that don't present a driver as the one who acted" replaced). `PRIVACY.md`'s account of what is read is updated in stage 1 (1h).

**Accessibility (v0.4.0).** The popup, the highlight card and the help page meet the standards below in v0.4.0 (author's decision): keyboard use, focus, contrast, 200% zoom, screen-reader names, light and dark mode.

**Chrome standards.** "Chrome" in the source column means the saved doc says it. "Own" means it is this project's judgment.

| Standard | Source | How it is met and tested |
|---|---|---|
| Use standard HTML controls | Chrome: `chrome/docs_extensions_how-to_ui_a11y.md`, "Standard controls" | Buttons, links, `<details>`, lists and a table only. No custom control |
| Usable with the keyboard alone | Chrome: same doc, "Support keyboard access" | Tab order follows reading order; cards in the page open with Enter and close with Escape; focus returns to the marked words. Playwright keyboard test |
| Usable at 200% text size | Chrome: same doc, "Text" (the 200% test) | Popup laid out in relative units; screenshot at 200% with no clipped text |
| No text baked into images | Chrome: same doc, "Text" | None used |
| Sufficient contrast | Chrome: same doc, "Colors" (no number given) | Own: WCAG AA, 4.5:1 for text, checked in light and dark mode for every text and highlight colour |
| Information not carried by colour alone | Own (WCAG 1.4.1) | Each highlight style also differs in underline or outline; the card names the row |
| Light and dark mode | Own; Chrome suggests offering themes ("Colors") | `prefers-color-scheme`; screenshots of every state in both |
| Screen reader announces the result | Own (the doc covers ARIA for custom controls only) | The result region is a live region; the main line is the first thing in it |
| Popup size between 25×25 and 800×600 | Chrome: `chrome/docs_extensions_reference_api_action.md`, "Popup" | Counts stay pinned; the sentence list scrolls (unchanged from D-107) |
| Badge text of four characters or fewer | Chrome: same doc, "Badge" | "{shown}/{n}" or "{shown}" |
| Tooltip describes the action | Chrome: same doc, "Tooltip" | Default title, then the main line |
| Privacy disclosure matches the policy | Chrome: `chrome/docs_webstore_best-practices.md`, "Privacy" | `PRIVACY.md` and the store's privacy tab updated together |
| No code that blocks the back/forward cache | Chrome: same doc, "Back/Forward cache invalidation" | The highlighter adds no `unload` handler and opens no connection; checked by reading |
| Description without keyword spam or testimonials | Chrome: `chrome/docs_webstore_program-policies_listing-requirements.md` | Listing text reviewed against it |
| Complements browsing with minimal distraction | Chrome: `chrome/docs_webstore_program-policies_quality-guidelines.md` | Nothing happens until the click |
| Permission warnings | Chrome: `chrome/docs_extensions_develop_concepts_permission-warnings.md` | No permission with a warning; packed-build check in stage 3 for `offscreen` |
| Controls have names a screen reader can read | Own (the doc covers ARIA for custom controls only) | Every button and link has visible text; the card is a labelled dialog; the help page uses headings in order |

### Stage 4: v0.5.0 text and checks

**Accessibility of the new states.** The background-working text, "Still working…", the too-long message and its "Try again" button are checked against the same table: announced by the live region, reachable by keyboard, readable at 200% and in both colour modes.

**Store and privacy text.** `PRIVACY.md` gains the offscreen paragraph and the `offscreen` permission line. `docs/store-listing.md` gains the `offscreen` justification. The help page's privacy section is updated to say that labeling continues after the popup closes and where it runs. The version becomes 0.5.0.

**Checks that need people or the author.** The newcomer test runs on the old popup before stage 2 merges and on the new one after. The five-minute script and the store check are the author's, before v0.4.0 (C2, C3).

## Alternatives Considered

Alternatives about the study rebuild (a regex rebuild list, a full `--redo`) were settled in the study correction and are recorded in D-109. The ones below concern the extension.

### Wording and counting

#### A headline that counts any person ("shows a person hitting someone")

*   **Pros**: Fewer rows. No sentence needs the "not called a driver" explanation.
*   **Cons**: The claim is no longer about drivers. "A man struck her" says nothing about driving.
*   **Reason for Rejection**: Rejected by author: the drivers-only count with a separate person row keeps the claim specific, and the researcher details give the any-person figure beside it.

#### "Says a driver hit someone" as the main line

*   **Pros**: Shorter and more natural than "shows a driver doing the hitting".
*   **Cons**: Checked against all 199 driver sentences, it was false for 13: drivers who hit vehicles (9), a parked cruiser that rolled into a pedestrian (2) and near misses (2).
*   **Reason for Rejection**: Rejected on evidence. "Shows a driver doing the hitting" was true for 197 of the 199.

#### "A person … not described as driving" for the person row

*   **Pros**: Reads more formally.
*   **Cons**: "A man struck her with his car" does describe driving, so the row text would be false for it.
*   **Reason for Rejection**: Rejected by author: "not called a driver" is what the rule checks.

#### Keeping "No one shown hitting anyone" and accepting about 6% false lines

*   **Pros**: A plainer row. No wording about what the tool found.
*   **Cons**: With the extension's small parser, the line was false for 7 of 60 sampled sentences in that row.
*   **Reason for Rejection**: Rejected by author (D2): "We didn't find anyone shown hitting" is true of the tool. The design states that this changes the wording, not the parser.

#### A second check that looks for a possible hitter before saying "no one"

*   **Pros**: Would make the parser's answer better, not only the wording.
*   **Cons**: Two versions were tried. A "noun before the impact verb" check flags the struck person and phrases such as "by Tuesday". A prototype using by-phrases, subjects and controlling verbs caught 0 of the 7 false lines on held-out sentences, and 26 of the 61 sentences it flagged were correct rows.
*   **Reason for Rejection**: Rejected on held-out data, then dropped by author (D2).

#### A list of car makes and models in the extension

*   **Pros**: "A Honda Civic struck him" would land in the vehicle row.
*   **Cons**: A list is never complete, it would differ from the study's rules, and it needs upkeep.
*   **Reason for Rejection**: Rejected by author: logged as a known limit. The study's make list lives only in `analysis/hitter_measures.py`.

#### Counting motorcyclists as drivers

*   **Pros**: A motorcyclist is operating a motor vehicle.
*   **Cons**: The rule would need a second definition of "driver" that the codebook does not have.
*   **Reason for Rejection**: Rejected by author: motorcyclists go in the person row.

### Scope of fixes

#### Filtering near misses in `nlp/rules.py`

*   **Pros**: One definition for the study and the extension.
*   **Cons**: Changes the published corpus (8 sentences) and needs its own review.
*   **Reason for Rejection**: Rejected by author: the filter is in the extension only (D-110).

#### Fixing the bare-person mismatch and e-scooter riders now

*   **Pros**: Fewer known limits in the popup.
*   **Cons**: Both change which sentences are in scope in the study, so published crash counts would move.
*   **Reason for Rejection**: Deferred by author (D-110).

#### Writing a separate page check for the extension

*   **Pros**: Could be tuned for pages the study never saw, such as live blogs.
*   **Cons**: Two definitions of "a crash involving a pedestrian or cyclist" that can drift apart.
*   **Reason for Rejection**: Rejected by author: the extension imports `collect.crash.is_crash_article` and leaves out only the Toronto filter.

### Architecture

#### Keeping the labeler in the popup ("Keep this window open")

*   **Pros**: No new permission. No message passing.
*   **Cons**: Bug 11 stays: a reader who clicks back on the article loses the result and waits again.
*   **Reason for Rejection**: Rejected by author as the main route (D3). Kept as the fallback when the offscreen document cannot be created.

#### Running the labeler in the service worker

*   **Pros**: No offscreen document and no new permission.
*   **Cons**: Chrome can stop a service worker when it is idle, and the labeler takes several seconds to load a large WebAssembly runtime each time it starts. The current design relies on a Web Worker, which an offscreen document can start (reason `WORKERS`).
*   **Reason for Rejection**: Not proposed by the brief; listed here because a reviewer will ask. Not tested. The offscreen route is the one the author approved.

#### `offscreen.hasDocument()` to check for an open document

*   **Pros**: One call, made for the purpose.
*   **Cons**: Needs Chrome 150 (`chrome/docs_extensions_reference_api_offscreen.md`).
*   **Reason for Rejection**: `runtime.getContexts` does the same from Chrome 116.

#### A side panel instead of a popup

*   **Pros**: Stays open while the reader scrolls the article, so bug 11 would not arise.
*   **Cons**: Needs the `sidePanel` permission, changes how the tool opens, and a persistent panel has to justify itself under Chrome's quality guidelines (`chrome/docs_webstore_program-policies_quality-guidelines.md`).
*   **Reason for Rejection**: Not proposed (assumption A6 in the brief, which the author did not change): nothing in the brief needs it.

#### Putting the release check in `npm test` from the start

*   **Pros**: One place for all tests. It blocks merges as well as tags.
*   **Cons**: Every CI run fails until stage 2 lands, which hides other failures during stage 1.
*   **Reason for Rejection**: Rejected by author: the check runs as its own command until stage 2, then joins `npm test`.

#### Releasing stage 1 on its own

*   **Pros**: The false results on unrelated pages (bug 1) would reach store users sooner.
*   **Cons**: The release check cannot pass before stage 2, so stage 1 alone would have to be cut from a branch without the study correction, with the old count and the old Toronto rate.
*   **Reason for Rejection**: Rejected by author: v0.4.0 is stages 1 and 2 together.

#### Keeping the codebook bundled

*   **Pros**: Researchers can read the rules offline, in the version that matches the installed labeler.
*   **Cons**: Two help pages to keep true, and the codebook is written for annotators.
*   **Reason for Rejection**: Rejected by author: the help page is the plain-language version, and researcher details link to the codebook on GitHub at the matching release tag.

#### Changing the Toronto line when the article is from somewhere else

*   **Pros**: A reader of a Vancouver story would not be shown a Toronto figure without comment.
*   **Cons**: The extension would have to work out where an article is from. Reading the outlet for that is against the project's rules, and guessing from the text can be wrong.
*   **Reason for Rejection**: Rejected by author: the same line on every page, labelled as Toronto news, saying it is not a target or an average for other places.

#### Building the extension in CI on every push

*   **Pros**: Any change that breaks the build is caught at once.
*   **Cons**: Most pushes do not touch the extension, and a wheel cache miss costs a 1 GB download.
*   **Reason for Rejection**: Rejected by author: build only when `extension/`, the bundled Python files or their data change, with the wheels cached.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Privacy.** The extension makes no network request in any stage. Page text goes from the tab to the popup, to the service worker, to the offscreen document, and is held in memory only. The job record in `chrome.storage.session` holds a tab ID, a URL and a start time, not text. The saved result holds the labeled sentences, as today, in session storage that is never written to disk.
*   **Browser support.** Chrome 113 or later for v0.4.0 and 116 or later for v0.5.0. Users on older Chrome keep the version they have and get no update, without being told.
*   **Permissions.** `activeTab`, `scripting`, `storage`, and from stage 3 `offscreen`. No `host_permissions` in a release build; a build check enforces it.
*   **Speed.** Labeling takes about 8 seconds on the author's machine, mostly loading Pyodide and the spaCy model. The time on a slow machine is not known until stage 3 measures it (C5). Stage 3 does not make it faster: the offscreen document is closed after each job, so each new page loads the runtime again. Keeping it open would be faster but breaks the author's limit that it exists only while labeling.
*   **Rollout.** Each stage is one merge. v0.4.0 is cut after stage 2 and v0.5.0 after stage 4, by the author. No stage is tagged or released by this work. The release check blocks a tag until stage 2 is merged and the accuracy lines are filled.
*   **Rollback.** Each stage can be reverted on its own, with one constraint: reverting stage 2 puts the tree back in the mismatched state, and the release check fails again, as intended.

--------------------------------------------------------------------------------

### Additional Resources

*   `scratch/egm/concepts_brief.md`, `bugs.md`, `notes.md` (local): decisions and bug evidence.
*   `scratch/egm/sources/chrome/` (local): saved Chrome docs, indexed in `INDEX.md`.
*   `codebook.md` §3.2 and §4.9 (v1.8); `DECISIONS.md` D-106, D-107, D-109, D-110.
*   `docs/correction-2026-12-15.md`: the study correction this design follows.
*   Goddard et al. 2019 and von Schneidemesser & Caviola 2025, read in full (`notes.md`).

--------------------------------------------------------------------------------

## Detailed Implementation Plan

Paths are relative to the repository root. Every stage ends with a commit, with tests passing, on a branch from `study-correction`. `DECISIONS.md` and `PROGRESS.md` are updated in each stage that makes a decision; they are listed once, at the end.

### Target Files to Create/Modify

#### Stage 0: release check

##### 1. `nlp/score.py` (Modify)

*   **Type / Scope**: Python, the extension's scorer (also used by `analysis/score_reference.py`).
*   **Proposed Changes**: Add the constant `COUNTED`, the tuple of patterns that make up `driver_not_agent`: `no_agent`, `driver_as_vehicle`, `other_agent`, `person_not_driver`, `vru_as_actor`. `patterns()` builds its group from it, so the list and the count cannot disagree. `summarize()` returns it as `counted`. No change to any count.

##### 2. `tests/test_score_summary.py` (Modify)

*   **Type / Scope**: pytest.
*   **Proposed Changes**: A test that `driver_not_agent` is true exactly when some `COUNTED` flag is true, for one made-up label set per `hitter` value. A contract test, built like the existing fixture test: generate `extension/src/rows.contract.json` from `nlp.score` (the `COUNTED` list and one sentence per `hitter` value with its flags) and fail if the file on disk differs. `UPDATE_FIXTURE=1` rewrites it.

##### 3. `extension/src/rows.contract.json` (Create)

*   **Type / Scope**: Generated JSON, committed.
*   **Proposed Changes**: Output of the test above. Never edited by hand.

##### 4. `extension/src/releaseCheck.test.ts` (Create)

*   **Type / Scope**: vitest.
*   **Proposed Changes**: Three assertions. Every pattern in the contract's `counted` list has a popup row. Every contract sentence that is counted is claimed by at least one row. For `popup/fixture.json`, the number of distinct body sentences across the rows equals the summary's `k`. On failure the message names the patterns with no row.

##### 5. `extension/vite.config.ts` and `extension/package.json` (Modify)

*   **Type / Scope**: Build configuration.
*   **Proposed Changes**: `npm test` excludes `releaseCheck.test.ts`; a new script `release-check` runs only that file. Stage 2 removes the exclusion and the separate script keeps working.

##### 6. `.github/workflows/release-extension.yml` (Modify)

*   **Type / Scope**: Release workflow (runs on `v*` tags).
*   **Proposed Changes**: Run `npm run release-check` after `npm test` and before `npm run package`.

##### 7. `.github/workflows/ci.yml` (Modify)

*   **Type / Scope**: CI.
*   **Proposed Changes**: Add `npm run release-check` to the extension job with `continue-on-error: true` and a step name that says it is expected to fail until stage 2. Stage 2 deletes the step, because the check is then inside `npm test`.

#### Stage 1: correctness (v0.4.0)

##### 8. `nlp/score.py` (Modify)

*   **Type / Scope**: Python scorer.
*   **Proposed Changes**:
    *   New `score_page(nlp_sm, nlp_trf, title, text, lang)` returning `{"page": "report" | "car_only" | "none", "sentences": [...]}`. It calls `score_article`, applies the sentence check and the near-miss filter, then `collect.crash.is_crash_article` on the kept sentences, title and text. `car_only` when the article filter fails, `collect.crash.MOTOR_RE` matches the article, and a kept sentence has a vehicle or driver among the parties to the collision. Sentences are returned only for `report`.
    *   Sentence check: keep a sentence when a party to the impact verb (subject, object, by-agent, from the rule functions already used) is a pedestrian or cyclist word, a vehicle, a driver, or the struck person; for a sentence with no impact verb, when it matches `VRU_WORD_RE` or `MOTOR_RE`.
    *   Near-miss filter: drop a sentence when "almost", "nearly" or "narrowly" is an adverb whose head is the impact verb.
    *   Quotes: pass the impact clause's character range to `quotes.is_quoted`.
    *   Recasing: before parsing, a sentence with letters and no lower-case letter is lower-cased with a capital first letter. The returned `text` and all spans refer to the original.
    *   `score_article` keeps its signature for the study's callers (`tests/test_score_article.py`, the dashboard).

##### 9. `extension/pyodide/py-files.txt` (Modify)

*   **Type / Scope**: List of repo files bundled into the extension.
*   **Proposed Changes**: Add `collect/__init__.py` and `collect/crash.py`. `tests/test_extension_py_files.py` already fails if an import is missing from this list; its import line gains `collect.crash`.

##### 10. `tests/test_score_page.py` (Create)

*   **Type / Scope**: pytest, small spaCy model.
*   **Proposed Changes**: The made-up page set as data in the test: a pedestrian crash, a cyclist crash outside Toronto, a car-only crash, an opinion piece with one crash sentence, a live blog with two crashes, a general statistic, and unrelated pages (baseball, stock market, weather, a labour strike, a plane crash, a bottle attack on a bus, a stabbing beside a car). Expected page result for each. Sentence-level tests: the three near-miss sentences; the bug 3 quote sentence; the typed-capitals headline with "SUV", "TTC" and "BLOOR STREET"; a sentence that names a person only outside the collision.

##### 11. `eval/extension_parser.py` (Modify)

*   **Type / Scope**: Existing check of the extension's parser on eval rows.
*   **Proposed Changes**: Report crash-sentence recall and precision on the dev rows with and without the sentence check and near-miss filter, so the cost of 1b is a number. Dev rows only for this comparison.

##### 12. `extension/src/labeler.worker.ts` and `extension/src/labeler.ts` (Modify)

*   **Type / Scope**: Worker and its types.
*   **Proposed Changes**: The worker calls `score_page`. `Labeled` gains `page: "report" | "car_only" | "none"`.

##### 13. `extension/src/pageText.ts` (Modify)

*   **Type / Scope**: Function injected into the tab. It must stay self-contained (no imports).
*   **Proposed Changes**: Main-text choice, exclusions, headline order and text-node reading as in Technical Plan 1e. Returns `title`, `text`, `lang`, and `kind` (`"html"`, or `"pdf"` when the document is Chrome's PDF viewer) for stage 3's messages.

##### 14. `extension/src/pageText.test.ts` (Modify)

*   **Type / Scope**: vitest with jsdom.
*   **Proposed Changes**: Only what needs no layout: removing the site name from `document.title`, and the language code. The page-reading cases are tested in Playwright (item 18), because jsdom does no layout and cannot test hidden text or block breaks (author's decision at reconciliation).

##### 15. `extension/src/content/highlighter.ts` (Modify)

*   **Type / Scope**: Script injected into the tab.
*   **Proposed Changes**: Match sentences against the same text-node text `pageText` reads. In the click handler, when the click is on marked words, call `preventDefault` and `stopPropagation` and open the card. Collect every mark covering the clicked position and render them in one card. The hidden-text check passes both the old and the new `checkVisibility` option names. `scrollTo` already returns false when a sentence is missing; nothing changes there.

##### 16. `extension/src/content/highlighter.test.ts` (Modify)

*   **Type / Scope**: vitest.
*   **Proposed Changes**: Overlapping marks give one card with two titles. A click on a mark inside `<a>` does not navigate.

##### 17. `extension/src/popup/App.tsx` and `App.test.tsx` (Modify)

*   **Type / Scope**: Popup.
*   **Proposed Changes**: Stage 1 only: show the nothing-found and car-only messages from `page`; show one message, not two, when there are no sentences (bug 17); show "We couldn't find this sentence on the page." when `scrollTo` returns false, and catch a failed re-highlight in `show()` (bugs 9, 18). Same-page check (bug 13): record the tab's address when the page is read; before saving, setting the badge or highlighting, read it again and stop with the page-changed message if it differs or the tab is gone. Tests: a result that arrives after the address changed saves nothing and sets no badge. Wording of counts and rows is untouched until stage 2.

##### 18. `extension/e2e/` (Create: `playwright.config.ts`, `fixtures/*.html`, `page.spec.ts`)

*   **Type / Scope**: Playwright against the built extension (`E2E=1 npm run build`).
*   **Proposed Changes**: Fixture pages served from a local static server. Tests: a headline styled with `text-transform: uppercase` is labeled from its typed text (bug 6); a highlight inside a link (bug 8); and one fixture page per page-reading case (bug 7): a related-story `<article>` before the real one; a site-name `<h1>` in the header; an `<h1>` outside the article; no `<h1>` with `og:title`; a title with a site-name suffix; a comment section inside the article; a related-story list inside the article; hidden text; two paragraphs that must not run together; a transparent duplicate of a sentence, which must not be the one highlighted.

##### 19. `extension/package.json` and `package-lock.json` (Modify)

*   **Type / Scope**: Development dependencies and scripts.
*   **Proposed Changes**: Add `@playwright/test` (development only). Scripts `e2e` and `check-manifest`.

##### 20. `extension/scripts/check-manifest.mjs` (Create)

*   **Type / Scope**: Build check.
*   **Proposed Changes**: Reads `dist/manifest.json` from a build without `E2E` and fails if `host_permissions` is present `permissions` differs from the expected list, or `minimum_chrome_version` is not the expected value.

##### 21. `extension/manifest.config.ts` (Modify)

*   **Type / Scope**: Manifest, v0.4.0.
*   **Proposed Changes**: Add `minimum_chrome_version: "113"`, with a comment pointing to section 1j.

##### 22. `.github/workflows/extension-build.yml` (Create)

*   **Type / Scope**: CI workflow.
*   **Proposed Changes**: Runs on pushes and pull requests that change `extension/**`, any file listed in `extension/pyodide/py-files.txt` (each path written out), `config/config.toml`, `analysis/tables/score_reference.csv`, `eval/reports/extension_rows.csv`, or this workflow. Steps: restore the cached wheels (same cache key as the release workflow), run `npm run wheels` only on a cache miss, `npm ci`, `npm run build`, `npm run check-manifest`, install Playwright's Chromium, `npm run e2e`. `ci.yml` keeps its extension job (type check, `npm test`) on every push.

##### 23. `tests/test_extension_py_files.py` (Modify)

*   **Type / Scope**: pytest.
*   **Proposed Changes**: A test that every path in `py-files.txt`, plus the two data files, appears in the `paths` list of `extension-build.yml`. Without it, a newly bundled file could change without triggering the build.

##### 24. `.github/workflows/release-extension.yml` (Modify)

*   **Type / Scope**: Release workflow.
*   **Proposed Changes**: Add `npm run check-manifest` and the Playwright run after the build, so a tag runs every check even if the path-filtered workflow did not run for the last change.

##### 25. `PRIVACY.md` (Modify)

*   **Type / Scope**: Privacy policy, v0.4.0 part.
*   **Proposed Changes**: New "Last updated" date. "What the extension reads" rewritten to the stage 1 rules: the `<article>` or `<main>` element with the most paragraph text; what is left out (comment sections, related-story lists, hidden text); and the headline order (`<h1>` inside it, the nearest `<h1>` before it, `og:title`, `document.title` without the site name). A sentence on "Technical details" is added in stage 2. Nothing about the offscreen document yet.

#### Stage 2: counts, rows, wording, messages, help page, accessibility and release text (v0.4.0, one merge)

##### 26. `nlp/score.py` (Modify)

*   **Type / Scope**: Python scorer, output only.
*   **Proposed Changes**: Each sentence gains `patterns` (the flags it already computes) and a `hitter` span in `spans` (start and end of the hitter phrase, from the same rule functions that set the label), with the phrase text. No rule change. `analysis/score_reference.py` is unaffected.

##### 27. `tests/test_score_summary.py` (Modify)

*   **Type / Scope**: pytest.
*   **Proposed Changes**: One positive and one negative span test per row for the hitter phrase. Regenerate `fixture.json` with an article that has one sentence in every row, one unclear sentence and one quoted sentence.

##### 28. `extension/src/labeler.ts` (Modify)

*   **Type / Scope**: Types.
*   **Proposed Changes**: `Pattern` gains `driver_not_agent_people`, `other_agent`, `person_not_driver`. `ScoredSentence` gains `patterns`. `PartSummary` gains `unclear`. `Summary` gains `counted`.

##### 29. `extension/src/patterns.ts` and `patterns.test.ts` (Modify)

*   **Type / Scope**: Row names, card text, badge.
*   **Proposed Changes**: `ROWS`: the five rows with the exact text in this document, in display order. Card title and body per row, the driver tag, the unclear tag and the quoted text. `badgeText` uses `shown/n` and returns no text when `n` is 0. `badgeTitle` returns the main line. Marks carry the hitter phrase. Tests for every case in the main-line table.

##### 30. `extension/src/copy.ts` and `copy.test.ts` (Create)

*   **Type / Scope**: All reader-facing strings in one module.
*   **Proposed Changes**: Functions for the main line, the lines under it, the rows heading, the accident line and every message (including the no-number main lines, the reasons and the three "Headline:" forms), each taking numbers and returning the exact text in this document. The tests are the tables in "Exact popup text", row by row. The accuracy lines are read from a generated file (see the accuracy entry below), not typed in. A test fails if any string contains "victim-blaming", "hides", "bias", "only" or "just".

##### 31. `extension/src/popup/Summary.tsx`, `App.tsx`, `popup.css`, `App.test.tsx` (Modify)

*   **Type / Scope**: Popup.
*   **Proposed Changes**: Main line, lines under it, why-it-matters lines with the link, rows heading and rows, accident line, sentence list with tags and "Show in article", "A clearer way to write it", the no-number cases (no rows, no Toronto line), the plain messages for pages the tool cannot work on, "Try again" on "The tool couldn't start", "Technical details", and the collapsed "Researcher details" holding the rate, the Toronto line with figures read from `summary.reference`, the accuracy lines, the limits, the per-sentence code names, and the codebook link built from the manifest version. The old table with Toronto percentages per pattern is removed from the main view.

##### 32. `extension/src/content/highlighter.ts` and `highlighter.test.ts` (Modify)

*   **Type / Scope**: Cards.
*   **Proposed Changes**: Card buttons read "How this works" and "Close". Card text comes from the mark. One highlight style per row, each differing in more than colour.

##### 33. `extension/src/browser.ts`, `extension/src/labeler.ts` (Modify)

*   **Type / Scope**: Error mapping, v0.4.0.
*   **Proposed Changes**: Failures are turned into kinds, not strings: `restricted` (Chrome pages, the Web Store, other extensions' pages), `pdf`, `language` with the code, `no_text`, `page_changed`, `failed`. `copy.ts` maps each kind to its message; language codes map to names from a fixed list. `UnsupportedLanguage` keeps the code but no longer builds reader text.

##### 34. `extension/src/errorDetails.ts` and `errorDetails.test.ts` (Create)

*   **Type / Scope**: Technical details.
*   **Proposed Changes**: One function that turns a caught error into the four lines listed under "Technical details": type, location in the extension's code, versions, and the fixed no-address-no-text line. It keeps the message only when it matches one of the extension's own fixed messages. Tests: an error whose message contains the page address and a page sentence produces neither; a known fixed message is kept.

##### 35. `extension/vite.config.ts`, `extension/package.json`, `extension/package-lock.json`, `.github/workflows/ci.yml` (Modify)

*   **Type / Scope**: Build configuration and version.
*   **Proposed Changes**: The release check joins `npm test`; the non-blocking CI step is removed. The version becomes 0.4.0. The rules page is removed from the build inputs and the help page added.

##### 36. `data/eval/hitter_check/` (local, not committed) and `eval/reports/extension_rows.csv` (Create)

*   **Type / Scope**: Accuracy measurement for the researcher details.
*   **Proposed Changes**: A fresh random sample from every row, labeled by the extension's parser on the final stage 2 code, read by an annotator subagent that gets only the codebook text and the sentences. The report holds sentence IDs, row, and whether the row's statement was true: no sentence text. The sample is drawn fresh, after the stage 2 code is final, from in-scope sentences not in the test set, the dev set or `eval/excluded_ids.txt`. The accuracy lines in the popup and the help page are written from this file. Until it exists they stay undecided, and v0.4.0 cannot ship (C4).

##### 37. `extension/scripts/build-accuracy.mjs` and `extension/src/accuracy.json` (Create); `extension/src/releaseCheck.test.ts` (Modify)

*   **Type / Scope**: Build script, generated file, release check.
*   **Proposed Changes**: The script turns `eval/reports/extension_rows.csv` into `accuracy.json`: for each row, the number of sentences checked, the number where the row's statement was false, and the interval. `copy.ts` builds the accuracy lines from it, and each line says the sample was judged by an LLM annotator. The release check gains one assertion: it fails if the file is missing or any row has no figure.

##### 38. `extension/src/help/index.html`, `main.ts`, `help.css`, `help.test.ts` (Create); `extension/src/rules/` and `extension/scripts/build-rules.mjs` (Delete); `extension/package.json` (Modify)

*   **Type / Scope**: Bundled help page; removal of the bundled codebook page.
*   **Proposed Changes**: The "How this works" page described under "Stage 2, continued", written as reader copy, with the accuracy section built from `accuracy.json`. The rules page, its build script, its tests and the `build-rules` step in `prepare-pyodide`/`build` are removed, so the codebook is no longer in the package. A test checks that the page contains none of the banned words and that every external link is one of the two papers.

##### 39. `extension/src/background.ts`, `extension/src/browser.ts`, `extension/src/content/highlighter.ts` (Modify)

*   **Type / Scope**: Opening the help page.
*   **Proposed Changes**: The `cfl-open-rule` message becomes `cfl-open-help` and opens `src/help/index.html` with an optional section anchor. `openRules` in the `Browser` interface is renamed to match. The header button, the cards and the "What the studies found" link use it.

##### 40. `extension/src/popup/popup.css`, `extension/src/help/help.css`, `extension/src/content/highlighter.ts` (Modify)

*   **Type / Scope**: Accessibility pass.
*   **Proposed Changes**: Contrast of 4.5:1 for every text and highlight colour in light and dark mode; relative units so the popup works at 200%; visible focus outlines; the result region as a live region with the main line first; the card as a labelled dialog that takes focus, closes on Escape and returns focus; headings in order on the help page.

##### 41. `extension/e2e/a11y.spec.ts` (Create)

*   **Type / Scope**: Playwright.
*   **Proposed Changes**: Keyboard-only run through the popup, a card and the help page (open with Enter, close with Escape, focus returns). Screenshots of every state in light and dark mode and at 200%, written to a folder that is not committed.

##### 42. `PRIVACY.md` (Modify)

*   **Type / Scope**: Privacy policy, second v0.4.0 change.
*   **Proposed Changes**: A sentence on "Technical details": it is shown only to the reader, is never sent anywhere, and contains no page address or page text.

##### 43. `docs/store-listing.md` (Modify)

*   **Type / Scope**: Store listing text, v0.4.0 part.
*   **Proposed Changes**: The description of what the popup shows, in the new wording and direction. Any sentence that says the codebook is bundled is changed. Permission justifications are unchanged in v0.4.0. Reviewed against `chrome/docs_webstore_program-policies_listing-requirements.md`.

##### 44. `README.md`, `site/build.py`, `site/index.html`, `site/popup.png`, `extension/store-assets/screenshot-1280x800.png` (Modify)

*   **Type / Scope**: Install instructions and images (bug 16).
*   **Proposed Changes**: Store link first, zip second. Replace "counts the crash sentences that don't present a driver as the one who acted". Rebuild the site. Retake both images from the new popup.

##### 45. `docs/extension-newcomer-test.md` (Create)

*   **Type / Scope**: Test record.
*   **Proposed Changes**: The seven questions, the fixture article, the answers of three fresh readers for the old popup and three for the new, as written, and the five-minute script for the author to run with three people who do not study NLP or linguistics (C3). States that the readers were LLM subagents.

##### 46. `docs/development.md`, `docs/extension-redesign.md` (Modify)

*   **Type / Scope**: Developer docs.
*   **Proposed Changes**: `development.md`: the new commands (`release-check`, `e2e`, `check-manifest`), the path-filtered build workflow, and the example rule output with `hitter`. `extension-redesign.md`: a note at the top that this design supersedes its popup wording.

##### 47. `extension/e2e/min-version.md` (Create) and a manual run

*   **Type / Scope**: Minimum-version check (C6).
*   **Proposed Changes**: Steps to download the Chrome for Testing build of the minimum version and run the Playwright tests against the built extension with it. Run before v0.4.0 on 113 and before v0.5.0 on 116; the result goes in `PROGRESS.md`. If Playwright cannot drive that Chrome version, the fallback is to load the unpacked build by hand and label the fixture article. A failure raises the minimum and is reported to the author.

#### Stage 3: offscreen document, cancelling and the time limit (v0.5.0)

##### 48. `extension/manifest.config.ts` (Modify)

*   **Type / Scope**: Manifest.
*   **Proposed Changes**: Add `offscreen` to `permissions`. Raise `minimum_chrome_version` from "113" to "116". Update the comment that lists what each permission is for.

##### 49. `extension/src/offscreen/index.html` and `offscreen.ts` (Create)

*   **Type / Scope**: Offscreen document.
*   **Proposed Changes**: Listens for `cfl-run {jobId, page}` on `chrome.runtime`, starts the existing worker through `startLabeler()`, starts the 60-second timer, and replies with `cfl-result {jobId, labeled}` or `cfl-error {jobId, kind: "failed" | "timeout" | "language"}`. On timeout it terminates the worker. No other extension API is used here.

##### 50. `extension/src/background.ts` (Modify)

*   **Type / Scope**: Service worker.
*   **Proposed Changes**: Handle `cfl-label {tabId, url, page}`: write `job:{tabId}`, ensure the offscreen document (`runtime.getContexts`, then `offscreen.createDocument` with reason `WORKERS`), forward the job. Handle results and errors: check the job record against the tab's current state, save under `tab:{tabId}`, set the badge, highlight (best effort), then close the document and delete the record in a `finally`. The existing `tabs.onUpdated` and `tabs.onRemoved` listeners also cancel that tab's job. If `createDocument` throws, reply `cfl-fallback` so the popup labels itself.

##### 51. `extension/src/jobs.ts` and `jobs.test.ts` (Create)

*   **Type / Scope**: The job logic, separated from Chrome so it can be tested with a fake.
*   **Proposed Changes**: Pure functions for: accept a result only when the tab ID and URL match the record; cancel on navigation or close; a second job replaces the first. Tests cover each, including a result that arrives after the tab moved.

##### 52. `extension/src/browser.ts` and `extension/src/popup/App.tsx` (Modify)

*   **Type / Scope**: Popup, v0.5.0.
*   **Proposed Changes**: The popup sends the job and then waits on `chrome.storage.session` changes for its tab's saved result or error. It shows the working text for the route in use, and the fallback text when it labels itself. "Still working…" appears when 10 seconds have passed since the job's start time. The too-long message has a "Try again" button and "Technical details". The fallback route applies the same 10 and 60 seconds with its own timer. The stage 1 same-page check in the popup is removed for the offscreen route, where the service worker does it, and kept for the fallback route.

##### 53. `extension/vite.config.ts` (Modify)

*   **Type / Scope**: Build.
*   **Proposed Changes**: Add the offscreen page as a build input, as the rules page is today.

##### 54. `extension/e2e/lifecycle.spec.ts` (Create)

*   **Type / Scope**: Playwright.
*   **Proposed Changes**: Close the popup mid-run and assert the badge and saved result appear. Assert no `OFFSCREEN_DOCUMENT` context remains after success, after a forced failure and after a forced timeout. Navigate mid-run and assert no badge and no saved result on the new page.

##### 55. `extension/e2e/slow.spec.ts` (Create)

*   **Type / Scope**: Playwright measurement, not a pass/fail test.
*   **Proposed Changes**: Runs one first labeling, with a fresh browser profile, with Chrome's CPU throttling at 4 times on the page that runs the labeler, and prints the seconds taken. The number goes in `PROGRESS.md`. More than 30 seconds is reported to the author before the 60-second limit is kept (C5).

##### 56. `extension/scripts/check-manifest.mjs` (Modify)

*   **Type / Scope**: Build check.
*   **Proposed Changes**: Expected permissions gain `offscreen`; expected `minimum_chrome_version` becomes "116".

##### 57. Packed-build check (manual step, recorded in `PROGRESS.md`)

*   **Type / Scope**: Manual.
*   **Proposed Changes**: Pack the stage 3 build with Chrome's "Pack extension", install the `.crx` over the previous packed version, and record whether Chrome shows a permission prompt. **If it does, stop and ask the author.**

#### Stage 4: v0.5.0 text and checks

##### 58. `extension/e2e/a11y.spec.ts`, `extension/src/popup/popup.css` (Modify)

*   **Type / Scope**: Accessibility of the v0.5.0 states.
*   **Proposed Changes**: Keyboard, live-region, 200% and colour-mode checks for the background-working text, "Still working…" and the too-long message with its button.

##### 59. `PRIVACY.md` (Modify)

*   **Type / Scope**: Privacy policy, v0.5.0 part.
*   **Proposed Changes**: New "Last updated" date. The offscreen paragraph and the `offscreen` permission line from the brief. 

##### 60. `docs/store-listing.md` (Modify)

*   **Type / Scope**: Store listing text, v0.5.0 part.
*   **Proposed Changes**: The `offscreen` justification from the brief. The privacy tab notes stay the same (no data collected).

##### 61. `extension/src/help/index.html`, `extension/package.json`, `extension/package-lock.json` (Modify)

*   **Type / Scope**: Help page and version, v0.5.0.
*   **Proposed Changes**: The help page's privacy section says that labeling continues after the popup closes, in a hidden page of the extension that is closed when labeling ends. The version becomes 0.5.0.

#### Every stage

##### 62. `DECISIONS.md`, `PROGRESS.md` (Modify, in each stage)

*   **Type / Scope**: Decision log and progress.
*   **Proposed Changes**: Entries, in the existing table format, for: the display direction against D-106 and D-107; the reworded no-hitter row and both false-line figures (D2); the offscreen document and its limits (D3); the page and sentence checks and their measured recall cost; the near-miss filter; the text-reading rules; `minimum_chrome_version` 116; the two releases; the main line and "Headline:" line; the Toronto line; the 10 and 60 second limits; the unbundled codebook; "Technical details"; the CI path filter; the minimum version 113 for v0.4.0 with the run behind it; what moved into v0.4.0; the defaults listed under Open Questions. `PROGRESS.md` gets done, next and blockers after each stage.

##### 63. `docs/designs/extension-newcomer.md` (Create)

*   **Type / Scope**: This document.

### Verification Plan

*   **Compilation/Build**: `cd extension && npm run build` and `npm run check-manifest` (stage 1 onward).
*   **Unit Tests**: `pytest -m "not models"`; `cd extension && npm test`. Every bug fix has a test that was seen to fail first.
*   **Static Analysis & Linting**: `ruff check . && ruff format --check .`; `npx tsc --noEmit`.
*   **Release check**: `npm run release-check` fails before stage 2, and after it until the accuracy lines are filled, then passes. It is run locally on both trees. No tag is pushed to test the workflow step.
*   **E2E/Integration**: `npm run e2e` (bugs 6 to 8 in stage 1; keyboard and screenshots in stage 2; lifecycle in stage 3; the new states in stage 4). In CI it runs only when the extension or its bundled files change; the release workflow runs it on every tag.
*   **Measurements reported, not gated**:
    *   Made-up page set: misses and false alarms per page type (stage 1).
    *   Dev-set crash recall and precision with and without the sentence check (stage 1; baseline recall 0.958).
    *   False-line share per row on a fresh sample with the extension's parser, judged by an LLM annotator (stage 2). Required for v0.4.0.
    *   Seconds for a first run on a CPU slowed 4 times (stage 3).
*   **Minimum version**: the built extension run on Chrome 113 before v0.4.0 and on Chrome 116 before v0.5.0 (C6).
    *   Newcomer test, old and new popup (before and after stage 2).
*   **Test Coverage Requirement**: No percentage target. Each row of each table in "Exact popup text" is a test case.
*   **Never**: the test set (`eval/test_crash.csv`) is not used to choose any rule, selector, word list or threshold in this design.

--------------------------------------------------------------------------------

*Drafted with EGM*

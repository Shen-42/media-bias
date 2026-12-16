# Crash Framing Labels v0.5.0: labeling after the popup closes

*   **Author:** kevinchen
*   **Status:** Draft for v0.5.0. Not reviewed as a separate document and not approved for implementation
*   **Date:** 2026-12-15

This was stages 3 and 4 of [`extension-newcomer.md`](extension-newcomer.md), which now covers v0.4.0 only. It was split out on 2026-12-15 (author's decision) after two reviewers found it to be a second project. It holds the job protocol drafted in answer to the review, and the review findings that were not resolved. Terms, the popup text and the accessibility table are those of the v0.4.0 design. Saved Chrome docs are cited as `chrome/<file>` (local folder `scratch/egm/sources/chrome/`).

## Overview

In v0.4.0 the labeler runs in a Web Worker inside the popup. Chrome closes a popup when the reader focuses anything outside it (`chrome/docs_extensions_develop_ui_add-popup.md`), and the worker stops with it. The popup says "Keep this window open." A reader who clicks back on the article during the wait loses the run and waits again on the next click (bug 11).

v0.5.0 moves the labeler into an offscreen document, a hidden extension page that outlives the popup. It exists only between the click and the result. It also adds a time limit.

## The Problem

*   **Bug 11.** Closing the popup stops the labeler. The cost is one repeated wait (about 7 seconds on the author's machine), and only when the popup closes during labeling: the popup already shows a saved result again when reopened.
*   **No time limit.** If labeling hangs, the popup shows the working text with no end.

## Goals

*   **G1.** Labeling finishes after the popup closes. The badge shows the count, and the next click shows the saved result at once.
*   **G2.** The offscreen document is closed after success, failure, timeout and cancelling. A test confirms each.
*   **G3.** A result is saved only for the tab and address it was read from.
*   **G4.** After 10 seconds the popup says "Still working…". After 60 seconds labeling stops with a message and a "Try again" button.
*   **G5.** `PRIVACY.md`, the store listing and the help page describe the offscreen document in the same release.

## Non-Goals

*   No faster labeling. The document is closed after each job, so each page loads the runtime again.
*   No network requests, and no permission other than `offscreen`.
*   Everything the v0.4.0 design rules out.

## Limits set by the author for the `offscreen` permission

| Limit | Met by |
|---|---|
| Reason `WORKERS` | Step 3. `chrome/docs_extensions_reference_api_offscreen.md`, "Reason" |
| Created only after the reader clicks the icon | Step 1 is the only trigger |
| Closed when labeling finishes, fails or times out; tested | Steps 6 and 7; Playwright asserts no `OFFSCREEN_DOCUMENT` context after each |
| Only `chrome.runtime` works there, so the service worker saves the result and sets the badge | Steps 4 and 5. Same doc, "Concepts and usage" |
| Each result tied to its tab and address; cancel if the tab closes or navigates | Steps 2 and 5, "Cancelling" |
| `minimum_chrome_version` covers everything used | "116": `runtime.getContexts` needs 116 (`chrome/docs_extensions_reference_api_runtime.md`). `offscreen.hasDocument()` needs Chrome 150 and is not used |
| No permission warning, confirmed on Chrome's permission list and with a packed build | The list shows none for `offscreen` (`chrome/docs_extensions_reference_permissions-list.md`). **If the packed-build check shows a warning, work stops and the author is asked** |
| `PRIVACY.md` and the store justification updated | "Text" below |
| Fallback: label in the popup and show "Keep this window open." | "Fallback" |

## Technical Plan

```text
 +----------+  1 "label this" {tabId, url, page}  +------------------+
 |  popup   |------------------------------------>|  service worker  |
 |          |                                     |  - job record    |  3 create (WORKERS)
 |          |<--- 8 storage change ---------------|  - save result   |-------------+
 +----------+                                     |  - set badge     |             v
                                                  |  - close doc     |   +--------------------+
      the article tab <--- 6 mark words ----------|                  |<--| offscreen document |
                                                  +------------------+ 5 | Web Worker:        |
                                                                         | Pyodide, spaCy,    |
                                                                         | nlp/score.py       |
                                                                         +--------------------+
                                                                          4 label
```

### Job protocol (draft)

1.  The popup reads the page, as in v0.4.0, and does the language and page-kind checks itself. It sends the service worker `cfl-label {tabId, url, page}`.
2.  The service worker creates `jobId` (`crypto.randomUUID()`) and writes `job:{tabId}` to `chrome.storage.session`: `{jobId, url, startedAt}`. The page text is not stored. Every later message carries `jobId`.
3.  It makes sure one offscreen document exists. Create and close go through one promise chain, and `runtime.getContexts` is filtered by the offscreen page's address, as in the example in `chrome/docs_extensions_reference_api_offscreen.md`. `createDocument` uses reason `WORKERS` and the justification "Runs the bundled labeler in a Web Worker so labeling can finish if the popup closes."
4.  The offscreen document starts the worker, labels, and replies `cfl-result {jobId, labeled}` or `cfl-error {jobId, step, name}`. It starts a 60-second timer; when it fires, it stops the worker and reports step "timeout".
5.  The service worker drops any reply whose `jobId` is not the current record's. Otherwise it reads the tab's address (missing tab or missing address counts as changed). If it matches, it saves `tab:{tabId}` as `{url, labeled, highlights, marked: {found, total}}` or `{url, error: {step, name}}`, sets the badge and marks the words.
6.  In every case it closes the document and deletes the job record.
7.  *Dead document.* The popup treats a job older than 60 seconds as timed out. The service worker does the same whenever it handles a new job, a tab update or a tab removal, and closes the document. A dead document with the popup closed stays until the next such event.
8.  The popup watches `chrome.storage.session` for its tab's saved result or error. A popup opened onto a tab with a live job and the same address attaches to that job and sends nothing.

**Why the job record is in storage.** The record tells the service worker which tab and address a reply belongs to, if Chrome has stopped and restarted the service worker in between. *Not cited:* the saved Chrome docs do not cover service-worker shutdown; this needs a source before review.

**Cancelling.** Cancel means close the document. The listeners for a tab starting to load and a tab closing cancel that tab's job. Chrome allows one offscreen document per extension, so a click on a second tab cancels the first tab's job. The first tab gets `{error: {step: "stopped"}}`, and its popup reads: "We stopped before finishing. Click the icon again on the page you want."

**Fallback.** If `createDocument` throws, the popup labels in its own worker and shows "Keep this window open.", with the same 10 and 60 second limits on its own timer.

**Files.** `extension/src/offscreen/index.html` and `offscreen.ts` (new); `extension/src/jobs.ts` and `jobs.test.ts` (new: the accept, cancel and replace rules as pure functions); `background.ts`; `browser.ts` (the service worker reuses `chromeBrowser.save`, `setBadge` and `highlight`); `labeler.ts` (`Labeler` gains `stop()`); `popup/main.tsx` (no labeler is started when the popup opens; one is started only on the fallback route); `popup/App.tsx`; `vite.config.ts` (the offscreen page as a build input); `manifest.config.ts` and `scripts/check-manifest.mjs` (`offscreen`, "116"); `e2e/lifecycle.spec.ts`.

### Popup text added

| State | Text |
|---|---|
| Working, offscreen document in use | "Reading this page… You can close this window. The result will appear on the toolbar icon." |
| Working for more than 10 seconds | "Still working…" under the line above |
| Stopped at 60 seconds | "This took too long, so we stopped." with "Try again" and "Technical details" |
| Cancelled by a click on another tab | "We stopped before finishing. Click the icon again on the page you want." |
| Fallback route | "Reading this page… Keep this window open." |

Each new state is checked against the v0.4.0 standards table: announced by the live region, usable by keyboard, readable at 200% and in both colour modes.

### Text

`PRIVACY.md`:

- Under "What happens to that text", add: "When you click the button, the article text is passed inside the extension to a hidden extension page (an offscreen document), which labels it and is closed when labeling ends. The text stays on your computer."
- Under "Permissions", add: "`offscreen`: lets the labeler keep running in a hidden extension page if you close the popup, so the result is not lost. The page is created only after you click the button and is closed when labeling finishes, fails or times out. It cannot read any website."
- Rewrite the sentence about the background worker to say what it does in v0.5.0: it passes the text to the offscreen document, saves the result and sets the badge.

`docs/store-listing.md`, permission justification:

> **offscreen**: Labeling takes several seconds, and Chrome closes the popup, with any work inside it, when it loses focus. The extension creates one offscreen document, reason WORKERS, only after the user clicks its toolbar button, to run the bundled labeler (Python compiled to WebAssembly, in a Web Worker) until the result is ready. The document is closed when labeling finishes, fails or times out. It receives only the text of the article the user asked to label, and makes no network requests.

The help page's privacy section replaces "Labeling stops if you close the tool's window." with a sentence saying that labeling continues in a hidden page of the extension, which is closed when labeling ends.

## Conditions

*   **C1.** Work stops if a packed build shows a permission warning for `offscreen`. The check: pack v0.4.0 and the v0.5.0 build with the same key, install the first, then the second, and record whether Chrome disables the extension and asks the reader to accept new permissions.
*   **C2.** A first run is measured on a slowed CPU (4 times). If it takes more than 30 seconds, the author is told before the 60-second limit is kept.
*   **C3.** The built extension is run on Chrome 116. That run has not been done; the download of Chrome 116 failed during drafting.
*   **C4.** From v0.5.0, users on Chrome older than 116 cannot install, and existing users on older Chrome stop getting updates without being told (`chrome/docs_extensions_reference_manifest_minimum-chrome-version.md`). This is the second such cut after v0.4.0's 113.

## Open questions from the review

These were raised on the combined design and are not resolved.

1.  **Is this worth a permission?** Bug 11 costs one repeated wait. The popup also closes whenever the reader clicks in the article to see which words were marked, which is the thing the tool asks them to do, and the offscreen document does not help with that. A side panel stays open in both cases.
2.  **Side panel.** It was set aside because it needs the `sidePanel` permission and changes how the tool opens. The offscreen route also needs a permission. Neither permission has a warning in Chrome's list. The two should be compared on equal terms, with evidence from v0.4.0 readers.
3.  **Running the labeler in the service worker.** Not tested. To check: whether an extension service worker can start a dedicated Worker, whether Pyodide loads under a service worker's import rules, and whether Chrome stops an idle service worker during a 7 to 60 second job.
4.  **The fallback route** is a second code path with no known case where `createDocument` fails on Chrome 116 or later. The author's limits ask for it. A reviewer recommends dropping it.
5.  **A job queue** would let two tabs finish instead of the second cancelling the first. It adds per-job timers and restarts for a reader who clicks on two tabs within a few seconds. The draft rewords the message instead.
6.  **Keeping the document open briefly** after a job would make the next page faster. It breaks the limit that the document exists only while labeling.
7.  **CPU throttling may not reach the worker.** Chrome's throttling is set per target, and a worker is its own target. The measurement must attach to the worker and first time a fixed loop inside it with and without throttling. If throttling has no effect, the number is not a slow-machine measurement and the author is told.
8.  **Shorten the wait or survive it?** No stage makes labeling faster. If time from click to understanding is the real goal, a faster start should be weighed against surviving the popup closing.
9.  **Forced failure and timeout in tests.** The test build needs hooks for them (`?fail=`, `?stall=`), compiled out of a release build as in the v0.4.0 design.

## Verification (draft)

*   `jobs.test.ts`: a reply is accepted only when the job ID, tab and address match; navigation and tab close cancel; a second job replaces the first.
*   `e2e/lifecycle.spec.ts`: close the popup mid-run and see the badge and the saved result; no `OFFSCREEN_DOCUMENT` context after success, a forced failure, a forced timeout and a cancel; navigate mid-run and see no badge and no saved result on the new page.
*   `e2e/slow.spec.ts`: the measurement in C2. A number, not a pass or fail.
*   The packed-build check (C1) and the Chrome 116 run (C3), by hand, recorded in `PROGRESS.md`.

--------------------------------------------------------------------------------

*Drafted with EGM*

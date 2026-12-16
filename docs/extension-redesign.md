# Extension UI audit and redesign plan

Status: approved by the author and built, 2026-11-28 (D-107). The icon was left unchanged in this pass at the author's request, then redrawn later the same day, also at their request: one line of text with the amber underline the extension draws (`extension/scripts/make_icons.py`). Results of the live check are in DECISIONS.md D-107.

Superseded in part, 2026-12-16: the popup wording, the rows, the cards and the bundled rules page described here were replaced in v0.4.0 by `docs/designs/extension-newcomer.md` (D-120 to D-124). The layout rules, the badge limits and the permission choices below still hold.

## Sources

The Interface Design guide (lab.interface-design.co.uk, "The ultimate guide to browser extensions design") returned HTTP 403, so this audit uses Chrome's official guidance instead, as the task allows:

- Chrome Web Store best practices: developer.chrome.com/docs/webstore/best-practices
- Extension UI, popups, options pages: developer.chrome.com/docs/extensions/develop/ui (and `add-popup`, `options-page`)
- Action API: developer.chrome.com/docs/extensions/reference/api/action
- Accessibility: developer.chrome.com/docs/extensions/how-to/ui/a11y
- Permission warnings: developer.chrome.com/docs/extensions/mv3/permission_warnings

Hard limits from those pages: popup size 25×25 to 800×600 px; badge text "four or fewer characters"; per-tab badge text resets only when the tab closes (not on navigation); toolbar icons are 16 DIP and must not be animated; `activeTab` shows no permission warning. The pages give no guidance on dark mode or in-page highlight styling.

## Audit of v0.2.0 plus the new counts

Screenshot of the current popup on a four-sentence article: 440 × 1,380 px of content.

**Popup size and layout**

1. The popup is 420 px wide and grows with the article. Chrome caps it at 600 px tall, so on a four-sentence article two thirds of the content sits below the fold, and the summary pushes the sentences down further.
2. A four-line intro paragraph appears on every open, above the button.
3. The summary repeats five lines for the body and again for the headline, each with a reference rate in parentheses. For a one-sentence headline the breakdown repeats the headline count.
4. Sentence tags show raw codebook keys ("driver_reference: vehicle", "vru_as_actor: false"). Labels with value `false` add noise.
5. Suggestions are full-width yellow blocks, the most visible thing in the popup. CLAUDE.md requires suggestions to be kept apart from measured results; here they outweigh the results.
6. The popup closes on any click outside it (Chrome behaviour), and the result is lost. Reopening means labeling again (4–5 s).

**Toolbar icon and badge**

7. The icon is three horizontal bars. At 16 px it reads as a generic "menu" icon and says nothing about crashes or text.
8. No badge. A user learns nothing until they open the popup and wait for the model.
9. The tooltip ("Label crash sentences") is fine but never changes after labeling.

**Onboarding**

10. No first-run guidance beyond the intro paragraph. The 4–5 s model load on first use is explained only in that paragraph.
11. On a page with no crash sentences, the user still waits for the model before seeing "No crash-describing sentences found."

**Permissions**

12. `activeTab` and `scripting` only, with no install warning. This is already the recommended setup and should stay. The redesign adds a background service worker and `storage`, neither of which shows a warning.

**In-page highlights**

13. None. The user cannot see where a labeled sentence is in the article, which makes the labels hard to check against the text.

**Settings**

14. No options page. Nothing in the extension needs a setting, so this is correct. The redesign adds no options page (see plan).

**Accessibility**

15. Evidence is only in `title` tooltips. These need a mouse hover, are not reachable by keyboard, and are read inconsistently by screen readers.
16. No `aria-live` region: the loading state and results are not announced.
17. Only one heading (`h1`); the body, headline and sentence sections have no heading structure.
18. Contrast passes WCAG AA in both themes (muted text #5f6368 on white is about 6:1; #a0a4a8 on #202124 about 7:1). The yellow suggestion box is the weakest pairing in dark mode and should be rechecked.

**Light and dark mode**

19. The popup follows `prefers-color-scheme`. That works and stays.
20. In-page highlights will sit on the article's own colours, which do not follow the system theme. They need a style that reads on both light and dark pages.

## Redesign

### Badge and tooltip

- After labeling, the badge shows the body count `k/n` for that tab (`chrome.action.setBadgeText({tabId})`), for example `3/4`. When n > 9 it shows `k/n` only if it fits in four characters, otherwise `k` alone, with the full count in the tooltip.
- Neutral grey background (#5f6368, white text) for every value. No red-to-green scale: colour by value would be a grade.
- The tooltip changes to the full sentence, which screen readers also read: "3 of 4 crash sentences do not present a driver as the one who acted. Click for details."
- No crash sentences: no badge, tooltip "No crash sentences found on this page."
- A small background service worker clears the badge and tooltip when the tab starts loading a new page (`tabs.onUpdated`, status `loading`; this event needs no `tabs` permission). Without this, the badge would stay on the next page (the Action API resets it only when the tab closes).

### Popup

```
┌──────────────────────────────────────────────┐
│ Crash framing labels               [?]       │
│ ─────────────────────────────────────────── │
│ 3 of 4 body crash sentences                  │
│ do not present a driver as the one who acted │
│ 75% (95% interval 30–95%) · Toronto: 87%     │
│                                              │
│  2  name no one as acting          Tor. 39%  │
│  2  name the vehicle, not a driver Tor. 58%  │
│  0  present the cyclist/ped. as actor  1%    │
│  1  "accident" (counted separately)    1%    │
│                                              │
│ Headline: 1 of 1 · Toronto: 94%              │
│ 1 quoted sentence not counted                │
│ ─────────────────────────────────────────── │
│ Sentences (5)                      [Clear ✕] │
│ ▸ A cyclist was struck near Spadina…  [Show] │
│     No one named as acting · passive         │
│ ▸ A car hit a cyclist on Bloor.       [Show] │
│     Vehicle named, not the driver            │
│ ...                                          │
│ ─────────────────────────────────────────── │
│ Runs in your browser; text is never sent.    │
│ How this works · Labeler accuracy            │
└──────────────────────────────────────────────┘
```

- Width 400 px, height capped at 600 px. The summary stays at the top; only the sentence list scrolls.
- The page is labeled when the popup opens, so there is no "Label this page" button. While the model loads, the summary area shows "Loading the language model (first time takes a few seconds)…" in an `aria-live` region.
- The result is saved per tab in `chrome.storage.session` (cleared when the browser closes, never written to disk), so reopening the popup shows it at once.
- Each sentence row shows only the patterns it matches, in plain words. Expanding the row (`<details>`) shows the rule evidence as visible text, the codebook value, and a link to the rule. Suggested rewrites sit inside the expanded row under "Suggestion (Road Collision Reporting Guidelines), not a measured result", collapsed by default.
- "Show" scrolls the article to the sentence and flashes its highlight. This is also the keyboard route to in-page highlights.
- `[?]` opens the bundled rules page (below). The footer links to the same page's sections on method and accuracy.
- First run: a two-line note above the summary ("Labels how crash sentences are worded, with the rule behind each label. No score or grade.") with a dismiss button; dismissal is stored in `chrome.storage.local`.

### In-page highlights

- Injected on popup open through `chrome.scripting` (the existing `activeTab` grant). No declared content script, so no access to sites the user hasn't clicked on.
- Uses the CSS Custom Highlight API (`CSS.highlights`) on text ranges. The article's DOM is not changed, so page scripts and layout are not affected, and clearing is one call.
- What gets highlighted is the phrase the rule matched, not the whole sentence: the impact verb for "no agent" ("was struck"), the vehicle noun for "vehicle named" ("car"), the subject for "pedestrian or cyclist as actor", and the word "accident". Quoted sentences get a thin grey underline only.
- Style: each pattern gets a different underline style (solid, dashed, dotted, double) plus a light translucent background. Underline style carries the difference, so it does not depend on colour alone and reads on light and dark pages.
- Clicking a highlighted phrase opens a small card (in a shadow root, so page CSS can't break it) with the pattern in plain words, the rule evidence, and "Read the rule", which opens the bundled rules page at that label's section. Esc or a click elsewhere closes it.
- "Clear" in the popup removes all highlights. Highlights also go away on reload.

### Bundled rules page

- An extension page (`rules.html`) built from `codebook.md` §2.1–2.5 and §4.9 at build time, plus `docs/scoring.md`'s uncertainty section and the parser accuracy from `eval/reports/extension_parser.csv`.
- Bundled rather than linked to GitHub, so the extension still makes no network requests, which keeps `PRIVACY.md` true and works offline.

### Pipeline change needed

`nlp/score.py` adds character spans for the matched phrase of each pattern (start and end within the sentence), taken from the tokens the rules already find (impact verb or collision noun, vehicle noun, subject, "accident"). No rule changes. Unit tests cover one positive and one negative sentence per span type.

### Not included

- No options page: there is nothing to configure.
- No automatic labeling on page load: that would need a content script on every site and a broad permission warning.
- No new icon artwork in this pass; I'd replace the three bars with a simple mark (a speech-bubble outline with an underline), generated by the existing `scripts/make_icons.py`, and confirm it with you before the store resubmission. Say if you want it in this pass.

## Checking it

- vitest for the popup, badge text and tooltip, storage restore, and the highlight-range finder (with jsdom ranges).
- pytest for the new spans.
- Playwright in Chromium with the built extension, on 3 real Toronto crash articles (one each from CityNews, CTV News and Global News). Live pages first; if they won't load from this network, the same articles' saved HTML from `data/` served on localhost (local only, never committed). Playwright cannot click the toolbar icon, so the `activeTab` grant is replaced in a test-only build by a `localhost` host permission; the shipped manifest is unchanged.
- Screenshots in light and dark mode; keyboard-only pass through the popup; contrast check on every text and badge colour.
- README, `PRIVACY.md` (storage use) and `docs/store-listing.md` updated at the end.

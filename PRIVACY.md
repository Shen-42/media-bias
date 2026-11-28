# Privacy policy: Crash Framing Labels extension

Last updated: 2026-11-28

Crash Framing Labels does not collect, send, sell or share any data. It has no server, no accounts, no analytics, no cookies and no tracking. Everything it does happens inside your browser.

## What the extension reads

The extension reads nothing until you click its toolbar button. When you do, it reads these things from the tab you are viewing:

- the headline (the page's first `<h1>`, or the page title if there is none)
- the visible text of the article (the page's `<article>` or `<main>` element, or the whole page if neither exists)
- the page's language code (for example `en`)
- the page address, only to tell whether a saved result (below) belongs to the page you are on

It does not read form fields, passwords, browsing history, other tabs or anything on pages where you did not click the button.

## What happens to that text

The extension labels the text on your computer. It includes the project's rule-based labeler and a small English language model (spaCy's `en_core_web_sm`), which run inside the extension through WebAssembly. The text is never sent over the network. The extension makes no network requests at all.

## What the extension stores

- The labels for the page, with its address, in Chrome's session storage (`chrome.storage.session`). This is kept in memory only, is never written to disk, and is deleted when the tab goes to another page, when the tab closes, or when you quit Chrome. It lets the popup show the result again without relabeling.
- One setting in `chrome.storage.local`: that you dismissed the first-run note. Nothing else.

## What the extension changes on the page

It marks the labeled phrases with highlights (the browser's CSS Custom Highlight API) and shows a small card when you click one. It does not change the page's text or send anything. Highlights disappear when you click **Clear highlights** or reload the page.

## Permissions

- `activeTab`: lets the extension read the tab you are on, only after you click its toolbar button.
- `scripting`: runs the small functions that copy the headline and article text from that tab and mark the labeled phrases.
- `storage`: keeps the result in session memory and the first-run setting, as described above.

The extension's background worker only clears the toolbar badge and the saved result when a tab goes to a new page, and opens the extension's own rules page when you ask for it.

The extension has no access to any website until you click its button.

## Chrome Web Store Limited Use

The use of information received from the extension follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Page text is used only to compute the labels shown to you, on your device.

## Changes and contact

Changes to this policy will be committed to this file, with a new date at the top. Questions: open an issue at <https://github.com/Shen-42/media-bias/issues>.

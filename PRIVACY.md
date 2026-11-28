# Privacy policy: Crash Framing Labels extension

Last updated: 2026-11-28

Crash Framing Labels does not collect, send, store, sell or share any data. It has no server, no accounts, no analytics, no cookies and no tracking. Everything it does happens inside your browser.

## What the extension reads

The extension reads nothing until you click **Label this page** in its popup. When you click it, the extension reads three things from the tab you are viewing:

- the headline (the page's first `<h1>`, or the page title if there is none)
- the visible text of the article (the page's `<article>` or `<main>` element, or the whole page if neither exists)
- the page's language code (for example `en`)

It does not read the page address, form fields, passwords, browsing history, other tabs or anything on pages where you did not click the button.

## What happens to that text

The extension labels the text on your computer. It includes the project's rule-based labeler and a small English language model (spaCy's `en_core_web_sm`), which run inside the extension through WebAssembly. The text is never sent over the network. The extension makes no network requests at all.

## What the extension stores

Nothing. It keeps no data in the browser between uses. The labels are shown in the popup and are gone when you close it.

## Permissions

- `activeTab`: lets the extension read the tab you are on, only after you click its toolbar button.
- `scripting`: runs the small function that copies the headline and article text from that tab.

The extension has no access to any website until you click its button.

## Chrome Web Store Limited Use

The use of information received from the extension follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Page text is used only to compute the labels shown to you, on your device.

## Changes and contact

Changes to this policy will be committed to this file, with a new date at the top. Questions: open an issue at <https://github.com/Shen-42/media-bias/issues>.

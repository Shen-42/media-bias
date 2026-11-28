# Privacy policy: Crash Framing Labels extension

Last updated: 2026-11-28

Crash Framing Labels does not collect, store, sell or share personal data. It has no accounts, no analytics, no cookies and no tracking.

## What the extension reads

The extension reads nothing until you click **Label this page** in its popup. When you click it, the extension reads three things from the tab you are viewing:

- the headline (the page's first `<h1>`, or the page title if there is none)
- the visible text of the article (the page's `<article>` or `<main>` element, or the whole page if neither exists)
- the page's language code (for example `en` or `fr`)

It does not read the page address, form fields, passwords, browsing history, other tabs or anything on pages where you did not click the button.

## Where the text goes

The extension sends the headline, text and language code over HTTPS to the project's scoring server, which runs on [Hugging Face Spaces](https://huggingface.co/spaces). The server runs the project's rule-based labeler on the text in memory and sends back the labels. It does not write the text to disk, log it or keep it after the response is sent. The server code is public: [`app/score_server.py`](app/score_server.py).

Hugging Face hosts the server and may record standard connection data, such as IP addresses and request times, under the [Hugging Face privacy policy](https://huggingface.co/privacy). The project does not receive or use that data.

## What the extension stores

Nothing. It keeps no data in the browser between uses. The labels are shown in the popup and are gone when you close it.

## Permissions

- `activeTab`: lets the extension read the tab you are on, only after you click its toolbar button.
- `scripting`: runs the small function that copies the headline and article text from that tab.

The extension has no access to any website until you click its button.

## Chrome Web Store Limited Use

The use of information received from the extension follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Page text is used only to compute the labels shown to you.

## Changes and contact

Changes to this policy will be committed to this file, with a new date at the top. Questions: open an issue at <https://github.com/Shen-42/media-bias/issues>.

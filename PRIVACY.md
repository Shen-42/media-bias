# Privacy policy: Crash Framing Labels extension

Last updated: 2026-12-30

Crash Framing Labels does not collect, send, sell or share any data. It has no server, no accounts, no analytics, no cookies and no tracking. Everything it does happens inside your browser.

## What the extension reads

The extension reads nothing until you click its toolbar button. When you do, it reads these things from the tab you are viewing:

- the article text. Among the page's `<article>` and `<main>` elements, it takes the one with the most paragraph text, then the innermost one inside it that still holds at least 70% of that text. If the page has neither element, it uses the whole page. If those elements have no paragraphs, it compares all their visible text. If the element it chose has fewer than 200 characters of visible text, it looks again, counting all visible text and not only paragraphs, here and in the rules below. If it still finds too little, it uses the whole page, unless the element it chose first has some text and an `<h1>`. It does not look again if that element has a paragraph and the paragraphs in the rest of the page hold fewer than 200 characters.
- the headline: the `<h1>` inside that text; if there is none, the nearest `<h1>` before it; if there is none, the page's `og:title`; if there is none, the page title with the site name removed
- the page's language code (for example `en`) and whether the page is a PDF
- the page address, only to tell whether the tab still shows the page that was read and whether a saved result (below) belongs to it

Inside the article text it leaves out:

- form fields and editable boxes: `textarea`, `input`, `select`, `button` and anything marked `contenteditable`
- `aside`, `nav` and `footer` elements, and comment sections, related-story lists and newsletter boxes, which it recognises by a word in the element's `id`, `class` or label, but not in a class that starts with `tag-` or `category-`, which names a story's topic. An element that holds most of the page's paragraph text is never left out
- text the page hides with its styles (`display: none`, `visibility: hidden`, zero opacity)

Text that a page hides only by clipping it (a "visually hidden" class) may be read. To find the article, the extension looks at element names, ids, classes and labels. It does not keep them.

It does not read passwords, browsing history, other tabs or anything on pages where you did not click the button.

## What happens to that text

The extension labels the text on your computer. It includes the project's rule-based labeler and a small English language model (spaCy's `en_core_web_sm`), which run inside the extension through WebAssembly. The text is never sent over the network. The extension makes no network requests at all.

Version 0.4.2 and later keep the labeler loaded in memory after you close the popup, so the next page does not wait for it to load again. It unloads after 10 minutes without use, when you close the popup while a page is being labeled, or when you quit Chrome. Until then its memory can still hold words from the pages it labeled. They are never written to disk, and the labeler reads no page unless you click the button.

## When something goes wrong

If the extension fails, it shows a message with a control called "Technical details". It lists the kind of error, the step that failed, and the versions of the extension and of Chrome. It is shown only to you and is never sent anywhere. It contains no page address and no page text.

## What the extension stores

- The labels for the page, with its address, in Chrome's session storage (`chrome.storage.session`). This is kept in memory only, is never written to disk, and is deleted when the tab goes to another page (including when a page changes its address without loading) or loads again, when the tab closes, or when you quit Chrome. A link to another part of the same page does not delete it. It lets the popup show the result again without relabeling.
- Nothing else. Versions before 0.4.0 kept one setting in `chrome.storage.local`: that you dismissed a first-run note. Version 0.4.0 has no such note and does not read or write that setting.

## What the extension changes on the page

It marks the labeled phrases with highlights (the browser's CSS Custom Highlight API) and shows a small card when you click one. It does not change the page's text or send anything. Highlights disappear when you turn off the **Highlights** switch in the popup or reload the page.

## Permissions

- `activeTab`: lets the extension read the tab you are on, only after you click its toolbar button.
- `offscreen` (version 0.4.2 and later): opens a hidden, empty page of the extension that keeps the labeler loaded between pages, as described above.
- `scripting`: runs the small script that copies the headline and article text from that tab and marks the labeled phrases.
- `storage`: keeps the result in session memory, as described above.

The extension's background worker only clears the toolbar badge and the saved result when a tab goes to a new page. In a tab with a saved result, it checks the address and whether the extension's own script is still in the page, to tell whether you have left. It reads no page text. The popup's **About** button opens the extension's own About page, which is part of the package.

The extension has no access to any website until you click its button.

## Chrome Web Store Limited Use

The use of information received from the extension follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Page text is used only to compute the labels shown to you, on your device.

## Changes and contact

Changes to this policy will be committed to this file, with a new date at the top. Questions: open an issue at <https://github.com/Shen-42/media-bias/issues>.

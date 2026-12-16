# Chrome Web Store listing (draft)

Text to paste into the Chrome Web Store developer dashboard. Upload the zip from the GitHub Release (`media-bias-extension-vX.Y.Z.zip`).

## Name

Crash Framing Labels

## Short description (132 characters max)

Counts how many sentences in a pedestrian or cyclist crash story show a driver doing the hitting, and marks the words behind each.

## Category

Tools (alternative: News & Weather)

## Detailed description

Crash Framing Labels shows how a news article words a traffic crash involving someone walking or cycling.

Open an article and click the toolbar button. The tool counts how many of the story's crash sentences, the headline included, show a driver doing the hitting. It lists every crash sentence with a tag that says how it is worded: a vehicle shown hitting, a person not called a driver, the pedestrian or cyclist shown as acting, or no word found for who or what did the hitting. It marks the words behind each tag in the article. Click a sentence for a plain explanation.

It gives counts, not a score or grade. It does not say who was at fault, and it does not say an outlet or reporter is biased.

The tool can miss things. It uses a small language model, and its measured error rates are on its About page. An LLM annotator, not a human, judged them.

Private by design: everything runs inside the extension. Page text never leaves your computer and the extension makes no network requests. It does nothing on a page until you click it. Labeling takes several seconds; keep the window open while it works.

English pages only. The rules come from a study of Toronto crash coverage. Source code, method and results: https://github.com/Shen-42/media-bias

## Single purpose

Shows grammatical framing labels and counts, with their evidence, for the crash-describing sentences on the news article the user is viewing.

## Permission justifications

**activeTab**: The extension needs to read the article you are viewing when you click its toolbar button. activeTab gives access to that one tab only, only after the click, and only until you leave the page. The extension has no standing access to any site.

**scripting**: Used after a click to run short functions in the current tab that copy the headline, the article text and the page language, and that highlight the labeled phrases. Without it the extension cannot read the article.

**storage**: Keeps the labels for the current tab in `chrome.storage.session` (memory only, deleted when the tab navigates or closes) so reopening the popup does not relabel. Nothing else is stored.

**Host permissions**: None requested.

**Remote code**: No. All code is in the package: the JavaScript, and a WebAssembly build of Python (Pyodide) with spaCy, its English model and the project's labeler as bundled files. The manifest's `'wasm-unsafe-eval'` content security policy lets that bundled WebAssembly run. The extension makes no network requests.

## Privacy practices tab

- Data collected: none. The extension reads page text only to label it on the device and sends nothing, so leave every category unchecked.
- Certify: not sold to third parties; not used or transferred for purposes unrelated to the single purpose; not used to determine creditworthiness or for lending.
- Privacy policy URL: the published `PRIVACY.md` (for example `https://github.com/Shen-42/media-bias/blob/main/PRIVACY.md`, or its GitHub Pages copy).

## Images to prepare

- Store icon: `extension/public/icons/icon-128.png`
- Screenshot (1280×800): `extension/store-assets/screenshot-1280x800.png`, the extension's real output on a made-up example page: the article with its marked words and a card, next to the popup. Put together on 2026-12-16 from two screenshots of the v0.4.0 test run (`extension/e2e/screenshots/page-card.light.png` and `popup-report.light.png`), and again that evening after the popup was simplified (D-138).
- Small promo tile (440×280): `extension/store-assets/promo-tile-440x280.png`

# Chrome Web Store listing (draft)

Text to paste into the Chrome Web Store developer dashboard. Upload the zip from the GitHub Release (`media-bias-extension-vX.Y.Z.zip`).

## Name

Crash Framing Labels

## Short description (132 characters max)

Labels how news sentences describe crashes involving pedestrians and cyclists, with the grammar evidence behind each label.

## Category

Tools (alternative: News & Weather)

## Detailed description

Crash Framing Labels shows how a news article describes a traffic crash involving a pedestrian or cyclist, one sentence at a time.

Open an article and click the extension's toolbar button. The popup counts the crash sentences that do not present a driver as the one who acted, shows each pattern next to its rate in Toronto crash reports, and puts the count on the toolbar badge. The labeled phrases are highlighted in the article; click one to see the rule behind it. Each crash sentence gets labels such as:

- voice: whether the sentence is active ("a driver hit a cyclist"), passive with an agent ("a cyclist was hit by a driver"), passive without one ("a cyclist was hit"), intransitive or a noun phrase ("a crash")
- driver reference: whether the sentence names a person driving, only a vehicle, or no one
- focus: who the grammatical subject is
- whether the person walking or cycling is presented as the actor
- whether the word "accident" is used

Expand a sentence to see the rule and the words that produced each label. Quoted sentences are marked and not counted, because a source's words are not the reporter's. For sentences outside quotation marks, the popup shows suggestions based on the Road Collision Reporting Guidelines. They are marked as suggestions, not measured results.

The extension gives counts, not an article score or grade. It uses the same rules as the Media Bias & Framing Detector study of Toronto crash coverage, with a smaller language model so it fits in the browser. English pages only.

Private by design: the labeler and its language model run inside the extension. Page text never leaves your computer and the extension makes no network requests. The result is kept in session memory only until you leave the page. It does nothing on pages where you do not click it. The first label after opening the popup takes a few seconds while the model loads.

Source code, method and results: https://github.com/Shen-42/media-bias

## Single purpose

Shows grammatical framing labels and counts, with their evidence, for the crash-describing sentences on the news article the user is viewing.

## Permission justifications

**activeTab**: The extension needs to read the article you are viewing when you click its toolbar button. activeTab gives access to that one tab only, only after the click, and only until you leave the page. The extension has no standing access to any site.

**scripting**: Used after a click to run short functions in the current tab that copy the headline, the article text and the page language, and that highlight the labeled phrases. Without it the extension cannot read the article.

**storage**: Keeps the labels for the current tab in `chrome.storage.session` (memory only, deleted when the tab navigates or closes) so reopening the popup does not relabel, and stores one setting: that the first-run note was dismissed.

**Host permissions**: None requested.

**Remote code**: No. All code is in the package: the JavaScript, and a WebAssembly build of Python (Pyodide) with spaCy, its English model and the project's labeler as bundled files. The manifest's `'wasm-unsafe-eval'` content security policy lets that bundled WebAssembly run. The extension makes no network requests.

## Privacy practices tab

- Data collected: none. The extension reads page text only to label it on the device and sends nothing, so leave every category unchecked.
- Certify: not sold to third parties; not used or transferred for purposes unrelated to the single purpose; not used to determine creditworthiness or for lending.
- Privacy policy URL: the published `PRIVACY.md` (for example `https://github.com/Shen-42/media-bias/blob/main/PRIVACY.md`, or its GitHub Pages copy).

## Images to prepare

- Store icon: `extension/public/icons/icon-128.png`
- Screenshot (1280×800): `extension/store-assets/screenshot-1280x800.png`, the extension's real output on a constructed example page. It shows the v0.2.0 popup and needs to be redone for the redesigned popup and highlights before the next submission.
- Small promo tile (440×280): `extension/store-assets/promo-tile-440x280.png`

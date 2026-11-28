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

Open an article, click the extension's toolbar button, then click "Label this page". The popup lists each sentence that describes a crash, with labels such as:

- voice: whether the sentence is active ("a driver hit a cyclist"), passive with an agent ("a cyclist was hit by a driver"), passive without one ("a cyclist was hit"), intransitive or a noun phrase ("a crash")
- driver reference: whether the sentence names a person driving, only a vehicle, or no one
- focus: who the grammatical subject is
- whether the person walking or cycling is presented as the actor
- whether the word "accident" is used

Hover a label to see the rule and the words that produced it. Quoted sentences are marked, because a source's words are not the reporter's. For sentences outside quotation marks, the popup shows suggestions based on the Road Collision Reporting Guidelines. They are marked as suggestions, not measured results.

The extension gives no article score or grade. It uses the same rule-based labeler as the Media Bias & Framing Detector study of Toronto crash coverage. English and French pages are supported.

How it works: when you click the button, the page's headline and article text are sent to the project's scoring server, which labels them in memory and keeps nothing. The extension does nothing on pages where you do not click it.

Source code, method and results: https://github.com/Shen-42/media-bias

## Single purpose

Shows grammatical framing labels, with their evidence, for the crash-describing sentences on the news article the user is viewing.

## Permission justifications

**activeTab**: The extension needs to read the article you are viewing when you click its toolbar button. activeTab gives access to that one tab only, only after the click, and only until you leave the page. The extension has no standing access to any site.

**scripting**: Used once per click to run a short function in the current tab that copies the headline, the article text and the page language. Without it the extension cannot read the article.

**Host permissions**: None requested. The scoring server allows requests from the extension through standard cross-origin headers.

**Remote code**: No. All JavaScript is bundled in the package. The extension sends text to the scoring server and receives JSON labels; it never loads or runs code from the network.

## Privacy practices tab

- Data collected: check **Website content** (the headline and article text are sent to the scoring server to compute the labels). No other category applies.
- Certify: not sold to third parties; not used or transferred for purposes unrelated to the single purpose; not used to determine creditworthiness or for lending.
- Privacy policy URL: the published `PRIVACY.md` (for example `https://github.com/Shen-42/media-bias/blob/main/PRIVACY.md`, or its GitHub Pages copy).

## Images to prepare

- Store icon: `extension/public/icons/icon-128.png`
- At least one screenshot, 1280×800 or 640×400: the popup on a news article

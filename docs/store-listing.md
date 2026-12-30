# Chrome Web Store listing checklist

For Crash Framing Labels v0.4.3. The sections follow the tabs of the Chrome Web Store developer dashboard, in order. Each field has the text to paste or the file to upload.

The images come from one script. Rerun it for each version, then look at every image before uploading:

```
cd extension
node scripts/make-icons.mjs   # only after a change to logo/*.svg
E2E=1 npx vite build --outDir dist-e2e && node scripts/store-assets.mjs
```

## 1. Package

- [ ] Upload `media-bias-extension-v0.4.3.zip` from the GitHub Release.
- [ ] Check that the dashboard shows the name, short description and version below. It reads them from the zip's manifest, so they cannot be typed here.

### Name

Crash Framing Labels

### Short description (132 characters max)

Counts how many sentences in a pedestrian or cyclist crash story show a driver doing the hitting, and marks the words behind each.

The release check compares this line with `extension/package.json`. Change both together.

## 2. Store listing

- [ ] Description
- [ ] Category
- [ ] Language
- [ ] Store icon
- [ ] Screenshots, in order 1 to 5
- [ ] Small promo tile
- [ ] Marquee promo tile
- [ ] Homepage URL
- [ ] Support URL
- [ ] Leave empty: global promo video, official URL, mature content

### Description

```
See how a news story words a crash involving someone walking or cycling. Open the article, click the icon, and Crash Framing Labels counts how many crash sentences show a driver doing the hitting.

WHAT IT DOES
• Lists each crash sentence, including the headline
• Tags how it is worded, such as "Vehicle shown hitting" or "Driver shown hitting"
• Marks the words behind each tag in the article
• Explains each tag in plain language and suggests clearer wording where it can

PRIVATE
• Everything runs in your browser. Page text is never sent anywhere
• It reads a page only when you click the icon

GOOD TO KNOW
• It counts wording. It doesn't say who was at fault or whether a story is biased
• It makes mistakes. Measured error rates, judged by an LLM and not a human, are on the About page
• English pages only. The first page takes several seconds, so keep the popup open. Pages after it are faster

Based on a study of Toronto crash coverage: https://shen-42.github.io/media-bias/
```

### Category

News & Weather

The extension does something only on news articles, and the people who would want it are news readers. Tools is the store's catch-all category and says nothing about what the extension is for.

### Language

English

### Store icon

`extension/public/icons/icon-128.png` (128×128 PNG: the logo at 112×112 with 8 px of transparent padding on each side). It is the same file as the icon in the zip.

### Global promo video

Leave empty. The dashboard does not require a video.

### Screenshots

Upload in this order. Each is a 1280×800 PNG with no alpha channel. They show the real v0.4.1 interface on a made-up article. The popup looks the same in v0.4.2.

1. `extension/store-assets/screenshot-1-popup-1280x800.png`: the popup over a short story. Caption: "See how a crash story is worded".
2. `extension/store-assets/screenshot-2-sentence-1280x800.png`: one sentence open, with its explanation and suggested wording. Caption: "Each tag explained, with a suggested wording".
3. `extension/store-assets/screenshot-3-card-1280x800.png`: a marked phrase in the article with its card open. Caption: "Click marked words to see why".
4. `extension/store-assets/screenshot-4-tags-1280x800.png`: a longer story with four kinds of tag. Caption: "Different wording, different tags".
5. `extension/store-assets/screenshot-5-dark-1280x800.png`: the same story on a dark page with Chrome in dark mode. Caption: "Works in dark mode too".

### Small promo tile

`extension/store-assets/promo-tile-440x280.png` (440×280 PNG)

### Marquee promo tile

`extension/store-assets/marquee-1400x560.png` (1400×560 PNG)

### Official URL

Leave empty. The dropdown lists only sites verified in Google Search Console.

### Homepage URL

https://shen-42.github.io/media-bias/

### Support URL

https://github.com/Shen-42/media-bias/issues

### Mature content

No.

## 3. Privacy

- [ ] Single purpose
- [ ] One justification for each of the four permissions
- [ ] Remote code: "No, I am not using remote code"
- [ ] Data usage: no boxes ticked; all three certifications ticked
- [ ] Privacy policy URL

### Single purpose

Labels how each crash sentence in the news article you are viewing is worded, and counts how many show a driver doing the hitting.

### Permission justifications

The v0.4.3 manifest asks for `activeTab`, `offscreen`, `scripting` and `storage`. `offscreen` is new since v0.4.1. The manifest has no host permissions and no content scripts.

**activeTab**: The extension reads the article you are viewing when you click its toolbar icon. activeTab gives access to that one tab, only after the click, and only until the tab goes to another page. The extension has no standing access to any site.

**offscreen**: Keeps the bundled labeler (Python and a small language model, in WebAssembly) loaded in a worker after the popup closes. Loading takes several seconds and labeling a page a fraction of a second, so without it every page waits for the load. The offscreen page has no content and reads nothing. It closes after 10 minutes without use, or when the popup closes while a page is being labeled.

**scripting**: Used after the click to run the extension's own script in the current tab. The script copies the headline, the article text and the page language, marks the labeled phrases, and shows a small card when a marked phrase is clicked. Without it the extension cannot read or mark the article.

**storage**: Keeps the labels for the current tab in `chrome.storage.session` (memory only, never written to disk), so reopening the popup does not relabel the page. They are deleted when the tab goes to another page or closes, or when Chrome quits. Nothing else is stored.

**Host permissions**: None requested. If the dashboard shows a host permission field, the wrong build was uploaded.

### Remote code

Select "No, I am not using remote code". If the dashboard asks about the content security policy:

All code is in the package: the JavaScript, and a WebAssembly build of Python (Pyodide) with spaCy, its small English model and the project's labeler as bundled files. The manifest's `'wasm-unsafe-eval'` content security policy lets that bundled WebAssembly run. The extension makes no network requests.

### Data usage

- Data collected: none. Leave every category unticked. The extension reads page text only to label it in the browser and sends nothing.
- Tick all three certifications: data is not sold to third parties; not used or transferred for purposes unrelated to the single purpose; not used to determine creditworthiness or for lending.

### Privacy policy URL

https://github.com/Shen-42/media-bias/blob/main/PRIVACY.md

## 4. Distribution

- [ ] Payments: free of charge
- [ ] Visibility: Public
- [ ] Regions: All regions

## 5. Test instructions

- [ ] Optional. The extension needs no account. This text tells the reviewer what to expect:

```
No login or setup. Open an English news article about a crash involving a pedestrian or cyclist and click the toolbar icon. Labeling takes several seconds the first time; keep the popup open. On a page with no such crash the popup says so.
```

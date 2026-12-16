// Makes every Chrome Web Store image into store-assets/: five screenshots, the small promo
// tile, the marquee and the padded store icon. Rerun it for each version:
//   E2E=1 npx vite build --outDir dist-e2e && node scripts/store-assets.mjs
//
// The screenshots show the real extension. The test build (dist-e2e/) is loaded into
// Chromium, it labels a made-up article served from this script, and the popup, the marks
// and the card are captured as Chrome draws them. The article, its outlet and its places
// are invented: no real outlet, reporter or person. Only the layout around the captures
// (the caption, where the popup sits) is drawn here.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { chromium } from "@playwright/test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist-e2e");
const out = join(root, "store-assets");
if (!existsSync(join(dist, "manifest.json"))) {
  throw new Error("dist-e2e/ is missing. Build it first: E2E=1 npx vite build --outDir dist-e2e");
}
mkdirSync(out, { recursive: true });

const ICON = `data:image/png;base64,${readFileSync(join(root, "public", "icons", "icon-128.png")).toString("base64")}`;
// the icon's own colours (scripts/make_icons.py)
const BLACK = "#1d1d1f";
const AMBER = "#f5a623";
const SANS = "system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";

// --- the made-up articles -----------------------------------------------------------------

const SHORT = {
  section: "Local news",
  headline: "Cyclist struck by pickup truck on Alder Street",
  date: "Monday, 9:40 p.m.",
  body: [
    "A cyclist was struck by a pickup truck on Alder Street on Monday evening, Calder Point police say.",
    "The cyclist, a woman in her 30s, was taken to hospital with serious injuries.",
    "Police say the driver of the pickup truck hit the cyclist while turning right onto Quarry Road.",
    "Alder Street was closed between Quarry Road and Mill Lane for about three hours.",
  ],
};

const LONG = {
  section: "Local news",
  headline: "Pedestrian seriously hurt after being hit at Mill Lane",
  date: "Thursday, 11:15 a.m.",
  body: [
    "A pedestrian was hit by an SUV at the Mill Lane crossing on Thursday morning, Calder Point police say.",
    "The man, in his 60s, was taken to hospital with serious injuries.",
    "Police say the driver of the SUV struck the man while turning left from Quarry Road.",
    "A cyclist collided with a delivery van there in March.",
    "A cyclist was hurt in an accident with a truck at the same corner in June.",
    "“The car hit him before he reached the curb,” a witness said.",
    "The city plans to review the signal timing at the crossing this spring.",
  ],
};

// One article page. `width` is the text column and `pad` the left margin, in CSS px.
function articleHtml(a, { width, pad, dark = false, size = 15 }) {
  const c = dark
    ? { bg: "#16181c", fg: "#e6e6e6", muted: "#9aa0a6", rule: "#33373d" }
    : { bg: "#ffffff", fg: "#1a1a1a", muted: "#5f6368", rule: "#d9d9d9" };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${a.headline} | Calder Point Courier</title>
<!-- Made-up text for the store screenshots. Not from any news site. -->
<style>
  html { background: ${c.bg}; }
  body { margin: 0; padding: 0 ${pad}px; color: ${c.fg}; font: ${size}px/1.5 Georgia, 'Times New Roman', serif; }
  .col { width: ${width}px; }
  .site { font: 700 ${size * 0.95}px/1 Georgia, serif; letter-spacing: .01em; padding: ${size * 0.6}px 0; margin: 0 0 ${size * 0.8}px; border-top: 3px solid ${c.fg}; border-bottom: 1px solid ${c.rule}; }
  .kicker, .date { font: ${size * 0.72}px/1.3 ${SANS}; color: ${c.muted}; margin: 0; }
  .kicker { text-transform: uppercase; letter-spacing: .06em; font-weight: 600; }
  h1 { font-size: ${size * 1.6}px; line-height: 1.18; margin: ${size * 0.25}px 0 ${size * 0.4}px; }
  article p { margin: 0 0 ${size * 0.7}px; }
  .date { margin-bottom: ${size * 0.8}px; }
</style>
</head>
<body>
<div class="col">
  <header><p class="site">Calder Point Courier</p></header>
  <main>
    <p class="kicker">${a.section}</p>
    <article>
      <h1>${a.headline}</h1>
      <p class="date">${a.date}</p>
      ${a.body.map((p) => `<p>${p}</p>`).join("\n      ")}
    </article>
  </main>
</div>
</body>
</html>`;
}

// --- the browser with the extension ---------------------------------------------------------

const pages = new Map(); // served path -> html
const server = createServer((req, res) => {
  const html = pages.get((req.url ?? "").split(/[?#]/)[0]);
  if (!html) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}`;

// Runs `fn` in a Chromium that has the extension, drawing `scale` device pixels per CSS
// pixel, so the interface is captured larger without being resampled.
async function withExtension(scale, mode, fn) {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    deviceScaleFactor: scale,
    colorScheme: mode,
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    const extension = new URL(worker.url()).host;
    const ext = await context.newPage();
    await ext.goto(`chrome-extension://${extension}/manifest.json`);
    return await fn({ context, extension, ext });
  } finally {
    await context.close();
  }
}

// Opens an article in a tab of `view` CSS px and the popup on it, and waits for the result
// and the marks. The popup is a page of the size Chrome gives a popup: 400 x 600 at most.
async function label({ context, extension, ext }, name, html, view) {
  pages.set(`/${name}.html`, html);
  const page = await context.newPage();
  await page.setViewportSize(view);
  await page.goto(`${base}/${name}.html`);
  const id = await ext.evaluate(async (url) => (await chrome.tabs.query({})).find((t) => t.url === url).id, page.url());
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 400, height: 600 });
  await popup.goto(`chrome-extension://${extension}/src/popup/index.html?tab=${id}`);
  await popup.locator(".big").waitFor({ timeout: 120_000 });
  await page.waitForFunction(() => [...CSS.highlights.keys()].some((k) => k.startsWith("cfl-")));
  // what the labeler said, so a rerun on a new version shows any change
  const rows = await popup.locator(".list li").evaluateAll((lis) =>
    lis.map((li) => `${li.querySelector(".text").textContent} => ${[...li.querySelectorAll(".tag")].map((t) => t.textContent).join(", ")}`),
  );
  console.log(`\n${name}: ${await popup.locator(".big").textContent()}\n  ${rows.join("\n  ")}`);
  return { page, popup };
}

const row = (popup, text) => popup.locator(".list li").filter({ hasText: text }).locator("button.row");

// Opens the sentence that holds `text` in the popup's list, or closes it if it is open.
async function toggle(popup, text) {
  await row(popup, text).click();
}

// The popup as Chrome shows it: its content, no taller than 600 CSS px.
const shootPopup = (popup) => popup.locator(".app").screenshot();

// The article tab, back at the top, after the scroll and flash from a click in the list.
async function shootPage(page) {
  await page.bringToFront();
  await page.waitForTimeout(1800);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(200);
  return page.screenshot();
}

// Clicks the marked words that read `words` in the article, which opens their card.
async function openCard(page, words) {
  await page.bringToFront();
  const at = await page.evaluate((w) => {
    const ranges = [...CSS.highlights.entries()].filter(([k]) => k.startsWith("cfl-")).flatMap(([, h]) => [...h]);
    const box = ranges.find((r) => r.toString() === w)?.getClientRects()[0];
    return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
  }, words);
  if (!at) throw new Error(`no marked words "${words}" in the article`);
  await page.mouse.click(at.x, at.y);
  await page.locator("#cfl-card").waitFor();
  await page.mouse.move(0, 0);
}

// --- drawing --------------------------------------------------------------------------------

const draw = await chromium.launch();

const uri = (png) => `data:image/png;base64,${png.toString("base64")}`;

// Fails on a file the store would refuse or show wrongly: wrong size, or (for everything
// but the icon) an alpha channel.
function check(file, width, height, alpha) {
  const png = readFileSync(join(out, file));
  const w = png.readUInt32BE(16);
  const h = png.readUInt32BE(20);
  const hasAlpha = png[25] === 6 || png[25] === 4;
  if (w !== width || h !== height) throw new Error(`${file} is ${w}x${h}, expected ${width}x${height}`);
  if (hasAlpha !== alpha) throw new Error(`${file} ${hasAlpha ? "has" : "lacks"} an alpha channel`);
  console.log(`${file}: ${w}x${h} PNG, ${hasAlpha ? "with alpha" : "no alpha"}`);
}

// Renders `html` at `width` x `height` and saves it as a PNG with no alpha channel
// (JPEG at full quality decoded back would blur; Chromium writes opaque pages as RGB).
async function save(file, width, height, html, { transparent = false } = {}) {
  const page = await draw.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden}</style>${html}`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  writeFileSync(join(out, file), await page.screenshot({ omitBackground: transparent }));
  await page.close();
  check(file, width, height, transparent);
}

const pngSize = (png) => ({ w: png.readUInt32BE(16), h: png.readUInt32BE(20) });

// One 1280 x 800 screenshot: the page colour edge to edge, the caption on it at the top
// left, the article capture under the caption, and the popup capture (if any) on the right.
// Positions are in image pixels. Nothing is scaled: each capture is placed at its own size.
async function screenshot(file, { caption, dark = false, article, popup }) {
  const bg = dark ? "#16181c" : "#ffffff";
  const fg = dark ? "#f1f3f4" : BLACK;
  const words = caption.trim().split(/\s+/).length;
  if (words > 8) throw new Error(`caption "${caption}" has ${words} words; the limit is 8`);
  const a = pngSize(article.png);
  const p = popup && pngSize(popup.png);
  await save(
    file,
    1280,
    800,
    `<style>
      body { background: ${bg}; position: relative; }
      .cap { position: absolute; left: ${LEFT}px; top: 30px; width: ${article.captionWidth ?? 520}px; display: flex; gap: 18px; align-items: center; font: 700 38px/1.15 ${SANS}; letter-spacing: -.01em; color: ${fg}; }
      .cap img { width: 56px; height: 56px; flex: none; ${dark ? "outline: 1.5px solid #5f6368; outline-offset: -1px; border-radius: 13px;" : ""} }
      .art { position: absolute; left: 0; top: ${article.top}px; }
      .pop { position: absolute; left: ${popup?.left}px; top: ${popup?.top}px; border-radius: 10px; box-shadow: 0 0 0 1px ${dark ? "#5f6368" : "rgba(0,0,0,.16)"}, 0 12px 44px rgba(0,0,0,${dark ? 0.6 : 0.3}); }
    </style>
    <img class="art" src="${uri(article.png)}" width="${a.w}" height="${a.h}">
    ${popup ? `<img class="pop" src="${uri(popup.png)}" width="${p.w}" height="${p.h}">` : ""}
    <div class="cap"><img src="${ICON}" alt=""><span>${caption}</span></div>`,
  );
}

// --- the screenshots ------------------------------------------------------------------------

const TOP = 136; // where the article capture starts, under the caption
const LEFT = 40; // the left edge of the caption and of the article's text

// 1 and 2: the short story at 1.6x. The popup is 640 px wide and the article has the rest.
await withExtension(1.6, "light", async (b) => {
  const view = { width: 385, height: (800 - TOP) / 1.6 };
  const { page, popup } = await label(b, "short", articleHtml(SHORT, { width: 337, pad: LEFT / 1.6 }), view);
  // 1: the list as it is with every sentence closed
  await toggle(popup, SHORT.headline);
  await screenshot("screenshot-1-popup-1280x800.png", {
    caption: "See how a crash story is worded",
    article: { png: await shootPage(page), top: TOP },
    popup: { png: await shootPopup(popup), left: 616, top: 40 },
  });
  // 2: one sentence open, with its explanation and the suggested wording
  await toggle(popup, SHORT.body[0]);
  await popup.locator(".sugg").waitFor();
  await screenshot("screenshot-2-sentence-1280x800.png", {
    caption: "Each tag explained, with a suggested wording",
    article: { png: await shootPage(page), top: TOP },
    popup: { png: await shootPopup(popup), left: 616, top: 40 },
  });
});

// 3: the article alone at 2x, with the card of one marked phrase open.
await withExtension(2, "light", async (b) => {
  const top = 112; // a one-line caption
  const view = { width: 640, height: (800 - top) / 2 };
  const { page, popup } = await label(b, "card", articleHtml(SHORT, { width: 560, pad: LEFT / 2 }), view);
  await popup.close();
  await openCard(page, "a pickup truck");
  await screenshot("screenshot-3-card-1280x800.png", {
    caption: "Click marked words to see why",
    article: { png: await page.screenshot(), top, captionWidth: 900 },
  });
});

// 4 and 5: the longer story, on a light page and on a dark one with Chrome in dark mode.
for (const [file, mode, caption] of [
  ["screenshot-4-tags-1280x800.png", "light", "Different wording, different tags"],
  ["screenshot-5-dark-1280x800.png", "dark", "Works in dark mode too"],
]) {
  await withExtension(1.6, mode, async (b) => {
    const dark = mode === "dark";
    const view = { width: 385, height: (800 - TOP) / 1.6 };
    const { page, popup } = await label(b, `long-${mode}`, articleHtml(LONG, { width: 337, pad: LEFT / 1.6, dark }), view);
    await toggle(popup, LONG.headline);
    await screenshot(file, {
      caption,
      dark,
      article: { png: await shootPage(page), top: TOP },
      popup: { png: await shootPopup(popup), left: 616, top: 24 },
    });
  });
}

// --- promo images and the store icon --------------------------------------------------------

// Small promo tile: amber edge to edge, the icon, the name and five words.
await save(
  "promo-tile-440x280.png",
  440,
  280,
  `<style>
    body { background: ${AMBER}; color: ${BLACK}; font-family: ${SANS}; display: flex; flex-direction: column; justify-content: center; padding: 0 34px; box-sizing: border-box; }
    img { width: 76px; height: 76px; margin-bottom: 20px; }
    b { font-size: 37px; line-height: 1.05; letter-spacing: -.02em; white-space: nowrap; }
    span { font-size: 23px; font-weight: 600; margin-top: 10px; }
  </style>
  <img src="${ICON}" alt=""><b>Crash Framing Labels</b><span>How crash stories are worded</span>`,
);

// Marquee: the same amber, and the icon's idea at full size: a sentence in white on
// near-black with amber under the words the extension would mark.
await save(
  "marquee-1400x560.png",
  1400,
  560,
  `<style>
    body { background: ${AMBER}; color: ${BLACK}; font-family: ${SANS}; position: relative; }
    .l { position: absolute; left: 80px; top: 0; bottom: 0; width: 470px; display: flex; flex-direction: column; justify-content: center; }
    .l img { width: 104px; height: 104px; margin-bottom: 30px; }
    .l b { font-size: 68px; line-height: 1.02; letter-spacing: -.025em; }
    .l span { font-size: 31px; font-weight: 600; margin-top: 22px; }
    .r { position: absolute; left: 610px; top: 80px; bottom: 80px; right: -60px; background: ${BLACK}; border-radius: 56px; color: #fff; display: flex; flex-direction: column; justify-content: center; padding: 0 130px 0 72px; box-sizing: border-box; }
    .r p { margin: 0; font: 62px/1.42 Georgia, 'Times New Roman', serif; }
    .r u { text-decoration: underline dashed ${AMBER} 6px; text-underline-offset: .2em; text-decoration-skip-ink: none; background: rgba(245,166,35,.24); }
    .r i { align-self: flex-start; margin-top: 40px; font: 600 28px/1 ${SANS}; background: ${AMBER}; color: ${BLACK}; border-radius: 10px; padding: 13px 18px; }
  </style>
  <div class="l"><img src="${ICON}" alt=""><b>Crash Framing Labels</b><span>How crash stories are worded</span></div>
  <div class="r"><p>A cyclist was struck by <u>a pickup truck</u>.</p><i>Vehicle shown hitting</i></div>`,
);

// Store icon: the packaged 128 px artwork drawn at 96 x 96 with 16 px of clear space on
// each side, as the store's image guide asks. public/icons/ is read, never written.
await save(
  "store-icon-128.png",
  128,
  128,
  `<style>img { position: absolute; left: 16px; top: 16px; width: 96px; height: 96px; }</style><img src="${ICON}" alt="">`,
  { transparent: true },
);
{
  // the padding really is clear: the corner pixel's alpha is 0
  const png = readFileSync(join(out, "store-icon-128.png"));
  const chunks = [];
  for (let at = 8; at < png.length; ) {
    const size = png.readUInt32BE(at);
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") chunks.push(png.subarray(at + 8, at + 8 + size));
    at += 12 + size;
  }
  // row 0 starts with its filter byte; a clear first pixel is four zero bytes under any filter
  const first = inflateSync(Buffer.concat(chunks)).subarray(1, 5);
  if (first.some((v) => v)) throw new Error("store-icon-128.png has no transparent padding");
}

await draw.close();
server.close();

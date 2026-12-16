// Exports the extension's icons from the SVG drawings in logo/ into public/icons/, and
// writes logo/toolbar-check.png: the 16 px icon on three toolbar colours, with and without
// the badge, to look at before a release.
//   node scripts/make-icons.mjs
//
// 16 and 32 px have their own drawings on their own pixel grids. 48 px is the master drawing
// edge to edge. 128 px is the master at 112 px with 8 px of clear space on each side: the
// store's image guide asks for padding, and gives 112 px for shapes that do not fill a square.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const uri = (file, type = "image/svg+xml") => `data:${type};base64,${readFileSync(join(root, file)).toString("base64")}`;

// size -> [drawing, size it is drawn at inside the canvas]
const ICONS = { 16: ["logo-16.svg", 16], 32: ["logo-32.svg", 32], 48: ["logo.svg", 48], 128: ["logo.svg", 112] };

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
const css = "<!doctype html><meta charset='utf-8'><style>html,body{margin:0}</style>";

for (const [size, [file, drawn]] of Object.entries(ICONS)) {
  const n = Number(size);
  const pad = (n - drawn) / 2;
  await page.setViewportSize({ width: n, height: n });
  await page.setContent(`${css}<img src="${uri(`logo/${file}`)}" width="${drawn}" height="${drawn}" style="display:block;margin:${pad}px">`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  writeFileSync(join(root, "public", "icons", `icon-${n}.png`), await page.screenshot({ omitBackground: true }));
}

// The toolbar check. Each icon sits in a 28 px toolbar button; the badge is the extension's
// own (grey #5f6368, white text). The second row is the same pixels enlarged eight times.
const icon = uri("public/icons/icon-16.png", "image/png");
const BARS = [["Chrome light", "#ffffff", "#5f6368"], ["Chrome dark", "#35363a", "#e8eaed"], ["Dark teal", "#2b3a42", "#e8eaed"]];
const button = (badge) => `<span class="btn"><img src="${icon}" width="16" height="16">${badge ? "<b>0/2</b>" : ""}</span>`;
await page.setViewportSize({ width: 960, height: 330 });
await page.setContent(`${css}<style>
  body{display:flex;font:12px/1.3 system-ui,sans-serif}
  .bar{flex:1;height:330px;box-sizing:border-box;padding:14px 20px}
  .row{display:flex;align-items:center;gap:20px;margin-top:14px}
  .btn{position:relative;display:inline-flex;width:28px;height:28px;align-items:center;justify-content:center}
  .btn img{image-rendering:pixelated}
  .btn b{position:absolute;right:-3px;bottom:0;font:700 9px/12px system-ui,sans-serif;color:#fff;background:#5f6368;border-radius:2px;padding:0 2px}
  .big{gap:56px;margin:124px 0 0 50px} .big .btn{transform:scale(4);transform-origin:center}
</style>${BARS.map(([name, bg, fg]) => `<div class="bar" style="background:${bg};color:${fg}"><div>${name} ${bg}</div>
  <div class="row">${button(false)}${button(true)}<span>actual size</span></div>
  <div class="row big">${button(false)}${button(true)}</div></div>`).join("")}`);
await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
writeFileSync(join(root, "logo", "toolbar-check.png"), await page.screenshot());

await browser.close();
console.log("wrote public/icons/icon-{16,32,48,128}.png and logo/toolbar-check.png");

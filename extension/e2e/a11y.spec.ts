import { readFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { closeTabs, launch, unloadLabeler } from "./ext";
import { type BrowserContext, type Page, expect, test } from "@playwright/test";

// The popup, the cards and the About page in a real browser: every state in light and dark
// mode, at 200% text size, with the keyboard alone, and the 400 x 600 layout. Every
// screenshot goes to e2e/screenshots/ as <name>.<light|dark>.png.
const here = dirname(fileURLToPath(import.meta.url));
const shots = join(here, "screenshots");
const MODES = ["light", "dark"] as const;
type Mode = (typeof MODES)[number];

// the smallest PDF a viewer opens: one empty page
const PDF = "%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";

let server: Server;
let base: string;
let context: BrowserContext;
let ext: Page;
let extension: string;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const name = (req.url ?? "/").split(/[?#]/)[0].replace(/^\/+/, "");
    if (name === "doc.pdf") {
      res.writeHead(200, { "content-type": "application/pdf" }).end(PDF);
    } else if (/^[a-z0-9-]+\.html$/.test(name)) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(readFileSync(join(here, "fixtures", name)));
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  ({ context, extension, ext } = await launch());
});

test.afterEach(() => closeTabs(context, ext));

test.afterAll(async () => {
  await context?.close();
  server?.close();
});

async function tabId(page: Page): Promise<number> {
  return ext.evaluate(async (url) => (await chrome.tabs.query({})).find((t) => t.url === url)!.id!, page.url());
}

async function openPopup(id: number, query = "", size = { width: 400, height: 600 }): Promise<Page> {
  const popup = await context.newPage();
  await popup.setViewportSize(size);
  await popup.goto(`chrome-extension://${extension}/src/popup/index.html?tab=${id}${query}`);
  return popup;
}

// Opens a fixture and the popup on it, and waits until the popup has finished.
async function label(fixture: string, query = ""): Promise<{ page: Page; popup: Page; id: number }> {
  const page = await context.newPage();
  await page.goto(`${base}/${fixture}`);
  const id = await tabId(page);
  const popup = await openPopup(id, query);
  await expect(popup.locator(".app")).toBeVisible();
  await expect(popup.getByText(/^Reading this page…/)).toHaveCount(0);
  return { page, popup, id };
}

// One screenshot in each mode. The popup is shot as Chrome shows it: 400 x 600 at most.
async function shoot(page: Page, name: string, opts: { fullPage?: boolean } = {}) {
  for (const mode of MODES) {
    await page.emulateMedia({ colorScheme: mode });
    await page.screenshot({ path: join(shots, `${name}.${mode}.png`), ...opts });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

function cardText(id: number): Promise<{ title: string; body: string; clearer: string[]; advice: string | null }[]> {
  return ext.evaluate(async (tab) => {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: tab },
      func: () => (globalThis as unknown as { __cfl: { cardText(): unknown } }).__cfl.cardText(),
    });
    return r.result as { title: string; body: string; clearer: string[]; advice: string | null }[];
  }, id);
}

// The middle of every marked range on the page.
const markPoints = (page: Page) =>
  page.evaluate(() =>
    [...CSS.highlights.entries()]
      .filter(([k]) => k.startsWith("cfl-") && k !== "cfl-flash")
      .flatMap(([, h]) => [...h] as Range[])
      .map((r) => {
        const box = r.getClientRects()[0];
        return { x: box.left + Math.min(box.width / 2, 8), y: box.top + box.height / 2 };
      }),
  );

// Nothing is cut off: no element is wider than the popup, and none hides overflowing text.
const clipped = (popup: Page) =>
  popup.evaluate(() => {
    const out: string[] = [];
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push("page scrolls sideways");
    for (const el of document.querySelectorAll<HTMLElement>(".app *")) {
      const style = getComputedStyle(el);
      if (style.overflowX !== "visible" && el.scrollWidth > el.clientWidth + 1) out.push(`${el.tagName}.${el.className}`);
      if (style.textOverflow === "ellipsis" || style.webkitLineClamp !== "none") out.push(`cut: ${el.className}`);
    }
    return out;
  });

const TAIL = "a driver doing the hitting.";
const rows = (popup: Page) => popup.locator(".list > ol > li");

// The tool's own text as shown: everything but the article's sentences and the opened
// explanation, one entry per piece of text.
const ownText = (popup: Page) =>
  popup.evaluate(() => {
    const app = document.querySelector(".app")!.cloneNode(true) as HTMLElement;
    for (const el of app.querySelectorAll("style, .text, .detail, [aria-hidden]")) el.remove();
    const walker = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
    const out: string[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent?.trim()) out.push(n.textContent.trim());
    return out;
  });

// The three limits of the simplified popup, measured in the built popup on a story with a
// headline and one crash sentence.
test("limits: a two-sentence story has at most 35 words of the tool's own text, fits 400px and says nothing twice", async () => {
  const { popup, id } = await label("two.html");
  const main = `Neither of the 2 crash sentences shows ${TAIL}`;
  await expect(popup.locator(".status p").first()).toHaveText(main);
  await expect(rows(popup)).toHaveCount(2);
  // the count matches the list, the badge and the tooltip
  expect(await ext.evaluate((tab) => chrome.action.getBadgeText({ tabId: tab }), id)).toBe("0/2");
  expect(await ext.evaluate((tab) => chrome.action.getTitle({ tabId: tab }), id)).toBe(main);

  // 1. words: the first sentence is open, and its explanation is not the tool's own first-view text
  await expect(rows(popup).first().locator("button.row")).toHaveAttribute("aria-expanded", "true");
  const own = await ownText(popup);
  const words = own.join(" ").split(/\s+/).length;
  expect(own).toEqual(["Crash Framing Labels", "Highlights", "About", main, "Headline", "Vehicle shown hitting", "Vehicle shown hitting"]);
  expect(words).toBeLessThanOrEqual(35);

  // 2. height: Chrome sizes a popup to its content, so the content's height is the popup's
  const height = await popup.evaluate(() => document.querySelector(".app")!.scrollHeight);
  expect(height).toBeLessThanOrEqual(400);
  await popup.setViewportSize({ width: 400, height: 400 });
  const scrolls = await popup.evaluate(() =>
    [document.documentElement, document.querySelector(".app")!, document.querySelector(".list")!].some((e) => e.scrollHeight > e.clientHeight),
  );
  expect(scrolls).toBe(false);
  await expect(rows(popup).last()).toBeInViewport({ ratio: 1 });

  // 3. no fact twice, apart from the sentence tags
  const tags = await popup.locator(".tag").allInnerTexts();
  const lines = own.filter((l) => !tags.includes(l));
  expect(new Set(lines).size).toBe(lines.length);
  expect(lines.join(" | ").match(/driver doing the hitting/g)).toHaveLength(1);
  expect(await popup.locator(".detail").innerText()).not.toMatch(/crash sentence/);
  console.log(`MEASURED two-sentence story: ${words} words of the tool's own text, ${height}px high`);
  await shoot(popup, "popup-two-sentences");
});

test("layout: with eight sentences the header and the main line stay put and the list scrolls", async () => {
  const { popup } = await label("eight.html");
  await expect(popup.locator(".big")).toHaveText(`2 of 8 crash sentences show ${TAIL}`);
  await expect(rows(popup)).toHaveCount(8);
  await expect(rows(popup).first().locator(".text")).toBeInViewport({ ratio: 1 });
  expect(await popup.locator(".list").evaluate((e) => e.scrollTop)).toBe(0);
  await shoot(popup, "popup-eight-sentences");
  await popup.locator(".list").evaluate((e) => e.scrollTo(0, e.scrollHeight));
  await expect(popup.locator(".big")).toBeInViewport();
  await expect(popup.getByRole("button", { name: "About", exact: true })).toBeInViewport();
  await expect(rows(popup).last()).toBeInViewport();
});

test("report: one count, a tag on every sentence, the uncounted line, the marks and the toolbar text", async () => {
  const { page, popup, id } = await label("rows.html");
  const main = `1 of 8 crash sentences shows ${TAIL}`;
  await expect(popup.locator(".status p").first()).toHaveText(main);
  await expect(rows(popup)).toHaveCount(8);
  expect(await rows(popup).locator(".foot .tags").allInnerTexts()).toEqual([
    "Vehicle shown hitting",
    "Driver shown hitting",
    "We didn't find anyone shown hitting",
    "Vehicle shown hitting",
    "Something other than a person shown hitting",
    "A person shown hitting, but not called a driver",
    "The pedestrian or cyclist shown as acting",
    "We didn't find anyone shown hitting\nUses the word “accident”",
  ].map((t) => expect.stringMatching(new RegExp(`^${t.replace(/\n/g, "\\s*")}$`))));
  expect(await ext.evaluate((tab) => chrome.action.getBadgeText({ tabId: tab }), id)).toBe("1/8");
  expect(await ext.evaluate((tab) => chrome.action.getTitle({ tabId: tab }), id)).toBe(main);
  // one highlight per tag on the page, each with its own style
  const names = await page.evaluate(() => [...CSS.highlights.keys()].sort());
  expect(names).toEqual(
    ["accident_term", "driver", "driver_as_vehicle", "no_agent", "other_agent", "person_not_driver", "quoted", "unclear", "vru_as_actor"].map(
      (t) => `cfl-${t}`,
    ),
  );
  await shoot(popup, "popup-report");

  // a click opens the sentence: explanation and suggested wording; the article scrolls to it
  const third = rows(popup).nth(2);
  await third.locator("button.row").click();
  await expect(third.locator(".detail p")).toHaveText([
    "We didn't find a word in this sentence for who or what did the hitting. This tool can miss some.",
    /^Say who or what hit the cyclist, if it's known\.$/,
  ]);
  await expect(rows(popup).first().locator(".detail")).toHaveCount(0);
  await shoot(popup, "popup-sentence-open");

  // a tag that is often wrong says so, inside its opened sentence only
  const warning = /We (often get this tag wrong\. We could check only \d+ sentences|get this tag wrong about \d+ in 10 times)\./;
  await expect(popup.locator(".app")).not.toContainText(warning);
  const acting = rows(popup).nth(6);
  await acting.locator("button.row").click();
  await expect(acting.locator(".detail")).toContainText(warning);
  await shoot(popup, "popup-tag-warning");

  // the uncounted: one collapsed line at the bottom
  const line = popup.getByRole("button", { name: "2 not counted" });
  await expect(line).toHaveAttribute("aria-expanded", "false");
  await line.click();
  await expect(popup.locator("#uncounted > li .tag")).toHaveText(["Unclear", "Quote"]);
  await popup.locator(".list").evaluate((e) => e.scrollTo(0, e.scrollHeight));
  await shoot(popup, "popup-not-counted-open");

  // the page: marks, then a card
  await page.bringToFront();
  await page.evaluate(() => scrollTo(0, 0));
  await shoot(page, "page-marked");
  const at = (await markPoints(page))[3];
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
  await shoot(page, "page-card");
});

test("everything a card shows is in the popup's list", async () => {
  const { page, popup, id } = await label("rows.html");
  await expect(popup.locator(".list")).toBeVisible();
  // open the uncounted line, then every sentence in turn
  await popup.getByRole("button", { name: "2 not counted" }).click();
  let list = "";
  const all = popup.locator(".list li");
  for (let i = 0; i < (await all.count()); i++) {
    const row = all.nth(i).locator("button.row");
    if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
    await expect(all.nth(i).locator(".detail")).toBeVisible();
    list += await all.nth(i).evaluate((e) => e.textContent);
  }
  await page.bringToFront();
  const seen = new Set<string>();
  let suggested = 0;
  for (const at of await markPoints(page)) {
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
    for (const card of await cardText(id)) {
      expect(list).toContain(card.title);
      expect(list).toContain(card.body);
      for (const text of card.clearer) expect(list).toContain(`Suggested wording: ${text}`);
      if (card.advice) expect(list).toContain(card.advice);
      // no card puts a driver into a sentence that names no one as hitting
      if (card.advice) expect(card.clearer).toEqual([]);
      suggested += card.clearer.length;
      seen.add(card.title);
    }
    await page.keyboard.press("Escape");
    await expect.poll(() => cardText(id).then((c) => c.length)).toBe(0);
  }
  expect(seen.size).toBe(9); // every tag has a card
  expect(suggested).toBeGreaterThan(0);
});

test("a card takes focus, and closes from the keyboard with its one button or with Escape", async () => {
  const { page, id } = await label("rows.html");
  await page.bringToFront();
  const [at] = await markPoints(page);
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("cfl-card");
  const tabs = context.pages().length;
  await page.keyboard.press("Enter"); // focus starts on "Close", the card's only button
  await expect.poll(() => cardText(id).then((c) => c.length)).toBe(0);
  expect(context.pages()).toHaveLength(tabs);
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  expect(await cardText(id)).toEqual([]);
});

test("the popup works with the keyboard alone, in reading order", async () => {
  const { popup } = await label("rows.html");
  await expect(popup.locator(".list")).toBeVisible();
  await popup.locator("h1").click();
  const order: string[] = [];
  const controls = popup.locator("button:visible, summary:visible, a:visible");
  const count = await controls.count();
  for (let i = 0; i < count; i++) {
    await popup.keyboard.press("Tab");
    order.push(await popup.evaluate(() => (document.activeElement as HTMLElement).innerText.trim()));
    // visible focus
    expect(await popup.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).not.toBe("none");
  }
  // every control is reached once, in the order it is read
  const inPage = await controls.evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.trim()));
  expect(order).toEqual(inPage);
  expect(order.slice(0, 2)).toEqual(["Highlights", "About"]);
  expect(order[2]).toMatch(/^HEADLINE\s+Cyclist struck by streetcar on King Street\s+Vehicle shown hitting/);
  expect(order).toHaveLength(2 + 8 + 1);
  expect(order.at(-1)).toMatch(/^2 not counted/);
  // each control has a name a screen reader can say
  await expect(popup.getByRole("switch", { name: "Highlights" })).toHaveAttribute("aria-checked", "true");
  await expect(popup.getByRole("region", { name: "Crash sentences" })).toBeVisible();
  // open a sentence and switch the highlights off with the keyboard
  const second = rows(popup).nth(1).locator("button.row");
  await second.focus();
  await popup.keyboard.press("Enter");
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await expect(rows(popup).nth(1).locator(".detail")).toHaveText("“A driver” is shown hitting.");
  await popup.getByRole("switch", { name: "Highlights" }).focus();
  await popup.keyboard.press("Space");
  await expect(popup.getByRole("switch", { name: "Highlights" })).toHaveAttribute("aria-checked", "false");
  // the header button opens the About page
  const opened = context.waitForEvent("page");
  await popup.getByRole("button", { name: "About" }).focus();
  await popup.keyboard.press("Enter");
  expect(new URL((await opened).url()).pathname).toBe("/src/help/index.html");
});

test("the highlights switch clears the marks and puts them back", async () => {
  const { page, popup } = await label("rows.html");
  const marked = () => page.evaluate(() => [...CSS.highlights.keys()].filter((k) => k.startsWith("cfl-")).length);
  await expect.poll(marked).toBeGreaterThan(0);
  await popup.getByRole("switch", { name: "Highlights" }).click();
  await expect.poll(marked).toBe(0);
  await popup.getByRole("switch", { name: "Highlights" }).click();
  await expect.poll(marked).toBeGreaterThan(0);
});

test("the working line says to keep the window open", async () => {
  const page = await context.newPage();
  await page.goto(`${base}/rows.html`);
  const popup = await openPopup(await tabId(page));
  await expect(popup.getByText("Reading this page… Keep this window open.")).toBeVisible();
  await shoot(popup, "popup-working");
});

test("nothing countable: the sentences are listed under the line, with no collapsed line and no badge text", async () => {
  const { popup, id } = await label("uncounted.html");
  await expect(popup.locator(".status p")).toHaveText(["We found 2 crash sentences, but couldn't count them."]);
  await expect(rows(popup).locator(".tag")).toHaveText(["Unclear", "Quote"]);
  await expect(popup.locator(".uncounted")).toHaveCount(0);
  await expect(rows(popup).first().locator(".detail")).toHaveText("We couldn't tell who or what this sentence shows hitting, so it is not counted.");
  expect(await ext.evaluate((tab) => chrome.action.getBadgeText({ tabId: tab }), id)).toBe("");
  await shoot(popup, "popup-nothing-countable");
});

test("a story whose only crash sentence is the headline is counted", async () => {
  const { popup, id } = await label("headline-only.html");
  await expect(popup.locator(".status p")).toHaveText([`The 1 crash sentence doesn't show ${TAIL}`]);
  await expect(rows(popup)).toHaveCount(1);
  expect(await ext.evaluate((tab) => chrome.action.getBadgeText({ tabId: tab }), id)).toBe("0/1");
  await shoot(popup, "popup-headline-only");
});

const MESSAGES: [fixture: string, shot: string, message: string][] = [
  ["baseball.html", "none", "No crash involving someone walking or cycling found on this page."],
  ["car-only.html", "car-only", "This looks like a crash story, but we didn't find a sentence about someone walking or cycling being hit."],
  ["french.html", "language", "This page is in French. This tool reads English only."],
  ["short.html", "no-text", "We couldn't find article text on this page."],
  ["doc.pdf", "pdf", "This is a PDF. This tool reads web pages only."],
];
for (const [fixture, shot, message] of MESSAGES) {
  test(`message: ${shot}`, async () => {
    const { popup } = await label(fixture);
    await expect(popup.locator(".status")).toHaveText(message);
    // nothing to mark: no highlights switch
    await expect(popup.getByRole("switch")).toHaveCount(0);
    await shoot(popup, `popup-${shot}`);
  });
}

test("message: restricted", async () => {
  const page = await context.newPage();
  await page.goto("chrome://version");
  const id = await ext.evaluate(async () => Math.max(...(await chrome.tabs.query({})).map((t) => t.id!)));
  const popup = await openPopup(id);
  await expect(popup.locator(".status")).toHaveText("Chrome doesn't let extensions read this page.");
  await shoot(popup, "popup-restricted");
});

test("message: could not start, with Try again and Technical details", async () => {
  const { popup } = await label("rows.html", "&fail=load");
  await expect(popup.getByText("This tool couldn't start.")).toBeVisible();
  await expect(popup.getByRole("button", { name: "Try again" })).toBeVisible();
  await shoot(popup, "popup-could-not-start");
  await popup.getByText("Technical details").click();
  const lines = await popup.locator(".status li").allInnerTexts();
  expect(lines).toHaveLength(4);
  expect(lines.join("\n")).not.toContain("127.0.0.1");
  expect(lines.join("\n")).not.toContain("cyclist");
  await shoot(popup, "popup-technical-details");
});

test("message: the page changed, and a sentence that is not on the page", async () => {
  await unloadLabeler(ext);
  const page = await context.newPage();
  await page.goto(`${base}/rows.html`);
  const id = await tabId(page);
  let popup = await openPopup(id);
  await expect(popup.getByText(/^Reading this page…/)).toBeVisible();
  await page.waitForTimeout(300);
  await page.goto(`${base}/other.html`);
  await expect(popup.getByText("The page changed before we finished. Click the icon again on the page you want.")).toBeVisible();
  await shoot(popup, "popup-page-changed");
  await popup.close();

  await page.goto(`${base}/rows.html`);
  popup = await openPopup(await tabId(page));
  await expect(popup.locator(".list")).toBeVisible();
  await page.evaluate(() => document.querySelector("article p")!.remove());
  await rows(popup).nth(1).locator("button.row").click();
  await expect(popup.getByText("We couldn't find this sentence on the page.")).toBeVisible();
  await shoot(popup, "popup-sentence-not-found");
});

test("layout: in a window lower than 600px there is one scrollbar, and the header and the main line stay put", async () => {
  const { popup } = await label("rows.html");
  await expect(rows(popup)).toHaveCount(8);
  for (const height of [580, 400]) {
    await popup.setViewportSize({ width: 430, height });
    const scrollers = await popup.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll(".app, .app *")]
        .filter((e) => e.scrollHeight > e.clientHeight + 1 && (e === document.documentElement || /auto|scroll/.test(getComputedStyle(e).overflowY)))
        .map((e) => e.className || e.tagName),
    );
    expect(scrollers).toHaveLength(1);
    // to the end of everything that scrolls
    await popup.evaluate(() => [document.documentElement, ...document.querySelectorAll(".app, .list")].forEach((e) => e.scrollTo(0, e.scrollHeight)));
    await expect(popup.getByRole("button", { name: "2 not counted" })).toBeInViewport({ ratio: 1 });
    await expect(popup.getByRole("button", { name: "About", exact: true })).toBeInViewport({ ratio: 1 });
    await expect(popup.locator(".big")).toBeInViewport({ ratio: 1 });
  }
  // a sentence reached with the keyboard is not left under them
  await popup.getByRole("button", { name: "2 not counted" }).focus();
  for (let i = 0; i < 8; i++) {
    await popup.keyboard.press("Shift+Tab");
    const [row, main] = await popup.evaluate(() => [document.activeElement!, document.querySelector(".big")!].map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
    expect(row.top).toBeGreaterThanOrEqual(main.bottom);
  }
  await shoot(popup, "popup-short-window");
});

test("200% text size: nothing is cut off in the popup", async () => {
  const page = await context.newPage();
  await page.goto(`${base}/rows.html`);
  // Chrome lets a popup grow to 800 x 600
  const popup = await openPopup(await tabId(page), "", { width: 800, height: 600 });
  await popup.addStyleTag({ content: "html { font-size: 200%; }" });
  await expect(popup.locator(".list")).toBeVisible();
  expect(await popup.locator("body").evaluate((b) => b.getBoundingClientRect().width)).toBeLessThanOrEqual(800);
  expect(await clipped(popup)).toEqual([]);
  // the sentence list can still be reached
  await rows(popup).last().scrollIntoViewIfNeeded();
  await expect(rows(popup).last()).toBeInViewport();
  await popup.locator(".app").evaluate((e) => e.scrollTo(0, 0));
  await popup.locator(".list").evaluate((e) => e.scrollTo(0, 0));
  await shoot(popup, "popup-report-200");
  await shoot(popup, "popup-report-200-full", { fullPage: true });
  await popup.close();

  // another page: the first one has a saved result, which the popup would show again
  await page.goto(`${base}/five.html`);
  const failed = await openPopup(await tabId(page), "&fail=load", { width: 800, height: 600 });
  await failed.addStyleTag({ content: "html { font-size: 200%; }" });
  await failed.getByText("Technical details").click();
  expect(await clipped(failed)).toEqual([]);
  await shoot(failed, "popup-technical-details-200");
});

test("a long web address in a sentence wraps, and the list does not scroll sideways", async () => {
  const { popup } = await label("long-address.html");
  await expect(popup.locator(".list")).toContainText("https://example.test/news/releases/verylong");
  expect(await clipped(popup)).toEqual([]);
  // the opened explanation repeats the address in its suggested wording
  const last = rows(popup).last();
  await last.locator("button.row").click();
  await expect(last.locator(".detail")).toContainText("https://example.test/news/releases/verylong");
  expect(await clipped(popup)).toEqual([]);
});

test("the About page: summary, collapsed sections, links, keyboard, both modes and 200%", async () => {
  const help = await context.newPage();
  await help.setViewportSize({ width: 900, height: 800 });
  await help.goto(`chrome-extension://${extension}/src/help/index.html`);
  await expect(help).toHaveTitle("About: Crash Framing Labels");
  await expect(help.getByRole("heading", { level: 1 })).toHaveText("About");
  // the summary is read without opening anything
  await expect(help.locator("h1 + p")).toHaveText(
    "This tool counts how many crash sentences in a news story show a driver doing the hitting. It counts wording and doesn't say who was at fault. It can make mistakes.",
  );
  await expect(help.locator("details")).toHaveCount(9);
  await expect(help.locator("details[open]")).toHaveCount(0);
  await shoot(help, "help", { fullPage: true });
  // Tab reaches every section's heading, and Enter opens it
  const ids: string[] = [];
  for (let i = 0; i < 9; i++) {
    await help.keyboard.press("Tab");
    expect(await help.evaluate(() => document.activeElement?.tagName)).toBe("SUMMARY");
    expect(await help.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).not.toBe("none");
    ids.push(await help.evaluate(() => document.activeElement!.parentElement!.id));
  }
  expect(ids).toEqual(["counts", "pointer", "not-told", "studies", "toronto", "accuracy", "limits", "privacy", "codebook"]);
  for (const id of ids) {
    await help.locator(`#${id} > summary`).focus();
    await help.keyboard.press("Enter");
  }
  await expect(help.locator("details[open]")).toHaveCount(9);
  // the figures come from the data files
  await expect(help.locator("#toronto")).toContainText(/\d+% of crash sentences in article text showed a driver doing the hitting/);
  await expect(help.locator("#toronto")).toContainText("This comparison covers article text only.");
  await expect(help.locator("#accuracy")).toContainText(/Article text only: we checked \d+ sentences/);
  await expect(help.locator("#accuracy")).toContainText(/Headlines, checked separately: of \d+ tags on 60 headlines drawn at random, \d+ (was|were) false/);
  // the page's only links: the two papers and the codebook
  expect(await help.locator("a").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href))).toEqual([
    "https://doi.org/10.1016/j.trip.2019.100073",
    "https://doi.org/10.55329/oyoz9269",
    expect.stringMatching(/^https:\/\/github\.com\/Shen-42\/media-bias\/blob\/v\d+\.\d+\.\d+\/codebook\.md$/),
  ]);
  await help.evaluate(() => (document.activeElement as HTMLElement).blur());
  await help.evaluate(() => scrollTo(0, 0));
  await shoot(help, "help-open", { fullPage: true });
  await help.addStyleTag({ content: "html { font-size: 200%; }" });
  expect(await help.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await shoot(help, "help-200", { fullPage: true });
});

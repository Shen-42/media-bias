import { readFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { closeTabs, launch } from "./ext";
import { type BrowserContext, type Page, expect, test } from "@playwright/test";

// The popup, the cards and the help page in a real browser: every state in light and dark
// mode, at 200% text size, with the keyboard alone, and the 400 x 600 layout
// (docs/designs/extension-newcomer.md, "Accessibility and Chrome standards"). Every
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

test.beforeEach(() => firstRun(false));

test.afterEach(() => closeTabs(context, ext));

test.afterAll(async () => {
  await context?.close();
  server?.close();
});

const firstRun = (on: boolean) =>
  ext.evaluate((dismissed) => chrome.storage.local.set({ introDismissed: dismissed }), !on);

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

function cardText(id: number): Promise<{ title: string; body: string }[]> {
  return ext.evaluate(async (tab) => {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: tab },
      func: () => (globalThis as unknown as { __cfl: { cardText(): unknown } }).__cfl.cardText(),
    });
    return r.result as { title: string; body: string }[];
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

test("layout: with five counted sentences, the first sentence of the list shows without scrolling", async () => {
  const { popup } = await label("five.html");
  await expect(popup.getByText("1 of 5 crash sentences in the article text shows a driver doing the hitting.")).toBeVisible();
  const first = popup.locator(".sentences > ol > li").first().locator(".text");
  const box = (await first.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(600);
  expect(await popup.locator(".scroll").evaluate((e) => e.scrollTop)).toBe(0);
  // the counts stay put while the list scrolls
  await popup.locator(".scroll").evaluate((e) => e.scrollTo(0, 400));
  await expect(popup.locator(".summary .big")).toBeInViewport();
  await popup.locator(".scroll").evaluate((e) => e.scrollTo(0, 0));
  await shoot(popup, "popup-five-sentences");
});

test("layout: with all five rows showing, the popup scrolls as one page", async () => {
  const { popup } = await label("rows.html");
  await expect(popup.locator(".rows li")).toHaveCount(5);
  // the list has no scroll box of its own
  const list = await popup.locator(".scroll").evaluate((e) => ({ own: getComputedStyle(e).overflowY, hidden: e.scrollHeight - e.clientHeight }));
  expect(list.own).toBe("visible");
  expect(list.hidden).toBeLessThanOrEqual(1);
  // one scrollbar takes the reader from the main line to the last sentence
  const app = popup.locator(".app");
  expect(await app.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
  await expect(popup.locator(".summary .big")).toBeInViewport();
  await app.evaluate((e) => e.scrollTo(0, e.scrollHeight));
  await expect(popup.locator(".sentences > ol > li").last()).toBeInViewport();
  await expect(popup.locator(".summary .big")).not.toBeInViewport();
});

test("report: every row, the list, the marks and the toolbar text", async () => {
  const { page, popup, id } = await label("rows.html");
  const main = "1 of 7 crash sentences in the article text shows a driver doing the hitting.";
  await expect(popup.locator(".status p").first()).toHaveText(main);
  await expect(popup.locator(".rows li")).toHaveText([
    // a row above the 20% limit also carries its warning (src/copy.ts, rowWarning)
    /^2\s*We didn't find anyone shown hitting( We (get this row wrong about \d+ in 10 times|often get this row wrong\. We could check only \d+ sentences|could check only \d+ sentences for this row)\.)?$/,
    /^1\s*A vehicle shown hitting( We (get this row wrong about \d+ in 10 times|often get this row wrong\. We could check only \d+ sentences|could check only \d+ sentences for this row)\.)?$/,
    /^1\s*Something other than a person shown hitting( We (get this row wrong about \d+ in 10 times|often get this row wrong\. We could check only \d+ sentences|could check only \d+ sentences for this row)\.)?$/,
    /^1\s*A person shown hitting, but not called a driver( We (get this row wrong about \d+ in 10 times|often get this row wrong\. We could check only \d+ sentences|could check only \d+ sentences for this row)\.)?$/,
    /^1\s*The pedestrian or cyclist shown as acting( We (get this row wrong about \d+ in 10 times|often get this row wrong\. We could check only \d+ sentences|could check only \d+ sentences for this row)\.)?$/,
  ]);
  expect(await ext.evaluate((tab) => chrome.action.getBadgeText({ tabId: tab }), id)).toBe("1/7");
  expect(await ext.evaluate((tab) => chrome.action.getTitle({ tabId: tab }), id)).toBe(main);
  // one highlight per tag on the page, each with its own style
  const names = await page.evaluate(() => [...CSS.highlights.keys()].sort());
  expect(names).toEqual(
    ["accident_term", "driver", "driver_as_vehicle", "no_agent", "other_agent", "person_not_driver", "quoted", "unclear", "vru_as_actor"].map(
      (t) => `cfl-${t}`,
    ),
  );
  await shoot(popup, "popup-report");
  await shoot(popup, "popup-report-full", { fullPage: true });
  await popup.locator(".app").evaluate((e) => e.scrollTo(0, 0));

  // a sentence's "What this means" and "A clearer way to write it"
  const second = popup.locator(".sentences > ol > li").nth(2);
  await second.getByText("What this means").click();
  await expect(second).toContainText("Marked words: “was struck”");
  await expect(second).toContainText("This tool can miss some.");
  await second.getByText("A clearer way to write it").click();
  await expect(second).toContainText("It is not a measured result.");
  await second.scrollIntoViewIfNeeded();
  await shoot(popup, "popup-what-this-means");

  // researcher details
  await popup.getByText("Researcher details").click();
  const researcher = popup.locator("details.researcher");
  await expect(researcher).toContainText("6 of 7 sentences do not show a driver doing the hitting");
  await expect(researcher).toContainText(/\d+% of crash sentences in article text showed a driver doing the hitting/);
  await popup.getByText("Researcher details").scrollIntoViewIfNeeded();
  await popup.locator(".app").evaluate((e) => e.scrollBy(0, 300));
  await shoot(popup, "popup-researcher-details");

  // the page: marks, then a card
  await page.bringToFront();
  await shoot(page, "page-marked");
  const [at] = await markPoints(page);
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
  await shoot(page, "page-card");
});

test("everything a card shows is in the popup's list", async () => {
  const { page, popup, id } = await label("rows.html");
  await expect(popup.locator(".sentences")).toBeVisible();
  const list = (await popup.locator(".sentences").evaluate((e) => e.textContent)) ?? "";
  await page.bringToFront();
  const seen = new Set<string>();
  for (const at of await markPoints(page)) {
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
    for (const card of await cardText(id)) {
      expect(list).toContain(card.title);
      expect(list).toContain(card.body);
      seen.add(card.title);
    }
    await page.keyboard.press("Escape");
    await expect.poll(() => cardText(id).then((c) => c.length)).toBe(0);
  }
  expect(seen.size).toBe(9); // every tag has a card
});

test("a card takes focus, opens the help page from the keyboard and closes on Escape", async () => {
  const { page, id } = await label("rows.html");
  await page.bringToFront();
  const [at] = await markPoints(page);
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("cfl-card");
  const opened = context.waitForEvent("page");
  await page.keyboard.press("Enter"); // focus starts on "How this works"
  const help = await opened;
  expect(new URL(help.url()).pathname).toBe("/src/help/index.html");
  await expect(help.getByRole("heading", { level: 1 })).toHaveText("How this works");
  await page.bringToFront();
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  expect(await cardText(id)).toEqual([]);
});

test("the popup works with the keyboard alone, in reading order", async () => {
  await firstRun(true);
  const { popup } = await label("rows.html");
  await expect(popup.locator(".sentences")).toBeVisible();
  await popup.locator("body").click({ position: { x: 1, y: 1 } });
  const order: string[] = [];
  // what a closed <details> holds cannot take focus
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
  expect(order.slice(0, 6)).toEqual([
    "How this works",
    "Got it",
    "What the studies found",
    "Clear highlights",
    "Show in article",
    "What this means",
  ]);
  expect(order.at(-1)).toBe("Researcher details");
  // dismiss the note and open a control with the keyboard
  await popup.getByRole("button", { name: "Got it" }).focus();
  await popup.keyboard.press("Enter");
  await expect(popup.getByRole("button", { name: "Got it" })).toHaveCount(0);
  await popup.getByText("What this means").first().focus();
  await popup.keyboard.press("Enter");
  await expect(popup.locator(".sentences > ol > li").first().locator(".means")).toBeVisible();
  // the header button opens the help page
  const opened = context.waitForEvent("page");
  await popup.getByRole("button", { name: "How this works" }).focus();
  await popup.keyboard.press("Enter");
  expect(new URL((await opened).url()).pathname).toBe("/src/help/index.html");
});

test("the first-run note", async () => {
  await firstRun(true);
  const { popup } = await label("rows.html");
  await expect(popup.getByText(/^This tool looks at news about crashes/)).toBeVisible();
  await shoot(popup, "popup-first-run");
  await popup.getByRole("button", { name: "Got it" }).click();
  await expect(popup.getByText(/^This tool looks at news about crashes/)).toHaveCount(0);
});

test("the working line says to keep the window open", async () => {
  const page = await context.newPage();
  await page.goto(`${base}/rows.html`);
  const popup = await openPopup(await tabId(page));
  await expect(popup.getByText("Reading this page… Keep this window open.")).toBeVisible();
  await shoot(popup, "popup-working");
});

const NO_NUMBER: [fixture: string, shot: string, lines: string[]][] = [
  [
    "headline-only",
    "popup-no-number-headline-only",
    [
      "We didn't find a crash sentence in the article text.",
      "This tool can miss a driver that a sentence mentions.",
      "Headline: doesn't show a driver doing the hitting.",
    ],
  ],
  [
    "uncounted",
    "popup-no-number-uncounted",
    [
      "We found 2 crash sentences in the article text, but couldn't count them.",
      "1 is a quote.",
      "1 is unclear.",
      "This tool can miss a driver that a sentence mentions.",
    ],
  ],
];
for (const [fixture, shot, lines] of NO_NUMBER) {
  test(`no number: ${fixture} has no rows, no badge text and no Toronto line`, async () => {
    const { popup, id } = await label(`${fixture}.html`);
    await expect(popup.locator(".summary > p")).toHaveText(lines);
    await expect(popup.locator(".rows")).toHaveCount(0);
    expect(await ext.evaluate((tab) => chrome.action.getBadgeText({ tabId: tab }), id)).toBe("");
    await popup.getByText("Researcher details").click();
    await expect(popup.locator("details.researcher")).not.toContainText("For comparison");
    await expect(popup.locator("details.researcher")).not.toContainText("do not show a driver");
    await popup.locator(".scroll").evaluate((e) => e.scrollTo(0, 0));
    await shoot(popup, shot);
  });
}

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
  await expect(popup.locator(".sentences")).toBeVisible();
  await page.evaluate(() => document.querySelector("article p")!.remove());
  await popup.locator(".sentences > ol > li").nth(1).getByRole("button", { name: "Show in article" }).click();
  await expect(popup.getByText("We couldn't find this sentence on the page.")).toBeVisible();
  await shoot(popup, "popup-sentence-not-found");
});

test("200% text size: nothing is cut off in the popup", async () => {
  const page = await context.newPage();
  await page.goto(`${base}/rows.html`);
  // Chrome lets a popup grow to 800 x 600
  const popup = await openPopup(await tabId(page), "", { width: 800, height: 600 });
  await popup.addStyleTag({ content: "html { font-size: 200%; }" });
  await expect(popup.locator(".sentences")).toBeVisible();
  expect(await popup.locator("body").evaluate((b) => b.getBoundingClientRect().width)).toBeLessThanOrEqual(800);
  expect(await clipped(popup)).toEqual([]);
  // the sentence list can still be reached
  await popup.locator(".sentences > ol > li").first().scrollIntoViewIfNeeded();
  await expect(popup.locator(".sentences > ol > li").first()).toBeInViewport();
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

test("the help page: sections, links, keyboard, both modes and 200%", async () => {
  const help = await context.newPage();
  await help.setViewportSize({ width: 900, height: 800 });
  await help.goto(`chrome-extension://${extension}/src/help/index.html#studies`);
  await expect(help.getByRole("heading", { level: 1 })).toHaveText("How this works");
  await expect(help.locator("section[id]")).toHaveCount(6);
  await expect(help.locator("#studies h2")).toBeInViewport();
  // Tab reaches the page's only links: the two papers
  const hrefs: string[] = [];
  for (let i = 0; i < 2; i++) {
    await help.keyboard.press("Tab");
    hrefs.push(await help.evaluate(() => (document.activeElement as HTMLAnchorElement).href));
  }
  expect(hrefs).toEqual(["https://doi.org/10.1016/j.trip.2019.100073", "https://doi.org/10.55329/oyoz9269"]);
  await help.evaluate(() => (document.activeElement as HTMLElement).blur());
  await help.evaluate(() => scrollTo(0, 0));
  await shoot(help, "help", { fullPage: true });
  await help.addStyleTag({ content: "html { font-size: 200%; }" });
  expect(await help.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await shoot(help, "help-200", { fullPage: true });
});

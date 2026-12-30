import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { clickIcon, closeTabs, launch, popupStatus, unloadLabeler } from "./ext";
import { type BrowserContext, type Page, expect, test } from "@playwright/test";

// The built extension on made-up pages in a real browser: what jsdom cannot show (layout,
// hidden text, CSS capitals, real clicks) and the popup with the real labeler.
const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "..", "dist-e2e");

const HEADLINE = "Cyclist struck by pickup truck driver on Bloor Street";
const FIRST = "A cyclist was struck by the driver of a pickup truck on Bloor Street on Monday night, Toronto police say.";
const LAST = "A driver hit a pedestrian at the same corner in March.";
const NONE = "No crash involving someone walking or cycling found on this page.";

let server: Server;
let base: string;
let context: BrowserContext;
let ext: Page;
let extension: string;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    try {
      const name = (req.url ?? "/").split(/[?#]/)[0].replace(/^\/+/, "");
      if (!/^[a-z0-9-]+\.html$/.test(name)) throw new Error("not a fixture");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(readFileSync(join(here, "fixtures", name)));
    } catch {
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

async function openPopup(id: number, query = ""): Promise<Page> {
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 400, height: 600 });
  await popup.goto(`chrome-extension://${extension}/src/popup/index.html?tab=${id}${query}`);
  return popup;
}

// Opens a fixture and the popup on it, and waits until the popup has finished.
async function label(fixture: string, query = "", hash = ""): Promise<{ page: Page; popup: Page; id: number }> {
  const page = await context.newPage();
  await page.goto(`${base}/${fixture}.html${hash}`);
  const id = await tabId(page);
  const popup = await openPopup(id, query);
  await expect(popup.locator(".app")).toBeVisible();
  await expect(popup.getByText(/^Reading this page…/)).toHaveCount(0);
  return { page, popup, id };
}

// What the extension reads from the tab, through the script the popup injected.
function read(id: number): Promise<{ title: string; text: string; lang: string; kind: string }> {
  return ext.evaluate(async (tab) => {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: tab },
      func: () => (globalThis as unknown as { __cfl: { read(): unknown } }).__cfl.read(),
    });
    return r.result as { title: string; text: string; lang: string; kind: string };
  }, id);
}

function cardText(id: number): Promise<{ title: string; body: string; clearer: string[] }[]> {
  return ext.evaluate(async (tab) => {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: tab },
      func: () => (globalThis as unknown as { __cfl: { cardText(): unknown } }).__cfl.cardText(),
    });
    return r.result as { title: string; body: string; clearer: string[] }[];
  }, id);
}

const marks = (page: Page) => page.evaluate(() => [...CSS.highlights.keys()].filter((k) => k.startsWith("cfl-")));
const saved = (id: number) =>
  ext.evaluate(async (tab) => ((await chrome.storage.session.get(`tab:${tab}`))[`tab:${tab}`] ?? null) as { url: string } | null, id);
const badge = (id: number) => ext.evaluate((tab) => chrome.action.getBadgeText({ tabId: tab }), id);

test("labels a crash story and reads a headline styled as capitals as it was typed (bug 6)", async () => {
  const { page, popup, id } = await label("story");
  expect(await page.locator("article h1").evaluate((h) => (h as HTMLElement).innerText)).toBe(HEADLINE.toUpperCase());
  const got = await read(id);
  expect(got.title).toBe(HEADLINE);
  expect(got.text).not.toContain("City Daily");
  await expect(popup.locator(".big")).toBeVisible();
  await expect(popup.locator(".list li")).toHaveCount(4);
  await expect(popup.locator(".list li").first()).toContainText(HEADLINE);
  expect((await marks(page)).length).toBeGreaterThan(0);
  expect(await badge(id)).not.toBe("");
  expect((await saved(id))?.url).toBe(page.url());
});

test("marks the right words after an emoji, on the page, on the card and in the popup", async () => {
  const { page, popup, id } = await label("emoji");
  const words = "a red pickup truck";
  await expect.poll(() => marks(page)).not.toEqual([]);
  const marked = await page.evaluate(() => {
    const ranges = [...CSS.highlights.entries()].filter(([k]) => k.startsWith("cfl-")).flatMap(([, h]) => [...h]) as Range[];
    return ranges.map((r) => {
      const box = r.getClientRects()[0];
      return { text: r.toString(), x: box.left + box.width / 2, y: box.top + box.height / 2 };
    });
  });
  await page.mouse.click(marked[0].x, marked[0].y);
  await expect.poll(() => cardText(id).then((c) => c.length)).toBe(1);
  const [card] = await cardText(id);
  const listed = await popup.locator(".list li mark").allTextContents();
  expect({ page: marked.map((m) => m.text), card: card.body, popup: listed }).toEqual({
    page: [words],
    card: `This sentence shows “${words}” doing the hitting.`,
    popup: [words],
  });
});

test("labels the next page without loading the labeler again (D-158)", async () => {
  await unloadLabeler(ext);
  const timed = async (fixture: string) => {
    const from = performance.now();
    const { popup } = await label(fixture);
    await expect(popup.locator(".big")).toBeVisible();
    await popup.close();
    return performance.now() - from;
  };
  const first = await timed("story");
  expect(await timed("two")).toBeLessThan(first / 3);
});

// Closes the keep-alive page and says whether it was open: Chrome refuses to close one that is not.
const keptLoaded = () => ext.evaluate(() => chrome.offscreen.closeDocument().then(() => true, () => false));

test("closing the popup while the labeler loads lets it go on loading", async () => {
  await unloadLabeler(ext);
  const page = await context.newPage();
  await page.goto(`${base}/story.html`);
  const popup = await openPopup(await tabId(page));
  await page.waitForTimeout(300); // the page has been read; the labeler is still loading
  await popup.close();
  await page.waitForTimeout(500);
  expect(await keptLoaded()).toBe(true);
});

test("closing the toolbar popup while a page is labeled ends the labeler, so the next page does not wait for it", async () => {
  test.skip(Boolean(process.env.CFL_CHROME), "an older Chrome cannot click the toolbar icon for a test");
  const { popup } = await label("story"); // the labeler is loaded
  await popup.close(); // a popup left open would keep it loaded
  const other = await context.newPage();
  await other.goto(`${base}/two.html`);
  const long = await context.newPage();
  await long.goto(`${base}/story.html?long`);
  await long.evaluate(() => {
    const article = document.querySelector("article")!;
    const story = [...article.querySelectorAll("p")];
    for (let i = 0; i < 500; i++) article.append(...story.map((p) => p.cloneNode(true)));
  });
  await clickIcon(context, extension, long);
  await long.waitForTimeout(3000); // the page has been sent; labeling it takes far longer
  expect(await popupStatus(ext)).toMatch(/^Reading this page/);
  await other.bringToFront(); // closes the popup
  await expect.poll(() => popupStatus(ext)).toBeNull();
  await other.waitForTimeout(1000);
  expect(await keptLoaded()).toBe(false);
  await clickIcon(context, extension, other);
  await expect.poll(() => popupStatus(ext)).toMatch(/sentence/);
});

test("labels the page when the keep-alive page is not open", async () => {
  await unloadLabeler(ext);
  const page = await context.newPage();
  await page.goto(`${base}/story.html`);
  const popup = await openPopup(await tabId(page));
  await page.waitForTimeout(300); // the labeler is still loading
  expect(await keptLoaded()).toBe(true); // and its keep-alive page is now closed
  await expect(popup.locator(".big")).toBeVisible();
});

test("reads the real article when a related-story card comes first (bug 7)", async () => {
  const { id } = await label("related-first");
  const got = await read(id);
  expect(got.title).toBe(HEADLINE);
  expect(got.text).not.toContain("Leafs");
});

for (const [fixture, where] of [
  ["divs-teaser", "in <div>s beside a teaser <article>"],
  ["divs-related", "in <div>s in an article with the class has-related"],
  ["story-outside", "outside the page's only <article>"],
  ["empty-main", "beside an empty <main>"],
]) {
  test(`finds a story ${where}`, async () => {
    const { page, popup, id } = await label(fixture);
    const got = await read(id);
    expect(got.title).toBe(HEADLINE);
    expect(got.text).toContain(FIRST);
    expect(got.text).toContain(LAST);
    await expect(popup.locator(".list li")).toHaveCount(4);
    expect((await marks(page)).length).toBeGreaterThan(0);
  });
}

for (const fixture of ["brief-latest", "brief-main", "brief-h1-above", "brief-aside", "brief-comments"]) {
  test(`does not label other text on the page of a story too short to label: ${fixture}`, async () => {
    const { popup, id } = await label(fixture);
    await expect(popup.locator(".status")).toHaveText("We couldn't find article text on this page.");
    const { text } = await read(id);
    expect(text).toContain("A driver struck a cyclist on Bloor Street on Monday.");
    expect(text).not.toMatch(/Hamilton|My brother/);
  });
}

test("reads the story inside <main> and not the related articles beside it", async () => {
  const { popup, id } = await label("main-wrap");
  const got = await read(id);
  expect(got.text).toContain(LAST);
  expect(got.text).not.toContain("Council");
  expect(got.text).not.toContain("falling tree");
  await expect(popup.locator(".list")).not.toContainText("falling tree");
});

test("reads and marks text inside display: contents wrappers, and still leaves out hidden text", async () => {
  const { page, popup, id } = await label("contents");
  const got = await read(id);
  expect(got.text).toContain(FIRST);
  expect(got.text).toContain(LAST);
  expect(got.text).not.toContain("Hidden");
  await expect(popup.locator(".list li")).toHaveCount(4);
  const marked = await page.evaluate(() => ([...CSS.highlights.values()].flatMap((h) => [...h]) as Range[]).map(String));
  expect(marked.sort()).toEqual(["A driver", "crash", "pickup truck driver", "the driver"]);
});

test("reads both halves of a story split across two containers", async () => {
  const { id } = await label("split");
  const got = await read(id);
  expect(got.title).toBe(HEADLINE);
  expect(got.text).toContain(FIRST);
  expect(got.text).toContain(LAST);
  expect(got.text).not.toContain("Advertisement\n" + "Advertisement");
});

test("keeps blocks and table cells on separate lines, and inline text on one", async () => {
  const { popup, id } = await label("blocks");
  const got = await read(id);
  expect(got.title).toBe(`Toronto ${HEADLINE}`);
  expect(got.text.split("\n")).toEqual([
    `Toronto ${HEADLINE}`,
    "The corner where a pedestrian was struck",
    "Jane Doe/City Daily",
    FIRST,
    "The cyclist, a man in his 30s, was taken to hospital with serious injuries.",
    "Police say the pickup truck was turning right when the crash happened near Bathurst Street.",
    LAST,
    "Monday",
    "Bloor Street closed",
    "Where",
    "Near Bathurst Street",
  ]);
  await expect(popup.locator(".list li")).toHaveCount(5);
});

test("keeps a sentence with a link whole in a flex list item", async () => {
  const { popup, id } = await label("flex-lines");
  const lines = (await read(id)).text.split("\n");
  expect(lines).toContain(FIRST);
  expect(lines.slice(-2)).toEqual(["Jane Doe", "City Daily"]);
  await expect(popup.locator(".list li")).toHaveCount(4);
});

test("reads every entry of a live blog", async () => {
  const { popup, id } = await label("liveblog");
  const got = await read(id);
  expect(got.text).toContain(FIRST);
  expect(got.text).toContain("A pedestrian was hit by a driver on Queen Street an hour later, police say.");
  expect(got.text).toContain("Both roads have reopened");
  await expect(popup.locator(".big")).toBeVisible();
});

test("does not freeze the tab on a story with 2,000 comments", async () => {
  const { page, id } = await label("story");
  await page.evaluate(() => {
    const section = document.createElement("section");
    section.id = "comments";
    for (let i = 0; i < 2000; i++) {
      const p = document.createElement("p");
      p.textContent = `Reader ${i} says this corner has been dangerous for years.`;
      const comment = document.createElement("div");
      comment.className = "comment";
      comment.append(p);
      section.append(comment);
    }
    // the story is longer than the comments, as the rule for leaving them out needs
    const filler = document.createElement("p");
    filler.textContent = "The city counts crashes at every corner. ".repeat(4000);
    document.querySelector("article")!.append(filler, section);
  });
  const got = await ext.evaluate(async (tab) => {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: tab },
      func: () => {
        const c = (globalThis as unknown as { __cfl: { read(): { text: string }; show(s: unknown[], css: string): unknown } }).__cfl;
        const start = performance.now();
        const { text } = c.read();
        const read = performance.now();
        c.show([], "");
        return { text, read: read - start, show: performance.now() - read };
      },
    });
    return r.result as { text: string; read: number; show: number };
  }, id);
  expect(got.text).toContain(LAST);
  expect(got.text).not.toContain("Reader");
  // a wide limit, for slow machines
  expect.soft(got.read).toBeLessThan(3000);
  expect.soft(got.show).toBeLessThan(3000);
});

test("leaves out a comment section, a related list and an aside inside the article", async () => {
  const { popup, id } = await label("comments");
  const got = await read(id);
  expect(got.text).toContain(LAST);
  for (const left of ["Ottawa", "taxi", "Hamilton"]) expect(got.text).not.toContain(left);
  await expect(popup.locator(".list")).not.toContainText("taxi");
});

for (const fixture of ["comments-open", "has-related"]) {
  test(`reads a story whose own container has the class ${fixture}`, async () => {
    const { popup, id } = await label(fixture);
    const got = await read(id);
    expect(got.title).toBe(HEADLINE);
    expect(got.text).toContain(FIRST);
    expect(got.text).toContain(LAST);
    expect(got.text).not.toContain("taxi");
    await expect(popup.locator(".big")).toBeVisible();
  });
}

test("finds and marks crash words that hold soft hyphens or zero-width spaces", async () => {
  const { page, popup, id } = await label("soft-hyphens");
  const got = await read(id);
  expect(got.title).toBe(HEADLINE);
  expect(got.text).toContain(FIRST);
  await expect(popup.locator(".status")).toHaveText("3 of 4 crash sentences show a driver doing the hitting.");
  const marked = await page.evaluate(() => ([...CSS.highlights.values()].flatMap((h) => [...h]) as Range[]).map(String));
  expect(marked.sort()).toEqual(["A dri\u00adver", "crash", "pickup truck dri\u00adver", "the dri\u00adver"]);
});

test("reads a block whose class is commentary, and not the comments", async () => {
  const { id } = await label("commentary");
  const got = await read(id);
  expect(got.text).toContain(LAST);
  expect(got.text).not.toContain("taxi");
});

test("reads a short story whose topics are newsletters and related news, and not its comments", async () => {
  const { popup, id } = await label("tag-newsletter");
  const got = await read(id);
  expect(got.title).toBe(HEADLINE);
  expect(got.text).toContain(FIRST);
  expect(got.text).toContain(LAST);
  for (const left of ["Council", "morning email", "Hamilton", "taxi"]) expect(got.text).not.toContain(left);
  await expect(popup.locator(".list li")).toHaveCount(4);
});

test("skips hidden text and a transparent copy, and keeps paragraphs apart", async () => {
  const { page, id } = await label("hidden");
  const got = await read(id);
  expect(got.text).not.toContain("hidden sentence");
  expect(got.text.split(FIRST)).toHaveLength(2); // once, not twice
  expect(got.text).toContain(`${FIRST}\nThe cyclist, a man in his 30s`);
  // the marks are on the copy the reader can see
  const inGhost = await page.evaluate(() =>
    [...CSS.highlights.entries()]
      .filter(([k]) => k.startsWith("cfl-"))
      .flatMap(([, h]) => [...h])
      .some((r) => (r as Range).startContainer.parentElement?.closest(".ghost")),
  );
  expect(inGhost).toBe(false);
});

const HIDE: [how: string, css: string][] = [
  ["display: none", "#last { display: none; }"],
  ["visibility: hidden", "#last { visibility: hidden; }"],
  ["a closed <details>", ""],
];
for (const [how, css] of HIDE) {
  test(`says so, and leaves the page where it is, when a clicked sentence is now hidden by ${how}`, async () => {
    const { page, popup } = await label("fold");
    if (css) await page.addStyleTag({ content: css });
    else await page.locator("summary").click();
    await expect(page.locator("#last")).toBeHidden();
    await page.evaluate(() => scrollTo(0, 1000));
    await popup.locator(".list li", { hasText: LAST }).locator("button.row").click();
    await expect(popup.getByText("We couldn't find this sentence on the page.")).toBeVisible({ timeout: 5000 });
    await page.waitForTimeout(500); // a scroll would have started by now
    expect(await page.evaluate(() => scrollY)).toBe(1000);
  });
}

for (const [how, css] of [
  ["is see-through until it is on screen", "#last { opacity: 0; }"],
  ["is in an element with no box of its own", "#last { display: contents; }"],
]) {
  test(`still scrolls to a clicked sentence that ${how}`, async () => {
    const { page, popup } = await label("fold");
    await page.addStyleTag({ content: css });
    await popup.locator(".list li", { hasText: LAST }).locator("button.row").click();
    await expect.poll(() => page.evaluate(() => scrollY), { timeout: 5000 }).toBeGreaterThan(1000);
    await expect(popup.getByText("We couldn't find this sentence on the page.")).toHaveCount(0);
  });
}

test("opens the card and does not follow the link when marked words are inside a link (bug 8)", async () => {
  const { page, id } = await label("link");
  const url = page.url();
  const at = await page.evaluate(() => {
    const ranges = [...CSS.highlights.entries()].filter(([k]) => k.startsWith("cfl-")).flatMap(([, h]) => [...h]) as Range[];
    const r = ranges.find((x) => x.startContainer.parentElement?.closest("a"))!;
    const box = r.getClientRects()[0];
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
  expect(page.url()).toBe(url);
  await page.keyboard.press("Escape");
  expect(await cardText(id)).toEqual([]);
});

// The boxes on screen of each marked phrase whose text contains `words`, line by line.
const lines = (page: Page, words: string) =>
  page.evaluate(
    (w) =>
      ([...CSS.highlights.entries()].filter(([k]) => k.startsWith("cfl-")).flatMap(([, h]) => [...h]) as Range[])
        .filter((r) => String(r).includes(w))
        .flatMap((r) => [...r.getClientRects()].map((b) => ({ left: b.left, right: b.right, top: b.top, bottom: b.bottom }))),
    words,
  );

test("opens the card for a click anywhere on marked words, and only there", async () => {
  const { page, id } = await label("quote");
  await page.bringToFront();
  await page.evaluate(() => addEventListener("click", () => document.body.append("*")));
  const reached = () => page.evaluate(() => document.body.textContent!.split("*").length - 1);
  const quote = await lines(page, "The driver struck");
  expect(quote.length).toBeGreaterThan(2); // it wraps
  for (const b of quote) {
    const [x, y] = [(b.left + b.right) / 2, (b.top + b.bottom) / 2];
    for (const at of [[b.left + 0.1, y], [b.right - 0.1, y], [x, b.top + 0.1], [x, b.bottom - 0.1]]) {
      await page.mouse.click(at[0], at[1]);
      expect(await cardText(id), JSON.stringify({ at, b })).not.toEqual([]);
      await page.keyboard.press("Escape");
    }
  }
  expect(await reached()).toBe(0);
  // the blank space after each line
  for (const [i, b] of quote.entries()) {
    await page.mouse.click(Math.max(b.right, 600) + 60, (b.top + b.bottom) / 2);
    expect(await cardText(id)).toEqual([]);
    expect(await reached()).toBe(i + 1);
  }
});

test("leaves keyboard and scripted clicks to the page when marked words are in the window's corner", async () => {
  const { page, id } = await label("quote");
  await page.bringToFront();
  await page.evaluate(() => {
    document.getElementById("menu")!.addEventListener("click", (e) => (e.currentTarget as Element).append("*"));
    scrollTo(0, scrollY + document.getElementById("quote")!.getBoundingClientRect().top + 10);
  });
  const [first] = await lines(page, "The driver struck");
  expect(first.left <= 0 && first.top < 0 && first.bottom > 0).toBe(true);
  await page.locator("#menu").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await page.evaluate(() => document.getElementById("menu")!.click());
  expect(await page.locator("#menu").textContent()).toBe("Menu***");
  expect(await cardText(id)).toEqual([]);
});

test("leaves a click on something that covers marked words to the page", async () => {
  const { page, id } = await label("quote");
  await page.bringToFront();
  const [b] = await lines(page, "The driver struck");
  await page.evaluate((top) => {
    const bar = document.createElement("div");
    bar.id = "bar";
    bar.style.cssText = `position:fixed;left:0;top:${top - 10}px;width:100%;height:60px;background:#eee`;
    bar.addEventListener("click", () => (bar.dataset.clicked = "yes"));
    document.body.append(bar);
  }, b.top);
  await page.mouse.click(b.left + 40, (b.top + b.bottom) / 2);
  expect(await cardText(id)).toEqual([]);
  expect(await page.locator("#bar").getAttribute("data-clicked")).toBe("yes");
});

test("opens no card for the old story after the page puts new text in the same place", async () => {
  const { page, id } = await label("story");
  await page.bringToFront();
  await page.evaluate(() => {
    document.querySelector("article h1")!.firstChild!.nodeValue = "City council votes on new budget";
    for (const p of document.querySelectorAll("article p")) p.firstChild!.nodeValue = "Councillors voted on the budget on Tuesday.";
  });
  const boxes = await page.locator("article h1, article p").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
  for (const b of boxes) {
    for (const x of [b.left - 3, b.left, b.left + 2]) {
      await page.mouse.click(x, b.top + b.height / 2);
      expect(await cardText(id)).toEqual([]);
    }
  }
});

test("takes the headline from an h1 before the article, not the site name (bug 7)", async () => {
  expect((await read((await label("h1-outside")).id)).title).toBe(HEADLINE);
});

test("marks the headline itself, not the same words in a breadcrumb above it", async () => {
  const { page } = await label("breadcrumb");
  const markedIn = await page.evaluate(() =>
    ([...CSS.highlights.values()].flatMap((h) => [...h]) as Range[])
      .filter((r) => r.toString() === "pickup truck driver")
      .map((r) => r.startContainer.parentElement!.closest("h1, nav")!.tagName),
  );
  expect(markedIn).toEqual(["H1"]);
});

test("takes the headline from og:title when there is no h1", async () => {
  expect((await read((await label("og-title")).id)).title).toBe(HEADLINE);
});

for (const fixture of ["h1-aside", "h1-site-name", "h1-has-comments"]) {
  test(`takes the story's own h1 as the headline: ${fixture}`, async () => {
    const { popup, id } = await label(fixture);
    expect((await read(id)).title).toBe(HEADLINE);
    await expect(popup.locator(".status")).toHaveText("3 of 4 crash sentences show a driver doing the hitting.");
    await expect(popup.locator(".list li").first().locator(".part")).toHaveText("Headline");
  });
}

test("takes the headline from the page title without the site name", async () => {
  expect((await read((await label("title-suffix")).id)).title).toBe(HEADLINE);
});

for (const fixture of ["h1-br", "og-suffix"]) {
  test(`counts and marks the headline once: ${fixture}`, async () => {
    const { page, popup, id } = await label(fixture);
    expect((await read(id)).title).toBe(HEADLINE);
    await expect(popup.locator(".status")).toHaveText("3 of 4 crash sentences show a driver doing the hitting.");
    await expect(popup.locator(".list li")).toHaveCount(4);
    const marked = await page.evaluate(() => ([...CSS.highlights.values()].flatMap((h) => [...h]) as Range[]).map(String));
    expect(marked.sort()).toEqual(["A driver", "crash", "pickup truck driver", "the driver"]);
  });
}

test("keeps the whole og:title when the story repeats only a short part of it", async () => {
  const { page, id } = await label("og-suffix");
  const title = "Toronto | Cyclist struck by a driver on Queen Street";
  await page.evaluate((t) => document.querySelector("meta[property='og:title']")!.setAttribute("content", t), title);
  expect((await read(id)).title).toBe(title);
});

test("does not read a filled textarea or a text field", async () => {
  const { popup, id } = await label("textarea");
  const got = await read(id);
  expect(got.text).toContain(LAST);
  expect(got.text).not.toContain("draft comment");
  expect(got.text).not.toContain("text field");
  await expect(popup.locator(".list")).not.toContainText("draft comment");
});

for (const fixture of ["editable-article", "editable-parent", "editable-body"]) {
  test(`does not read an editable box that holds the main text (${fixture})`, async () => {
    const { page, popup, id } = await label(fixture);
    expect((await read(id)).text).not.toContain("private draft");
    await expect(popup.locator(".app")).toContainText("We couldn't find article text on this page.");
    expect(await marks(page)).toEqual([]);
  });
}

test("reads the story beside a longer editable box", async () => {
  const { popup, id } = await label("editable-beside");
  const got = await read(id);
  expect(got.title).toBe(HEADLINE);
  expect(got.text).toContain(FIRST);
  expect(got.text).toContain(LAST);
  expect(got.text).not.toContain("private draft");
  await expect(popup.locator(".list li")).toHaveCount(4);
});

test("clears the saved result and the badge when the page changes its address without loading", async () => {
  const { page, id } = await label("pushstate");
  expect(await saved(id)).not.toBeNull();
  await page.evaluate(() => history.pushState({}, "", "other-story.html"));
  await expect.poll(() => saved(id)).toBeNull();
  expect(await badge(id)).toBe("");
});

test("keeps the result, the badge and the Highlights choice while the reader stays on the page", async () => {
  const { page, popup, id } = await label("same-page");
  const count = await badge(id);
  expect(count).not.toBe("");
  await popup.getByRole("switch").click();
  await expect(popup.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await popup.close();
  const stays: [string, () => Promise<unknown>][] = [
    ["a #section link", () => page.getByRole("link", { name: "Jump to the background" }).click()],
    ["replaceState to the same address", () => page.evaluate(() => history.replaceState({ seen: 1 }, ""))],
    ["a frame that loads", () => page.locator("iframe").evaluate((f) => ((f as HTMLIFrameElement).src = "other.html"))],
  ];
  for (const [what, act] of stays) {
    await act();
    await page.waitForTimeout(500); // time for the background worker to react
    expect(await badge(id), what).toBe(count);
    expect(await saved(id), what).not.toBeNull();
  }
  const again = await openPopup(id);
  await expect(again.getByRole("switch")).toHaveAttribute("aria-checked", "false");
});

test("clears the result when a site that keeps its pages after # goes to another one", async () => {
  const { page, id } = await label("same-page", "", "#/story/1");
  expect(await saved(id)).not.toBeNull();
  await page.evaluate(() => (location.hash = "#/story/2"));
  await expect.poll(() => saved(id).then((r) => r === null), { timeout: 5000 }).toBe(true);
  expect(await badge(id)).toBe("");
});

test("labels a reloaded page again when the popup opens while the page is still busy", async () => {
  const { page, popup, id } = await label("same-page");
  await popup.close();
  await page.route("**/same-page.html", async (route) => {
    const r = await route.fetch();
    const body = (await r.text())
      .replace("on Monday night", "on Friday night")
      .replace("</body>", "<script>const t = Date.now(); while (Date.now() - t < 2000);</script></body>");
    await route.fulfill({ response: r, body });
  });
  await page.reload({ waitUntil: "commit" });
  const again = await openPopup(id);
  await expect(again.getByText("on Friday night")).toBeVisible();
  await expect(again.getByText("on Monday night")).toHaveCount(0);
});

test("clears the result and the badge on a reload, on another ?query and on another page", async () => {
  const leaves: [string, (page: Page) => Promise<unknown>][] = [
    ["reload", (page) => page.reload()],
    ["link to the same address", (page) => page.evaluate(() => location.assign(location.href))],
    ["another ?query", (page) => page.evaluate(() => history.replaceState({}, "", "?page=2"))],
    ["another page", (page) => page.goto(`${base}/other.html`)],
  ];
  for (const [what, act] of leaves) {
    const { page, id } = await label("same-page");
    expect(await saved(id), what).not.toBeNull();
    await act(page);
    await expect.poll(() => saved(id).then((r) => r === null), { message: what, timeout: 5000 }).toBe(true);
    expect(await badge(id), what).toBe("");
    await closeTabs(context, ext);
  }
});

test("saves, sets and marks nothing when the tab moves on while the labeler works (bug 13)", async () => {
  await unloadLabeler(ext);
  const page = await context.newPage();
  await page.goto(`${base}/story.html`);
  const id = await tabId(page);
  const popup = await openPopup(id);
  await expect(popup.getByText(/^Reading this page…/)).toBeVisible();
  await page.waitForTimeout(300); // the page has been read; the labeler is still loading
  await page.goto(`${base}/other.html`);
  await expect(popup.getByText("The page changed before we finished. Click the icon again on the page you want.")).toBeVisible();
  expect(await saved(id)).toBeNull();
  expect(await badge(id)).toBe("");
  expect(await marks(page)).toEqual([]);
});

const MESSAGES: [fixture: string, message: string][] = [
  ["baseball", NONE],
  ["car-only", "This looks like a crash story, but we didn't find a sentence about someone walking or cycling being hit."],
  ["french", "This page is in French. This tool reads English only."],
  ["short", "We couldn't find article text on this page."],
];
test("reads a page whose language code is a mistaken spelling of English, and still refuses French", async () => {
  const openAs = async (lang: string) => {
    const page = await context.newPage();
    await page.goto(`${base}/story.html?${lang}`);
    await page.evaluate((l) => (document.documentElement.lang = l), lang);
    const id = await tabId(page);
    return { page, id, popup: await openPopup(id) };
  };
  const { page, id, popup } = await openAs("en_US");
  await expect(popup.locator(".status")).toHaveText("3 of 4 crash sentences show a driver doing the hitting.");
  const codes: [written: string, read: string][] = [
    ["en_GB", "en"],
    [" en-US ", "en"],
    ["eng", "en"],
    ["English", "en"],
    ["{{lang}}", "en"],
    ["", "en"],
    ["fr_CA", "fr"],
    ["FR", "fr"],
    ["es-419", "es"],
    ["zh_Hant_TW", "zh"],
    ["Deutsch", "deutsch"],
  ];
  for (const [written, code] of codes) {
    await page.evaluate((l) => (document.documentElement.lang = l), written);
    expect((await read(id)).lang, written).toBe(code);
  }
  const french = await openAs("fr_CA");
  await expect(french.popup.locator(".status")).toHaveText("This page is in French. This tool reads English only.");
});

for (const [fixture, message] of MESSAGES) {
  test(`gives the message for ${fixture}, with no badge, marks or saved result`, async () => {
    const { page, popup, id } = await label(fixture);
    await expect(popup.locator(".status")).toHaveText(message);
    await expect(popup.locator(".list")).toHaveCount(0);
    expect(await saved(id)).toBeNull();
    expect(await badge(id)).toBe("");
    expect(await marks(page)).toEqual([]);
  });
}

// Marked words that are still on the page: a range collapses when the page removes its text.
const wordsMarked = (page: Page) =>
  page.evaluate(() => ([...CSS.highlights.values()].flatMap((h) => [...h]) as Range[]).filter((r) => !r.collapsed).length);

test("reopening the popup puts the marks back when the page has redrawn its article", async () => {
  const { page, popup, id } = await label("rows");
  await expect.poll(() => wordsMarked(page)).toBeGreaterThan(0);
  const before = await wordsMarked(page);
  await popup.close();
  await page.setViewportSize({ width: 700, height: 260 });
  await page.evaluate(() => {
    const article = document.querySelector("article")!;
    article.innerHTML = article.innerHTML;
    scrollTo(0, 40);
  });
  expect(await wordsMarked(page)).toBe(0);
  const again = await openPopup(id);
  await expect.poll(() => wordsMarked(page), { timeout: 5000 }).toBe(before);
  await page.waitForTimeout(500); // a smooth scroll would have started
  expect(await page.evaluate(() => scrollY)).toBe(40);
  await again.locator(".list li").nth(1).locator("button.row").click();
  await expect.poll(() => page.evaluate(() => scrollY)).not.toBe(40);
  await expect(again.getByText("We couldn't find this sentence on the page.")).toHaveCount(0);
});

test("reopening the popup says how many sentences are no longer on the page", async () => {
  const { page, popup, id } = await label("story");
  await popup.close();
  await page.evaluate(() => document.querySelector("article p")!.remove());
  const again = await openPopup(id);
  await expect(again.getByText("1 of 4 sentences couldn't be marked on the page.")).toBeVisible({ timeout: 5000 });
});

test("reopening the popup leaves an open card open, and Highlights off when it was off", async () => {
  const { page, popup, id } = await label("story");
  await popup.close();
  await page.bringToFront();
  const at = await page.evaluate(() => {
    const b = ([...CSS.highlights.values()].flatMap((h) => [...h]) as Range[])[0].getClientRects()[0];
    return { x: b.left + 4, y: b.top + b.height / 2 };
  });
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
  const again = await openPopup(id);
  await expect(again.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  await page.waitForTimeout(500);
  expect((await cardText(id)).length).toBeGreaterThan(0);
  await again.getByRole("switch").click();
  await expect(again.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await again.close();
  const off = await openPopup(id);
  await expect(off.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await page.waitForTimeout(500);
  expect(await wordsMarked(page)).toBe(0);
});

test("reopening the popup leaves an open card open when a sentence has no place on the page", async () => {
  const { page, popup, id } = await label("og-title");
  await expect(popup.getByText("1 of 4 sentences couldn't be marked on the page.")).toBeVisible();
  await popup.close();
  await page.bringToFront();
  const at = await page.evaluate(() => {
    const b = ([...CSS.highlights.values()].flatMap((h) => [...h]) as Range[])[0].getClientRects()[0];
    return { x: b.left + 4, y: b.top + b.height / 2 };
  });
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
  const again = await openPopup(id);
  await expect(again.getByText("1 of 4 sentences couldn't be marked on the page.")).toBeVisible();
  await page.waitForTimeout(500);
  expect((await cardText(id)).length).toBeGreaterThan(0);
});

test("gives the message for a page Chrome does not let extensions read", async () => {
  const page = await context.newPage();
  await page.goto("chrome://version");
  // Chrome withholds the address of this tab: it is the newest one
  const id = await ext.evaluate(async () => Math.max(...(await chrome.tabs.query({})).map((t) => t.id!)));
  const popup = await openPopup(id);
  await expect(popup.locator(".status")).toHaveText("Chrome doesn't let extensions read this page.");
});

test("deletes the saved result when a tab that Chrome put to sleep is closed", async () => {
  const { popup, id } = await label("story");
  await popup.close();
  expect(await saved(id)).not.toBeNull();
  // Chrome gives a discarded tab a new id
  const now = await ext.evaluate(async (tab) => (await chrome.tabs.discard(tab))!.id!, id);
  await ext.evaluate((tab) => chrome.tabs.remove(tab), now);
  const kept = () => ext.evaluate(async () => Object.keys(await chrome.storage.session.get(null)));
  await expect.poll(kept, { timeout: 5000 }).toEqual([]);
});

test("gives the message when the labeler cannot start", async () => {
  const { popup } = await label("story", "&fail=load");
  await expect(popup.getByText("This tool couldn't start.")).toBeVisible();
  await popup.getByText("Technical details").click();
  await expect(popup.locator(".status li")).toHaveText([
    "Error: ForcedByTheTest",
    "Step: loading the labeler",
    /^Crash Framing Labels \d+\.\d+\.\d+, Chrome \d+/,
    "This includes no page address and no page text.",
  ]);
});

test("labels the page after Try again, when the labeler did not start the first time", async () => {
  const { page, popup, id } = await label("story", "&fail=once");
  await expect(popup.getByText("This tool couldn't start.")).toBeVisible();
  expect(await saved(id)).toBeNull();
  expect(await marks(page)).toEqual([]);
  await popup.getByRole("button", { name: "Try again" }).click();
  await expect(popup.locator(".big")).toBeVisible();
  await expect(popup.getByText("This tool couldn't start.")).toHaveCount(0);
  await expect(popup.locator(".list li")).toHaveCount(4);
  await expect.poll(() => marks(page).then((m) => m.length)).toBeGreaterThan(0);
  expect(await badge(id)).not.toBe("");
  expect((await saved(id))?.url).toBe(page.url());
});

test("takes the mark colours from the page's background, not from the system theme", async () => {
  // a dark page, read by someone whose system is light
  const dark = await label("dark-page");
  const onDark = await marks(dark.page);
  expect(onDark.length).toBeGreaterThan(0);
  expect(onDark.every((name) => name.startsWith("cfl-dark-"))).toBe(true);
  await closeTabs(context, ext);
  // a light page, read by someone whose system is dark
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(`${base}/story.html`);
  const popup = await openPopup(await tabId(page));
  await expect(popup.locator(".big")).toBeVisible();
  await expect.poll(() => marks(page).then((m) => m.length)).toBeGreaterThan(0);
  expect((await marks(page)).some((name) => name.startsWith("cfl-dark-"))).toBe(false);
});

// The card and the marked words under the click, as boxes on screen.
const cardAndWords = (page: Page, at: { x: number; y: number }) =>
  page.evaluate(({ x, y }) => {
    const caret = document.caretRangeFromPoint(x, y)!;
    const words = ([...CSS.highlights.entries()].filter(([k]) => k.startsWith("cfl-")).flatMap(([, h]) => [...h]) as Range[])
      .filter((r) => r.isPointInRange(caret.startContainer, caret.startOffset))
      .map((r) => r.getBoundingClientRect().toJSON() as DOMRect);
    const card = document.getElementById("cfl-card")!.getBoundingClientRect().toJSON() as DOMRect;
    return { card, words, height: innerHeight };
  }, at);

for (const css of ["div:empty{display:none}", "div{position:relative!important}"]) {
  test(`the card shows beside the clicked words on a page with the style ${css}`, async () => {
    const { page, id } = await label("story");
    await page.addStyleTag({ content: css });
    await page.bringToFront();
    const at = await page.evaluate(() => {
      const b = ([...CSS.highlights.values()].flatMap((h) => [...h]) as Range[])[0].getClientRects()[0];
      return { x: b.left + 4, y: b.top + b.height / 2 };
    });
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
    const { card, words } = await cardAndWords(page, at);
    expect(card.height).toBeGreaterThan(40);
    expect(card.width).toBe(300);
    expect(card.left).toBeCloseTo(at.x, 0);
    expect(card.top).toBeCloseTo(Math.max(...words.map((w) => w.bottom)) + 8, 0);
  });
}

test("the card never covers the clicked words, in a short window and at the bottom of one", async () => {
  const { page, id } = await label("rows");
  await page.bringToFront();
  for (const height of [700, 260]) {
    await page.setViewportSize({ width: 700, height });
    const points = await page.evaluate(() =>
      ([...CSS.highlights.entries()].filter(([k]) => k.startsWith("cfl-")).flatMap(([, h]) => [...h]) as Range[])
        .map((r) => r.getClientRects()[0])
        .filter((b) => b.top > 0 && b.bottom < innerHeight)
        .map((b) => ({ x: b.left + Math.min(b.width / 2, 8), y: b.top + b.height / 2 })),
    );
    expect(points.length).toBeGreaterThan(2);
    for (const at of points) {
      await page.mouse.click(at.x, at.y);
      await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
      const { card, words, height: h } = await cardAndWords(page, at);
      expect(words.length).toBeGreaterThan(0);
      expect(card.height).toBeGreaterThan(40);
      for (const w of words) expect(card.bottom <= w.top || card.top >= w.bottom, JSON.stringify({ card, w })).toBe(true);
      expect(card.top).toBeGreaterThanOrEqual(0);
      expect(card.bottom).toBeLessThanOrEqual(h);
      await page.keyboard.press("Escape");
      await expect.poll(() => cardText(id).then((c) => c.length)).toBe(0);
    }
  }
});

test("selecting marked words opens no card, and a click on them does, whatever is selected", async () => {
  const { page, id } = await label("story");
  await page.bringToFront();
  const b = await page.evaluate(() => {
    const ranges = [...CSS.highlights.entries()].filter(([k]) => k.startsWith("cfl-")).flatMap(([, h]) => [...h]) as Range[];
    return ranges.find((r) => r.startContainer.parentElement?.closest("p"))!.getClientRects()[0].toJSON() as DOMRect;
  });
  const y = b.top + b.height / 2;
  const selected = () => page.evaluate(() => String(getSelection()));
  await page.mouse.move(b.left + 2, y);
  await page.mouse.down();
  await page.mouse.move(b.right - 2, y, { steps: 5 });
  await page.mouse.up();
  expect((await selected()).length).toBeGreaterThan(3);
  expect(await cardText(id)).toEqual([]);

  // text elsewhere, then the story with the marked words in it
  for (const css of ["header h1", "article"]) {
    await page.evaluate((s) => getSelection()!.selectAllChildren(document.querySelector(s)!), css);
    expect(await selected()).not.toBe("");
    await page.waitForTimeout(600); // not a double click
    await page.mouse.click(b.left + b.width / 2, y);
    expect(await cardText(id), css).not.toEqual([]);
    await page.keyboard.press("Escape");
    expect(await cardText(id)).toEqual([]);
  }
});

test("Escape closes the card on a page that stops keys from reaching the document", async () => {
  const page = await context.newPage();
  await page.addInitScript(() => window.addEventListener("keydown", (e) => e.stopPropagation(), true));
  await page.goto(`${base}/rows.html`);
  const id = await tabId(page);
  const popup = await openPopup(id);
  await expect(popup.locator(".big")).toBeVisible();
  await expect.poll(() => marks(page).then((m) => m.length)).toBeGreaterThan(0);
  await page.bringToFront();
  const at = await page.evaluate(() => {
    const b = ([...CSS.highlights.values()].flatMap((h) => [...h]) as Range[])[0].getClientRects()[0];
    return { x: b.left + 4, y: b.top + b.height / 2 };
  });
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => cardText(id).then((c) => c.length)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect.poll(() => cardText(id).then((c) => c.length)).toBe(0);
});

test("leaves Ctrl, Cmd, Shift and Alt clicks on a marked link to the browser", async () => {
  const { page, id } = await label("link");
  await page.bringToFront();
  const at = await page.evaluate(() => {
    const ranges = [...CSS.highlights.entries()].filter(([k]) => k.startsWith("cfl-")).flatMap(([, h]) => [...h]) as Range[];
    const b = ranges.find((r) => r.startContainer.parentElement?.closest("a"))!.getClientRects()[0];
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  });
  const clickWith = async (key: string) => {
    await page.keyboard.down(key);
    await page.mouse.click(at.x, at.y);
    await page.keyboard.up(key);
  };
  const opened = context.waitForEvent("page", { timeout: 10_000 });
  await clickWith("Control");
  await (await opened).waitForURL(`${base}/other.html`);
  expect(await cardText(id)).toEqual([]);
  // the others open a window, download or follow the link: only see that the page gets the click whole
  await page.bringToFront();
  await page.evaluate(() =>
    addEventListener("click", (e) => {
      document.body.append(e.defaultPrevented ? "(stopped)" : "(whole)");
      e.preventDefault();
    }),
  );
  for (const key of ["Meta", "Shift", "Alt"]) await clickWith(key);
  expect(await page.evaluate(() => document.body.textContent!.match(/\((whole|stopped)\)/g))).toEqual(["(whole)", "(whole)", "(whole)"]);
  expect(await cardText(id)).toEqual([]);
});

test("says so when a clicked sentence cannot be found on the page (bug 9)", async () => {
  const { page, popup } = await label("story");
  await page.evaluate(() => document.querySelector("article p")!.remove());
  await popup.locator(".list li").nth(2).locator("button.row").click();
  await expect(popup.getByText("We couldn't find this sentence on the page.")).toHaveCount(0);
  await popup.locator(".list li").nth(1).locator("button.row").click();
  await expect(popup.getByText("We couldn't find this sentence on the page.")).toBeVisible();
});

// Whatever part of a page scrolls, a clicked sentence must end up where the reader can see it.
const SCROLLERS: [name: string, css: string, top?: number][] = [
  // the window: the sentence lands a third of the way down
  ["the window", "", 1 / 3],
  ["the window, with overflow set on body", "html, body { height: 100%; } body { overflow-y: auto; }", 1 / 3],
  ["body", "html, body { height: 100%; margin: 0; overflow-x: hidden; }"],
  ["main", "html, body { height: 100%; margin: 0; } main { height: 100%; overflow-y: auto; }"],
  ["a box further down a page that scrolls too", "main { height: 400px; margin: 1500px 0; overflow-y: auto; }"],
];
for (const [name, css, top] of SCROLLERS) {
  test(`scrolls to a clicked sentence at the end of a tall paragraph when the scroller is ${name}`, async () => {
    const { page, popup } = await label("long-story");
    await page.setViewportSize({ width: 1000, height: 700 });
    await page.addStyleTag({ content: `${css} /**/` });
    // where the sentence is, and whether it is on screen and not cut off by a box around it
    const sentence = () =>
      page.evaluate((text) => {
        const p = document.getElementById("long")!;
        const node = p.firstChild as Text;
        const range = document.createRange();
        range.setStart(node, node.data.indexOf(text));
        range.setEnd(node, node.data.indexOf(text) + text.length);
        const box = range.getBoundingClientRect();
        const seen = [box.top + 2, box.bottom - 2].every((y) => document.elementFromPoint(box.left + 5, y) === p);
        return { top: box.top / innerHeight, seen };
      }, LAST);
    expect((await sentence()).seen).toBe(false);
    await popup.locator(".list li", { hasText: LAST }).locator("button.row").click();
    await expect.poll(async () => (await sentence()).seen, { timeout: 5000 }).toBe(true);
    if (top) await expect.poll(async () => (await sentence()).top, { timeout: 5000 }).toBeCloseTo(top, 2);
  });
}

test("the manifest check fails on the test build, so it cannot be zipped", () => {
  let output = "";
  try {
    execFileSync("node", [join(here, "..", "scripts", "check-manifest.mjs"), dist], { stdio: "pipe" });
  } catch (e) {
    output = String((e as { stderr: Buffer }).stderr);
  }
  expect(output).toContain("manifest has host_permissions");
  expect(output).toContain("contains the test hook marker");
});

test("the flash on a clicked sentence ends when another is clicked right after it, on a dark and a light background", async () => {
  const { page, popup } = await label("dark-top");
  const flashes = async () => (await marks(page)).filter((name) => name.endsWith("flash"));
  const click = (text: string) => popup.locator(".list li", { hasText: text }).locator("button.row").click();
  await click(LAST);
  await expect.poll(flashes, { timeout: 5000 }).toEqual(["cfl-flash"]);
  await click(HEADLINE);
  await expect.poll(flashes, { timeout: 5000 }).toContain("cfl-dark-flash");
  await expect.poll(flashes, { timeout: 5000 }).toEqual([]);
});

import accuracyFile from "../accuracy.json";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Browser, Saved } from "../browser";
import * as copy from "../copy";
import { type Labeled, type Labeler, LabelerError, type Report, type ScoredSentence } from "../labeler";
import { marksFor, tagged } from "../marks";
import { PageError } from "../pageText";
import { App } from "./App";
import fixture from "./fixture.json";

// fixture.json is written by tests/test_score_summary.py from nlp/score.py: one sentence in
// every row, one driver sentence, one unclear and one quoted, and a headline.
const labeled = fixture as unknown as Report;
const { n, shown } = copy.counts(labeled.summary);
const MAIN = copy.mainLine(n, shown);
const tab = { id: 7, url: "https://news.example/crash" };
const none: Labeled = { page: "none", sentences: [], summary: null };
const carOnly: Labeled = { page: "car_only", sentences: [], summary: null };
const TEXT = "A cyclist was struck by a pickup truck on Bloor Street on Monday night. ".repeat(4);

function fakeBrowser(over: Partial<Browser> = {}): Browser {
  return {
    activeTab: vi.fn(async () => tab),
    readPage: vi.fn(async () => ({ title: "t", text: TEXT, lang: "en", kind: "html" as const })),
    currentUrl: vi.fn(async () => tab.url as string | null),
    clearBadge: vi.fn(async () => {}),
    load: vi.fn(async () => null),
    save: vi.fn(async () => {}),
    setBadge: vi.fn(async () => {}),
    highlight: vi.fn(async (_t, s) => ({ found: s.length, total: s.length })),
    scrollTo: vi.fn(async () => true),
    clearHighlights: vi.fn(async () => {}),
    openHelp: vi.fn(),
    version: () => "9.9.9",
    ...over,
  };
}

type Fake = (() => Labeler) & { score: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> };

// A labeler factory, as the popup takes it. Each result is used for one start, the last
// one for every later start.
function labeler(...results: (Labeled | Error)[]): Fake {
  const score = vi.fn();
  const stop = vi.fn();
  let started = 0;
  const start = vi.fn(() => {
    const result = results[Math.min(started++, results.length - 1)];
    score.mockImplementation(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)));
    return { score, stop };
  });
  return Object.assign(start, { score, stop }) as unknown as Fake;
}

// A report of the given sentences. The popup reads only the counts of each part.
function report(sentences: ScoredSentence[]): Report {
  const part = (name: "headline" | "body") => {
    const counted = sentences.filter((s) => s.part === name && !s.quoted && !s.patterns.unclear);
    return { n: counted.length, k: counted.filter((s) => s.patterns.driver_not_agent).length };
  };
  return { page: "report", sentences, summary: { body: part("body"), headline: part("headline") } } as unknown as Report;
}
const by = (start: string) => labeled.sentences.find((s) => s.text.startsWith(start))!;
// the story of the brief: a headline and one sentence, neither showing a driver
const two = report([by("Cyclist struck by streetcar"), by("A cyclist was struck by a white")]);

const rowOf = (start: string) => screen.getByRole("button", { name: new RegExp(start.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) });
const toggle = () => screen.getByRole("switch", { name: "Highlights" });

// The tool's own text on first view: everything but the article's sentences and the opened
// explanation, one entry per piece of text.
function ownText(): string[] {
  const app = document.querySelector(".app")!.cloneNode(true) as HTMLElement;
  for (const el of app.querySelectorAll("style, .text, .detail, [aria-hidden]")) el.remove();
  const walker = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
  const out: string[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent?.trim()) out.push(n.textContent.trim());
  return out;
}

afterEach(cleanup);

it("labels the page on open: one count with the headline in it, badge, saved result and marks", async () => {
  const b = fakeBrowser();
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText(MAIN)).toBeTruthy();
  // seven counted sentences in the article text and the headline
  expect(MAIN).toBe("1 of 8 crash sentences shows a driver doing the hitting.");
  expect(copy.badgeText(labeled.summary)).toBe("1/8");
  expect(b.setBadge).toHaveBeenCalledWith(tab, labeled);
  expect(b.save).toHaveBeenCalledWith(tab, { url: tab.url, labeled, highlights: true });
  const sent = vi.mocked(b.highlight).mock.calls[0][1];
  expect(sent.map((s) => s.marks)).toEqual(labeled.sentences.map(marksFor));
});

it("lists as many counted sentences as the main line counts", async () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser()} />);
  await screen.findByText(MAIN);
  const list = screen.getByRole("region", { name: "Crash sentences" });
  expect(list.querySelectorAll(":scope > ol > li")).toHaveLength(n);
  expect(n).toBe(8);
});

it("puts the main line first in a live region", async () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser()} />);
  const main = await screen.findByText(MAIN);
  expect(main.closest("[aria-live=polite]")).toBeTruthy();
});

it("first view of a two-sentence story: at most 35 words of the tool's own text", async () => {
  render(<App startLabeler={labeler(two)} browser={fakeBrowser()} />);
  await screen.findByText("Neither of the 2 crash sentences shows a driver doing the hitting.");
  const words = ownText().join(" ").split(/\s+/);
  expect(ownText()).toEqual([
    "Crash Framing Labels",
    "Highlights",
    "About",
    "Neither of the 2 crash sentences shows a driver doing the hitting.",
    "Headline",
    "Vehicle shown hitting",
    "Vehicle shown hitting",
  ]);
  expect(words.length).toBeLessThanOrEqual(35);
});

it("first view: no fact appears twice, apart from the sentence tags", async () => {
  for (const story of [two, labeled]) {
    render(<App startLabeler={labeler(story)} browser={fakeBrowser()} />);
    await screen.findByText(/a driver doing the hitting\.$/);
    const app = document.querySelector(".app")!;
    const tags = [...app.querySelectorAll(".tag")].map((t) => t.textContent);
    const lines = ownText().filter((l) => !tags.includes(l));
    expect(new Set(lines).size).toBe(lines.length);
    // one count: nothing but the main line speaks of the count, the headline or the article text
    const text = lines.join(" | ");
    expect(text.match(/driver doing the hitting/g)).toHaveLength(1);
    expect(text).not.toMatch(/Headline:|article text|How .* worded|counted,|experiments|fault|mistakes/i);
    // the opened explanation says nothing the main line says
    expect(app.querySelector(".detail")!.textContent).not.toMatch(/crash sentences?/);
    cleanup();
  }
});

it("has no first-run note, experiments line, marked-words instruction, rows or researcher details", async () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser()} />);
  await screen.findByText(MAIN);
  expect(document.body.textContent).not.toMatch(/Got it|In two experiments|Marked words|Researcher details|Show in article|What this means|A clearer way/);
  expect(screen.queryAllByRole("heading")).toHaveLength(1);
  expect(document.querySelectorAll(".app details")).toHaveLength(0);
});

it("opens the first sentence without scrolling the page, and only that one", async () => {
  const b = fakeBrowser();
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  await screen.findByText(MAIN);
  const rows = within(screen.getByRole("region", { name: "Crash sentences" })).getAllByRole("button");
  expect(rows.map((r) => r.getAttribute("aria-expanded"))).toEqual(["true", ...Array(n).fill("false")]);
  expect(screen.getByText("This sentence shows “streetcar” doing the hitting.")).toBeTruthy();
  expect(b.scrollTo).not.toHaveBeenCalled();
});

it("one control per sentence: a click scrolls the article to it and opens its explanation", async () => {
  const b = fakeBrowser();
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  await screen.findByText(MAIN);
  const row = rowOf("A cyclist was struck near Spadina");
  expect(within(row.closest("li")!).getAllByRole("button")).toHaveLength(1);
  fireEvent.click(row);
  await waitFor(() => expect(b.scrollTo).toHaveBeenCalledWith(tab, labeled.sentences.indexOf(by("A cyclist was struck near"))));
  expect(row.getAttribute("aria-expanded")).toBe("true");
  const detail = document.getElementById(row.getAttribute("aria-controls")!)!;
  expect([...detail.querySelectorAll("p")].map((p) => p.textContent)).toEqual([
    "We didn't find a word in this sentence for who or what did the hitting. This tool can miss some.",
    "Say who or what hit the cyclist, if it's known.",
  ]);
  expect(detail.textContent).not.toMatch(/Suggested wording|A driver struck/);
  // the one that was open is closed, and a second click closes this one without scrolling
  expect(rowOf("Cyclist struck by streetcar").getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(row);
  expect(row.getAttribute("aria-expanded")).toBe("false");
  expect(b.scrollTo).toHaveBeenCalledTimes(1);
});

it("shows a suggestion only when it has a rewritten sentence", async () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser()} />);
  await screen.findByText(MAIN);
  // the headline's suggestion is a note with no rewrite
  expect(by("Cyclist struck by streetcar").suggestions[0].rewrite).toBeNull();
  expect(document.querySelector(".detail")!.textContent).not.toMatch(/Suggested wording|Say who did what/);
});

it("gives each sentence its tags and marks the words they rest on", async () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser()} />);
  await screen.findByText(MAIN);
  for (const s of labeled.sentences.filter((s) => !s.quoted && !s.patterns.unclear)) {
    const row = rowOf(s.text);
    expect([...row.querySelectorAll(".tag")].map((t) => t.textContent)).toEqual(tagged(s).map((t) => t.title));
    expect(row.querySelector(".text")!.textContent).toBe(s.text);
    for (const m of marksFor(s)) {
      expect([...row.querySelectorAll(`mark.cfl-${m.tag}`)].map((e) => e.textContent).join("")).toBe(s.text.slice(m.start, m.end));
    }
  }
  expect(rowOf("Cyclist struck by streetcar").querySelector(".part")!.textContent).toBe("Headline");
});

it("shows a tag's accuracy warning only inside an opened sentence that carries it", async () => {
  const acc = accuracyFile as copy.Accuracy;
  const warning = copy.tagWarning("vru_as_actor", acc)!;
  expect(warning).toMatch(/^We often get this tag wrong\. We could check only \d+ sentences\.$/);
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser()} />);
  await screen.findByText(MAIN);
  expect(document.body.textContent).not.toContain(warning);
  fireEvent.click(rowOf("A cyclist collided with a car"));
  expect(await screen.findByText(warning)).toBeTruthy();
  fireEvent.click(rowOf("A cyclist was struck by a white"));
  await waitFor(() => expect(document.body.textContent).not.toContain(warning));
  expect(copy.tagWarning("driver_as_vehicle", acc)).toBeNull();
});

it("puts the uncounted sentences in one collapsed line at the bottom", async () => {
  const b = fakeBrowser();
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  await screen.findByText(MAIN);
  const line = screen.getByRole("button", { name: "2 not counted" });
  expect(line.getAttribute("aria-expanded")).toBe("false");
  expect(document.body.textContent).not.toContain("Something hit a cyclist");
  expect(line.compareDocumentPosition(rowOf("A cyclist was killed in an accident")) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  fireEvent.click(line);
  expect(line.getAttribute("aria-expanded")).toBe("true");
  expect([...rowOf("Something hit a cyclist").querySelectorAll(".tag")].map((t) => t.textContent)).toEqual(["Unclear"]);
  const quote = rowOf("“A cyclist was hit,”");
  expect([...quote.querySelectorAll(".tag")].map((t) => t.textContent)).toEqual(["Quote"]);
  fireEvent.click(quote);
  await waitFor(() => expect(b.scrollTo).toHaveBeenCalledWith(tab, labeled.sentences.indexOf(by("“A cyclist was hit,”"))));
  expect(screen.getByText("Inside quotation marks. These are a source's words, so the sentence is not counted.")).toBeTruthy();
});

it("has no uncounted line when every sentence is counted", async () => {
  render(<App startLabeler={labeler(two)} browser={fakeBrowser()} />);
  await screen.findByText(/^Neither of the 2/);
  expect(screen.queryByText(/not counted/)).toBeNull();
});

it("nothing countable: says how many were found and lists them, with no collapsed line and no badge number", async () => {
  const story = report([by("Something hit a cyclist"), by("“A cyclist was hit,”")]);
  render(<App startLabeler={labeler(story)} browser={fakeBrowser()} />);
  expect(await screen.findByText("We found 2 crash sentences, but couldn't count them.")).toBeTruthy();
  expect(screen.queryByText(/not counted$/)).toBeNull();
  const rows = within(screen.getByRole("region", { name: "Crash sentences" })).getAllByRole("button");
  expect(rows.map((r) => r.querySelector(".tag")!.textContent)).toEqual(["Unclear", "Quote"]);
  expect(rows[0].getAttribute("aria-expanded")).toBe("true");
  expect(copy.badgeText(story.summary)).toBe("");
  expect(copy.badgeTitle(story.summary)).toBe(copy.DEFAULT_TITLE);
});

it("counts a story whose only crash sentence is its headline", async () => {
  const story = report([by("Cyclist struck by streetcar")]);
  render(<App startLabeler={labeler(story)} browser={fakeBrowser()} />);
  expect(await screen.findByText("The 1 crash sentence doesn't show a driver doing the hitting.")).toBeTruthy();
  expect(copy.badgeText(story.summary)).toBe("0/1");
});

it("restores a saved result without labeling again", async () => {
  const saved: Saved = { url: tab.url, labeled, highlights: true };
  const l = labeler(labeled);
  const b = fakeBrowser({ load: vi.fn(async () => saved) });
  render(<App startLabeler={l} browser={b} />);
  expect(await screen.findByText(MAIN)).toBeTruthy();
  expect(l.score).not.toHaveBeenCalled();
  // the marks are put back only if they are gone
  await waitFor(() => expect(b.highlight).toHaveBeenCalledTimes(1));
  expect(b.highlight).toHaveBeenCalledWith(tab, expect.anything(), true);
});

it("marks nothing for a saved result with highlights off, or when the tab has moved on", async () => {
  const load = (highlights: boolean) => vi.fn(async () => ({ url: tab.url, labeled, highlights }));
  const off = fakeBrowser({ load: load(false) });
  render(<App startLabeler={labeler(labeled)} browser={off} />);
  await screen.findByText(MAIN);
  expect(toggle().getAttribute("aria-checked")).toBe("false");
  cleanup();
  const moved = fakeBrowser({ load: load(true), currentUrl: vi.fn(async () => "https://news.example/other") });
  render(<App startLabeler={labeler(labeled)} browser={moved} />);
  await screen.findByText(copy.MSG.changed);
  expect(off.highlight).not.toHaveBeenCalled();
  expect(moved.highlight).not.toHaveBeenCalled();
});

it("turns highlights off and on with the switch, and puts them back when a sentence is clicked", async () => {
  const b = fakeBrowser();
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  await screen.findByText(MAIN);
  expect(toggle().getAttribute("aria-checked")).toBe("true");
  fireEvent.click(toggle());
  await waitFor(() => expect(b.clearHighlights).toHaveBeenCalledWith(tab));
  expect(b.save).toHaveBeenLastCalledWith(tab, { url: tab.url, labeled, highlights: false });
  await waitFor(() => expect(toggle().getAttribute("aria-checked")).toBe("false"));
  fireEvent.click(toggle());
  await waitFor(() => expect(b.highlight).toHaveBeenCalledTimes(2));
  expect(b.save).toHaveBeenLastCalledWith(tab, { url: tab.url, labeled, highlights: true });
  await waitFor(() => expect(toggle().getAttribute("aria-checked")).toBe("true"));
  fireEvent.click(toggle());
  await waitFor(() => expect(toggle().getAttribute("aria-checked")).toBe("false"));
  fireEvent.click(rowOf("A driver struck a cyclist"));
  await waitFor(() => expect(b.scrollTo).toHaveBeenCalledWith(tab, 1));
  expect(b.highlight).toHaveBeenCalledTimes(3);
  expect(toggle().getAttribute("aria-checked")).toBe("true");
});

it("has no highlights switch when there is nothing to mark", async () => {
  render(<App startLabeler={labeler(none)} browser={fakeBrowser()} />);
  await screen.findByText(copy.MSG.none);
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.getByRole("button", { name: "About" })).toBeTruthy();
});

it("reports sentences it could not mark on the page", async () => {
  const b = fakeBrowser({ highlight: vi.fn(async () => ({ found: 3, total: 5 })) });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText(`2 of ${labeled.sentences.length} sentences couldn't be marked on the page.`)).toBeTruthy();
});

it("still shows the result when marking the page fails", async () => {
  const b = fakeBrowser({ highlight: vi.fn(() => Promise.reject(new Error("Frame https://news.example was removed"))) });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  const s = labeled.sentences.length;
  expect(await screen.findByText(`${s} of ${s} sentences couldn't be marked on the page.`)).toBeTruthy();
  expect(screen.getByText(MAIN)).toBeTruthy();
  expect(document.body.textContent).not.toContain("news.example");
});

it("says once that no crash involving someone walking or cycling was found (bugs 1, 17)", async () => {
  const b = fakeBrowser();
  render(<App startLabeler={labeler(none)} browser={b} />);
  const msg = "No crash involving someone walking or cycling found on this page.";
  expect(await screen.findAllByText(msg)).toHaveLength(1);
  expect(document.body.textContent).not.toMatch(/No crash-describing sentences/);
  expect(b.save).not.toHaveBeenCalled();
  expect(b.setBadge).not.toHaveBeenCalled();
  expect(b.highlight).not.toHaveBeenCalled();
  expect(b.clearBadge).toHaveBeenCalledWith(tab);
});

it("has its own message for a crash story with no pedestrian or cyclist found", async () => {
  const b = fakeBrowser();
  render(<App startLabeler={labeler(carOnly)} browser={b} />);
  expect(
    await screen.findByText(
      "This looks like a crash story, but we didn't find a sentence about someone walking or cycling being hit.",
    ),
  ).toBeTruthy();
  expect(b.save).not.toHaveBeenCalled();
});

const page = (over: object) => vi.fn(async () => ({ title: "t", text: TEXT, lang: "en", kind: "html" as const, ...over }));

it.each([
  [{ lang: "fr" }, "This page is in French. This tool reads English only."],
  [{ lang: "xx" }, "This page isn't in English. This tool reads English only."],
  [{ kind: "pdf" }, "This is a PDF. This tool reads web pages only."],
  [{ text: "Too short." }, "We couldn't find article text on this page."],
])("gives a plain message for a page it cannot work on: %o (bug 12)", async (over, message) => {
  const l = labeler(labeled);
  render(<App startLabeler={l} browser={fakeBrowser({ readPage: page(over) })} />);
  expect(await screen.findByText(message)).toBeTruthy();
  expect(l.score).not.toHaveBeenCalled();
});

it.each([
  ["restricted", "Chrome doesn't let extensions read this page."],
  ["pdf", "This is a PDF. This tool reads web pages only."],
] as const)("gives a plain message when the page cannot be read: %s (bug 12)", async (kind, message) => {
  const b = fakeBrowser({ readPage: vi.fn(() => Promise.reject(new PageError(kind))) });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText(message)).toBeTruthy();
});

it("never shows the text of an error (bug 12)", async () => {
  const secret = "Cannot access https://news.example/crash: A cyclist was struck";
  const { unmount } = render(<App startLabeler={labeler(new Error(secret))} browser={fakeBrowser()} />);
  expect(await screen.findByText("Something went wrong while labeling this page.")).toBeTruthy();
  expect(document.body.textContent).not.toContain("news.example");
  expect(document.body.textContent).not.toContain("A cyclist was struck");
  unmount();
  const b = fakeBrowser({ readPage: vi.fn(() => Promise.reject(new Error(secret))) });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText("We couldn't read this page.")).toBeTruthy();
  expect(document.body.textContent).not.toContain("news.example");
});

it.each([
  ["reading the page", "We couldn't read this page.", "PageError"],
  ["loading the labeler", "This tool couldn't start.", "CompileError"],
  ["labeling", "Something went wrong while labeling this page.", "PythonError"],
] as const)("gives the four technical lines for a failure at: %s", async (step, message, name) => {
  const b =
    step === "reading the page"
      ? fakeBrowser({ readPage: vi.fn(() => Promise.reject(new PageError("failed"))) })
      : fakeBrowser();
  render(<App startLabeler={labeler(new LabelerError(step, name))} browser={b} />);
  expect(await screen.findByText(message)).toBeTruthy();
  const details = screen.getByText("Technical details").closest("details")!;
  expect([...details.querySelectorAll("li")].map((l) => l.textContent)).toEqual([
    `Error: ${name}`,
    `Step: ${step}`,
    expect.stringMatching(/^Crash Framing Labels 9\.9\.9, Chrome .+$/),
    "This includes no page address and no page text.",
  ]);
});

it("starts a new labeler, reads the page again and labels again on Try again", async () => {
  const l = labeler(new LabelerError("loading the labeler", "CompileError"), labeled);
  const b = fakeBrowser();
  render(<App startLabeler={l} browser={b} />);
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByText(MAIN)).toBeTruthy();
  expect(l).toHaveBeenCalledTimes(2);
  expect(l.stop).toHaveBeenCalledTimes(1);
  expect(b.readPage).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("This tool couldn't start.")).toBeNull();
});

it("offers no retry for a page it cannot work on", async () => {
  render(<App startLabeler={labeler(none)} browser={fakeBrowser()} />);
  await screen.findByText(copy.MSG.none);
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  expect(screen.queryByText("Technical details")).toBeNull();
});

it.each([
  ["another address", "https://news.example/other"],
  ["a closed tab or a withheld address", null],
])("saves nothing when the tab shows %s by the time labeling ends (bug 13)", async (_name, now) => {
  const b = fakeBrowser({ currentUrl: vi.fn(async () => now) });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  expect(
    await screen.findByText("The page changed before we finished. Click the icon again on the page you want."),
  ).toBeTruthy();
  expect(b.save).not.toHaveBeenCalled();
  expect(b.setBadge).not.toHaveBeenCalled();
  expect(b.highlight).not.toHaveBeenCalled();
});

it("treats a change after # as the same page", async () => {
  const b = fakeBrowser({ currentUrl: vi.fn(async () => `${tab.url}#comments`) });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText(MAIN)).toBeTruthy();
  expect(b.save).toHaveBeenCalledWith(tab, { url: tab.url, labeled, highlights: true });
});

it("checks the page again before putting highlights back", async () => {
  const currentUrl = vi.fn(async () => tab.url as string | null);
  const b = fakeBrowser({ currentUrl });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  await screen.findByText(MAIN);
  fireEvent.click(toggle());
  await waitFor(() => expect(toggle().getAttribute("aria-checked")).toBe("false"));
  const saves = vi.mocked(b.save).mock.calls.length;
  currentUrl.mockResolvedValue("https://news.example/other");
  fireEvent.click(rowOf("A driver struck a cyclist"));
  expect(await screen.findByText(/The page changed before we finished/)).toBeTruthy();
  expect(b.save).toHaveBeenCalledTimes(saves);
  expect(b.highlight).toHaveBeenCalledTimes(1);
});

it("says so when the sentence is not on the page (bug 9)", async () => {
  const b = fakeBrowser({ scrollTo: vi.fn(async () => false) });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  await screen.findByText(MAIN);
  fireEvent.click(rowOf("A driver struck a cyclist"));
  expect(await screen.findByText("We couldn't find this sentence on the page.")).toBeTruthy();
});

it("says so when the page cannot be marked again (bug 18)", async () => {
  const highlight = vi.fn(async (_t: unknown, s: unknown[]) => ({ found: s.length, total: s.length }));
  const b = fakeBrowser({ highlight });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  await screen.findByText(MAIN);
  fireEvent.click(toggle());
  await waitFor(() => expect(toggle().getAttribute("aria-checked")).toBe("false"));
  highlight.mockRejectedValue(new Error("Frame was removed"));
  fireEvent.click(rowOf("A driver struck a cyclist"));
  expect(await screen.findByText("We couldn't find this sentence on the page.")).toBeTruthy();
  expect(document.body.textContent).not.toContain("Frame was removed");
});

it("says to keep the window open while it works", () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser({ activeTab: () => new Promise(() => {}) })} />);
  expect(screen.getByText("Reading this page… Keep this window open.")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Crash Framing Labels" })).toBeTruthy();
});

it("opens the About page from the header", async () => {
  const b = fakeBrowser();
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  await screen.findByText(MAIN);
  fireEvent.click(screen.getByRole("button", { name: "About" }));
  expect(b.openHelp).toHaveBeenCalledWith();
});

it("never says victim-blaming, hides or bias", async () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser()} />);
  await screen.findByText(MAIN);
  for (const row of screen.getAllByRole("button", { expanded: false })) fireEvent.click(row);
  expect(document.body.textContent).not.toMatch(/\b(victim-blaming|hides|bias)\b/i);
});

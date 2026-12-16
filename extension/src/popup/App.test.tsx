import accuracyFile from "../accuracy.json";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Browser, Saved } from "../browser";
import * as copy from "../copy";
import { type Labeled, type Labeler, LabelerError, type Report, type Summary } from "../labeler";
import { marksFor } from "../marks";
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
    firstRun: vi.fn(async () => false),
    dismissFirstRun: vi.fn(async () => {}),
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

const show = (name = copy.LIST.show) => screen.findAllByRole("button", { name });

afterEach(cleanup);

it("labels the page on open: main line, lines under it, rows, badge, saved result and marks", async () => {
  const b = fakeBrowser();
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText(MAIN)).toBeTruthy();
  expect(MAIN).toBe("1 of 7 crash sentences in the article text shows a driver doing the hitting.");
  const result = screen.getByRole("region", { name: "Result" });
  const lines = [...result.querySelectorAll("p")].map((p) => p.textContent);
  expect(lines.slice(0, 5)).toEqual([
    MAIN,
    "This tool can miss a driver that a sentence mentions.",
    "Headline: doesn't show a driver doing the hitting.",
    "1 sentence unclear, not counted.",
    "1 sentence inside quotation marks, not counted.",
  ]);
  expect(screen.getByRole("heading", { name: "How the other 6 are worded" })).toBeTruthy();
  const rows = within(screen.getByRole("list", { name: "How the other 6 are worded" })).getAllByRole("listitem");
  // a row above the 20% limit also carries its warning, from the measured accuracy file
  const row = (count: number, p: copy.Row) => {
    const warning = copy.rowWarning(p, accuracyFile as copy.Accuracy);
    return `${count} ${copy.TAGS[p]}${warning ? ` ${warning}` : ""}`;
  };
  expect(rows.map((r) => r.textContent)).toEqual([
    row(2, "no_agent"),
    row(1, "driver_as_vehicle"),
    row(1, "other_agent"),
    row(1, "person_not_driver"),
    row(1, "vru_as_actor"),
  ]);
  expect(copy.TAGS.person_not_driver).toBe("A person shown hitting, but not called a driver");
  expect(screen.getByText("1 sentence uses the word “accident”.")).toBeTruthy();
  expect(screen.getByText("This doesn't show who was at fault.")).toBeTruthy();
  expect(b.setBadge).toHaveBeenCalledWith(tab, labeled);
  expect(b.save).toHaveBeenCalledWith(tab, { url: tab.url, labeled, highlights: true });
  await waitFor(() => expect(b.highlight).toHaveBeenCalled());
  expect(vi.mocked(b.highlight).mock.calls[0][1]).toHaveLength(labeled.sentences.length);
  expect(document.body.textContent).not.toMatch(/\/100|score:|grade:/i);
});

it("scrolls as one page when all five rows show, and keeps the counts pinned otherwise", async () => {
  const view = render(<App browser={fakeBrowser()} startLabeler={labeler(labeled)} />);
  await screen.findByText(MAIN);
  expect(view.container.querySelectorAll(".rows li")).toHaveLength(5);
  expect(view.container.querySelector(".app")?.className).toBe("app one-page");
  cleanup();
  // one row fewer: the list keeps its own scroll box
  const counts = { ...labeled.summary.body.counts, vru_as_actor: 0 };
  const four = { ...labeled, summary: { ...labeled.summary, body: { ...labeled.summary.body, counts } } } as Report;
  const next = render(<App browser={fakeBrowser()} startLabeler={labeler(four)} />);
  await screen.findByText(MAIN);
  expect(next.container.querySelectorAll(".rows li")).toHaveLength(4);
  expect(next.container.querySelector(".app")?.className).toBe("app");
});

it("puts the main line first in a live region", async () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser()} />);
  const main = await screen.findByText(MAIN);
  const live = main.closest("[aria-live]");
  expect(live?.getAttribute("aria-live")).toBe("polite");
  expect(live?.querySelector("p")).toBe(main);
});

it("says a sentence can be in more than one row only when two rows share one", async () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser()} />);
  await screen.findByText(MAIN);
  expect(screen.queryByText(copy.SHARED_ROWS)).toBeNull();
  cleanup();
  const body = labeled.summary.body;
  const sharing = { ...body, counts: { ...body.counts, vru_as_actor: body.counts.vru_as_actor + 1 } };
  const two: Report = { ...labeled, summary: { ...labeled.summary, body: sharing } };
  render(<App startLabeler={labeler(two)} browser={fakeBrowser()} />);
  expect(await screen.findByText(copy.SHARED_ROWS)).toBeTruthy();
});

// The cases with no number: nothing in the article text can be counted.
function uncounted(keep: (s: Report["sentences"][number]) => boolean): Report {
  const sentences = labeled.sentences.filter(keep);
  const body = sentences.filter((s) => s.part === "body");
  const zero = Object.fromEntries(Object.keys(labeled.summary.body.counts).map((k) => [k, 0]));
  const summary = {
    ...labeled.summary,
    body: {
      n: 0,
      k: 0,
      counts: zero,
      rate: null,
      unclear: body.filter((s) => !s.quoted).length,
      quoted: body.filter((s) => s.quoted).length,
    },
  } as unknown as Summary;
  return { page: "report", sentences, summary };
}

it.each([
  ["only the headline", (s) => s.part === "headline", ["We didn't find a crash sentence in the article text."]],
  [
    "one quote and one unclear sentence",
    (s) => s.quoted || s.patterns.unclear,
    ["We found 2 crash sentences in the article text, but couldn't count them.", "1 is a quote.", "1 is unclear."],
  ],
  [
    "one unclear sentence",
    (s) => s.patterns.unclear,
    ["We found 1 crash sentence in the article text, but couldn't count it.", "It is unclear."],
  ],
] as [string, (s: Report["sentences"][number]) => boolean, string[]][])(
  "shows no number, no rows and no Toronto line with %s",
  async (_name, keep, lines) => {
    const report = uncounted(keep);
    const b = fakeBrowser();
    render(<App startLabeler={labeler(report)} browser={b} />);
    await screen.findByText(lines[0]);
    const result = screen.getByRole("region", { name: "Result" });
    const shownLines = [...result.querySelectorAll("p")].map((p) => p.textContent);
    expect(shownLines.slice(0, lines.length + 1)).toEqual([...lines, copy.CAN_MISS]);
    expect(result.querySelector("ul.rows")).toBeNull();
    expect(result.textContent).not.toMatch(/not counted\.$/);
    expect(screen.getByText(copy.WHY.fault)).toBeTruthy();
    expect(screen.getByText(copy.LIST.heading(report.sentences.length, report.summary.body.n))).toBeTruthy();
    expect(document.body.textContent).not.toContain("For comparison");
    expect(document.body.textContent).not.toContain("do not show a driver");
    expect(copy.badgeText(report.summary)).toBe("");
  },
);

it("gives each sentence its tags, its marked words and the card's explanation", async () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser()} />);
  await screen.findByText(MAIN);
  const items = [...document.querySelectorAll(".sentences > ol > li")];
  expect(items).toHaveLength(labeled.sentences.length);
  labeled.sentences.forEach((s, i) => {
    const item = items[i] as HTMLElement;
    // everything a card in the article shows is in the list item (decision 9)
    for (const m of marksFor(s)) {
      expect(within(item).getAllByText(m.title).length).toBeGreaterThan(0);
      expect(item.textContent).toContain(m.body);
      if (m.tag !== "quoted") expect(item.textContent).toContain(copy.markedWords(s.text.slice(m.start, m.end)));
    }
    expect(within(item).getByRole("button", { name: "Show in article" })).toBeTruthy();
    expect(item.querySelector(".text")?.textContent).toBe((s.part === "headline" ? "Headline" : "") + s.text);
  });
  expect(items[0].querySelector("mark.cfl-driver_as_vehicle")?.textContent).toBe("streetcar");
  // a quoted sentence gets no row tag and no suggestion
  const quoted = items[labeled.sentences.findIndex((s) => s.quoted)] as HTMLElement;
  expect([...quoted.querySelectorAll(".tag")].map((t) => t.textContent)).toEqual(["Inside quotation marks: not counted"]);
  expect(within(quoted).queryByText("A clearer way to write it")).toBeNull();
  expect(screen.getAllByText(/It is not a measured result\.$/).length).toBeGreaterThan(0);
});

it("keeps the study's direction, the Toronto line and the code names in researcher details", async () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser()} />);
  await screen.findByText(MAIN);
  const details = screen.getByText("Researcher details").closest("details")!;
  const { k, rate } = labeled.summary.body;
  const pct = (x: number) => Math.round(100 * x);
  expect(details.textContent).toContain(
    `${k} of ${n} sentences do not show a driver doing the hitting: ${pct(rate!.value)}% (95% interval ${pct(rate!.lo)}–${pct(rate!.hi)}%). This is the direction this project's study of Toronto crash news reports.`,
  );
  // the Toronto figures come from the result's reference, which the labeler reads from the
  // study's table; none is typed here
  const ref = labeled.summary.reference.body!;
  expect(details.textContent).toContain(`${pct(1 - ref.driver_not_agent!)}% of crash sentences in article text showed`);
  expect(details.textContent).toContain(`it's ${pct(1 - ref.driver_not_agent_people!)}%.`);
  expect(details.textContent).toContain(copy.POOLED);
  expect(details.textContent).toContain("judged by an LLM annotator, not a human:");
  for (const l of copy.LIMITS) expect(details.textContent).toContain(l);
  expect(details.textContent).toContain("passive 'struck', no by-agent");
  const link = within(details).getByRole("link", { name: "Codebook (opens GitHub)" });
  expect(link.getAttribute("href")).toBe("https://github.com/Shen-42/media-bias/blob/v9.9.9/codebook.md");
  // and the main view does not show them
  expect(screen.getByRole("region", { name: "Result" }).textContent).not.toMatch(/Toronto|driver_reference/);
});

it("says too few sentences for a rate under three", async () => {
  const body = { ...labeled.summary.body, n: 2, k: 1, rate: null };
  const report: Report = { ...labeled, summary: { ...labeled.summary, body } };
  render(<App startLabeler={labeler(report)} browser={fakeBrowser()} />);
  await screen.findByText(copy.mainLine(2, 1));
  expect(document.body.textContent).toContain("1 of 2 sentences do not show a driver doing the hitting. Too few sentences for a rate.");
});

it("restores a saved result without labeling again", async () => {
  const saved: Saved = { url: tab.url, labeled, highlights: true };
  const l = labeler(labeled);
  const b = fakeBrowser({ load: vi.fn(async () => saved) });
  render(<App startLabeler={l} browser={b} />);
  expect(await screen.findByText(MAIN)).toBeTruthy();
  expect(l.score).not.toHaveBeenCalled();
  expect(b.highlight).not.toHaveBeenCalled();
});

it("clears highlights and puts them back when a sentence is shown", async () => {
  const b = fakeBrowser();
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText(copy.LIST.pointer)).toBeTruthy();
  fireEvent.click(await screen.findByRole("button", { name: "Clear highlights" }));
  await waitFor(() => expect(b.clearHighlights).toHaveBeenCalledWith(tab));
  expect(b.save).toHaveBeenLastCalledWith(tab, { url: tab.url, labeled, highlights: false });
  expect(screen.queryByText(copy.LIST.pointer)).toBeNull();
  fireEvent.click((await show())[1]);
  await waitFor(() => expect(b.scrollTo).toHaveBeenCalledWith(tab, 1));
  expect(b.highlight).toHaveBeenCalledTimes(2);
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
  fireEvent.click(await screen.findByRole("button", { name: "Clear highlights" }));
  await waitFor(() => expect(b.clearHighlights).toHaveBeenCalled());
  const saves = vi.mocked(b.save).mock.calls.length;
  currentUrl.mockResolvedValue("https://news.example/other");
  fireEvent.click((await show())[1]);
  expect(await screen.findByText(/The page changed before we finished/)).toBeTruthy();
  expect(b.save).toHaveBeenCalledTimes(saves);
  expect(b.highlight).toHaveBeenCalledTimes(1);
});

it("says so when the sentence is not on the page (bug 9)", async () => {
  const b = fakeBrowser({ scrollTo: vi.fn(async () => false) });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  fireEvent.click((await show())[1]);
  expect(await screen.findByText("We couldn't find this sentence on the page.")).toBeTruthy();
});

it("says so when the page cannot be marked again (bug 18)", async () => {
  const highlight = vi.fn(async (_t: unknown, s: unknown[]) => ({ found: s.length, total: s.length }));
  const b = fakeBrowser({ highlight });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  fireEvent.click(await screen.findByRole("button", { name: "Clear highlights" }));
  await waitFor(() => expect(b.clearHighlights).toHaveBeenCalled());
  highlight.mockRejectedValue(new Error("Frame was removed"));
  fireEvent.click((await show())[1]);
  expect(await screen.findByText("We couldn't find this sentence on the page.")).toBeTruthy();
  expect(document.body.textContent).not.toContain("Frame was removed");
});

it("shows the first-run note once and remembers the dismissal", async () => {
  const b = fakeBrowser({ firstRun: vi.fn(async () => true) });
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText(copy.INTRO)).toBeTruthy();
  fireEvent.click(await screen.findByRole("button", { name: "Got it" }));
  expect(b.dismissFirstRun).toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Got it" })).toBeNull();
});

it("says to keep the window open while it works", () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser({ activeTab: () => new Promise(() => {}) })} />);
  expect(screen.getByText("Reading this page… Keep this window open.")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Crash Framing Labels" })).toBeTruthy();
});

it("opens the help page from the header, and its studies section from the link", async () => {
  const b = fakeBrowser();
  render(<App startLabeler={labeler(labeled)} browser={b} />);
  await screen.findByText(MAIN);
  fireEvent.click(screen.getByRole("button", { name: "How this works" }));
  expect(b.openHelp).toHaveBeenCalledWith();
  fireEvent.click(screen.getByRole("button", { name: "What the studies found" }));
  expect(b.openHelp).toHaveBeenCalledWith("studies");
});

it("never says victim-blaming, hides or bias", async () => {
  render(<App startLabeler={labeler(labeled)} browser={fakeBrowser({ firstRun: vi.fn(async () => true) })} />);
  await screen.findByText(MAIN);
  for (const a of document.querySelectorAll("a")) a.removeAttribute("href");
  expect(document.body.textContent).not.toMatch(/\b(victim-blaming|hides|bias)\b/i);
});

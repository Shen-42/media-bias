import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Browser, Saved } from "../browser";
import { type Labeled, type Labeler, LabelerStartError, type Report } from "../labeler";
import { PageError } from "../pageText";
import { App } from "./App";
import fixture from "./fixture.json";

// fixture.json is written by tests/test_score_summary.py from nlp/score.py
const labeled = fixture as unknown as Report;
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
    openRules: vi.fn(),
    firstRun: vi.fn(async () => false),
    dismissFirstRun: vi.fn(async () => {}),
    ...over,
  };
}

const labeler = (result: Labeled | Error): Labeler => ({
  score: vi.fn(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result))),
});

afterEach(cleanup);

it("labels the page on open: counts, badge, saved result and highlights", async () => {
  const b = fakeBrowser();
  render(<App labeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText("3 of 4")).toBeTruthy();
  expect(screen.getByText(/75% \(95% interval 30%–95%\) · Toronto initial reports: 87%/)).toBeTruthy();
  expect(screen.getByRole("row", { name: /2 No one named as acting 39%/ })).toBeTruthy();
  expect(screen.getByRole("row", { name: /1 Uses "accident" \(counted separately\)/ })).toBeTruthy();
  expect(screen.getByText(/Headline:/).parentElement?.textContent).toMatch(/1 of 1 \(vehicle named, not the driver\)/);
  expect(screen.getByText(/Toronto: 94%/)).toBeTruthy();
  expect(b.setBadge).toHaveBeenCalledWith(tab, labeled);
  expect(b.save).toHaveBeenCalledWith(tab, { url: tab.url, labeled, highlights: true });
  await waitFor(() => expect(b.highlight).toHaveBeenCalled());
  const sent = vi.mocked(b.highlight).mock.calls[0][1];
  expect(sent).toHaveLength(labeled.sentences.length);
  expect(document.body.textContent).not.toMatch(/\/100|score:|grade:/i);
});

it("shows each sentence's patterns in plain words, with evidence as visible text", async () => {
  render(<App labeler={labeler(labeled)} browser={fakeBrowser()} />);
  await screen.findByText("3 of 4");
  expect(screen.getAllByText("Vehicle named, not the driver").length).toBeGreaterThan(0);
  expect(screen.getByText("Quoted: not counted")).toBeTruthy();
  expect(screen.getByText("passive 'struck', no by-agent")).toBeTruthy(); // in <details>, not a tooltip
  expect(screen.getAllByText(/not a measured result/).length).toBeGreaterThan(0);
});

it("restores a saved result without labeling again", async () => {
  const saved: Saved = { url: tab.url, labeled, highlights: true };
  const l = labeler(labeled);
  const b = fakeBrowser({ load: vi.fn(async () => saved) });
  render(<App labeler={l} browser={b} />);
  expect(await screen.findByText("3 of 4")).toBeTruthy();
  expect(l.score).not.toHaveBeenCalled();
  expect(b.highlight).not.toHaveBeenCalled();
});

it("clears highlights and puts them back when a sentence is shown", async () => {
  const b = fakeBrowser();
  render(<App labeler={labeler(labeled)} browser={b} />);
  fireEvent.click(await screen.findByRole("button", { name: "Clear highlights" }));
  await waitFor(() => expect(b.clearHighlights).toHaveBeenCalledWith(tab));
  expect(b.save).toHaveBeenLastCalledWith(tab, { url: tab.url, labeled, highlights: false });
  fireEvent.click(screen.getAllByRole("button", { name: /^Show sentence/ })[1]);
  await waitFor(() => expect(b.scrollTo).toHaveBeenCalledWith(tab, 1));
  expect(b.highlight).toHaveBeenCalledTimes(2);
});

it("reports sentences it could not find in the page", async () => {
  const b = fakeBrowser({ highlight: vi.fn(async () => ({ found: 3, total: 5 })) });
  render(<App labeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText("2 of 5 sentences could not be found in the page to highlight.")).toBeTruthy();
});

it("says once that no crash involving someone walking or cycling was found (bugs 1, 17)", async () => {
  const b = fakeBrowser();
  render(<App labeler={labeler(none)} browser={b} />);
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
  render(<App labeler={labeler(carOnly)} browser={b} />);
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
  render(<App labeler={l} browser={fakeBrowser({ readPage: page(over) })} />);
  expect(await screen.findByText(message)).toBeTruthy();
  expect(l.score).not.toHaveBeenCalled();
});

it.each([
  ["restricted", "Chrome doesn't let extensions read this page."],
  ["pdf", "This is a PDF. This tool reads web pages only."],
  ["failed", "We couldn't read this page."],
] as const)("gives a plain message when the page cannot be read: %s (bug 12)", async (kind, message) => {
  const b = fakeBrowser({ readPage: vi.fn(() => Promise.reject(new PageError(kind))) });
  render(<App labeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText(message)).toBeTruthy();
});

it("never shows the text of an error (bug 12)", async () => {
  const secret = "Cannot access https://news.example/crash: A cyclist was struck";
  const { unmount } = render(<App labeler={labeler(new Error(secret))} browser={fakeBrowser()} />);
  expect(await screen.findByText("Something went wrong while labeling this page.")).toBeTruthy();
  expect(document.body.textContent).not.toContain("news.example");
  expect(document.body.textContent).not.toContain("A cyclist was struck");
  unmount();
  render(<App labeler={labeler(new LabelerStartError(secret))} browser={fakeBrowser()} />);
  expect(await screen.findByText("This tool couldn't start.")).toBeTruthy();
  expect(document.body.textContent).not.toContain("news.example");
  unmount();
  const b = fakeBrowser({ readPage: vi.fn(() => Promise.reject(new Error(secret))) });
  render(<App labeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText("We couldn't read this page.")).toBeTruthy();
  expect(document.body.textContent).not.toContain("news.example");
});

it.each([
  ["another address", "https://news.example/other"],
  ["a closed tab or a withheld address", null],
])("saves nothing when the tab shows %s by the time labeling ends (bug 13)", async (_name, now) => {
  const b = fakeBrowser({ currentUrl: vi.fn(async () => now) });
  render(<App labeler={labeler(labeled)} browser={b} />);
  expect(
    await screen.findByText("The page changed before we finished. Click the icon again on the page you want."),
  ).toBeTruthy();
  expect(b.save).not.toHaveBeenCalled();
  expect(b.setBadge).not.toHaveBeenCalled();
  expect(b.highlight).not.toHaveBeenCalled();
});

it("treats a change after # as the same page", async () => {
  const b = fakeBrowser({ currentUrl: vi.fn(async () => `${tab.url}#comments`) });
  render(<App labeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText("3 of 4")).toBeTruthy();
  expect(b.save).toHaveBeenCalledWith(tab, { url: tab.url, labeled, highlights: true });
});

it("checks the page again before putting highlights back", async () => {
  const currentUrl = vi.fn(async () => tab.url as string | null);
  const b = fakeBrowser({ currentUrl });
  render(<App labeler={labeler(labeled)} browser={b} />);
  fireEvent.click(await screen.findByRole("button", { name: "Clear highlights" }));
  await waitFor(() => expect(b.clearHighlights).toHaveBeenCalled());
  const saves = vi.mocked(b.save).mock.calls.length;
  currentUrl.mockResolvedValue("https://news.example/other");
  fireEvent.click(screen.getAllByRole("button", { name: /^Show sentence/ })[1]);
  expect(await screen.findByText(/The page changed before we finished/)).toBeTruthy();
  expect(b.save).toHaveBeenCalledTimes(saves);
  expect(b.highlight).toHaveBeenCalledTimes(1);
});

it("says so when the sentence is not on the page (bug 9)", async () => {
  const b = fakeBrowser({ scrollTo: vi.fn(async () => false) });
  render(<App labeler={labeler(labeled)} browser={b} />);
  fireEvent.click((await screen.findAllByRole("button", { name: /^Show sentence/ }))[1]);
  expect(await screen.findByText("We couldn't find this sentence on the page.")).toBeTruthy();
});

it("says so when the page cannot be marked again (bug 18)", async () => {
  const highlight = vi.fn(async (_t: unknown, s: unknown[]) => ({ found: s.length, total: s.length }));
  const b = fakeBrowser({ highlight });
  render(<App labeler={labeler(labeled)} browser={b} />);
  fireEvent.click(await screen.findByRole("button", { name: "Clear highlights" }));
  await waitFor(() => expect(b.clearHighlights).toHaveBeenCalled());
  highlight.mockRejectedValue(new Error("Frame was removed"));
  fireEvent.click(screen.getAllByRole("button", { name: /^Show sentence/ })[1]);
  expect(await screen.findByText("We couldn't find this sentence on the page.")).toBeTruthy();
  expect(document.body.textContent).not.toContain("Frame was removed");
});

it("shows the first-run note once and remembers the dismissal", async () => {
  const b = fakeBrowser({ firstRun: vi.fn(async () => true) });
  render(<App labeler={labeler(labeled)} browser={b} />);
  fireEvent.click(await screen.findByRole("button", { name: "Got it" }));
  expect(b.dismissFirstRun).toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Got it" })).toBeNull();
});

it("opens the rules page from the help button and the evidence links", async () => {
  const b = fakeBrowser();
  render(<App labeler={labeler(labeled)} browser={b} />);
  await screen.findByText("3 of 4");
  fireEvent.click(screen.getByRole("button", { name: "How this works" }));
  expect(b.openRules).toHaveBeenCalledWith();
  fireEvent.click(screen.getAllByRole("button", { name: "voice" })[0]);
  expect(b.openRules).toHaveBeenCalledWith("voice");
});

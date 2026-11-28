import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Browser, Saved } from "../browser";
import type { Labeled, Labeler } from "../labeler";
import { App } from "./App";
import fixture from "./fixture.json";

// fixture.json is written by tests/test_score_summary.py from nlp/score.py
const labeled = fixture as unknown as Labeled;
const tab = { id: 7, url: "https://news.example/crash" };
const none: Labeled = {
  sentences: [],
  summary: {
    quoted: 0,
    body: { n: 0, k: 0, counts: {} as never, rate: null },
    headline: { n: 0, k: 0, counts: {} as never, rate: null },
    reference: {},
  },
};

function fakeBrowser(over: Partial<Browser> = {}): Browser {
  return {
    activeTab: vi.fn(async () => tab),
    readPage: vi.fn(async () => ({ title: "t", text: "x", lang: "en" })),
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

it("says so when there are no crash sentences", async () => {
  render(<App labeler={labeler(none)} browser={fakeBrowser()} />);
  expect((await screen.findAllByText("No crash-describing sentences found on this page.")).length).toBeGreaterThan(0);
});

it("shows the error when labeling fails", async () => {
  render(<App labeler={labeler(new Error('pages in "fr" are not supported; English only'))} browser={fakeBrowser()} />);
  expect(await screen.findByText(/Could not label this page: pages in "fr" are not supported/)).toBeTruthy();
});

it("shows the error when the page cannot be read", async () => {
  const b = fakeBrowser({ readPage: vi.fn(() => Promise.reject(new Error("Cannot access a chrome:// URL"))) });
  render(<App labeler={labeler(labeled)} browser={b} />);
  expect(await screen.findByText(/Cannot access a chrome:\/\/ URL/)).toBeTruthy();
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

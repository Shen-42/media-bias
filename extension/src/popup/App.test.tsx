import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { Labeled, Labeler, ScoredSentence, Summary } from "../labeler";
import { App } from "./App";
import fixture from "./fixture.json";

const page = async () => ({ title: "t", text: "x", lang: "en" });
const empty = { n: 0, k: 0, counts: {}, rate: null };
const noSummary = { quoted: 0, body: empty, headline: empty, reference: {} } as unknown as Summary;
const labeler = (result: ScoredSentence[] | Labeled | Error): Labeler => ({
  score: () =>
    result instanceof Error
      ? Promise.reject(result)
      : Promise.resolve(Array.isArray(result) ? { sentences: result, summary: noSummary } : result),
});

afterEach(cleanup);

function click() {
  fireEvent.click(screen.getByRole("button", { name: "Label this page" }));
}

it("shows each label with its evidence, the quoted tag and suggestions marked as suggestions", async () => {
  render(
    <App
      readPage={page}
      labeler={labeler([
        {
          part: "body",
          text: "A cyclist was struck.",
          why: "",
          quoted: true,
          labels: { voice: ["agentless_passive", "passive 'struck', no by-agent"] },
          suggestions: [{ point: "Say who did what", note: "name the driver", rewrite: "A driver struck a cyclist." }],
        },
      ])}
    />,
  );
  click();
  expect((await screen.findByText("voice: agentless_passive")).getAttribute("title")).toBe(
    "passive 'struck', no by-agent",
  );
  expect(screen.getByText("quoted")).toBeTruthy();
  expect(screen.getByText(/not a measured result/)).toBeTruthy();
  expect(screen.getByText("Suggested: A driver struck a cyclist.")).toBeTruthy();
});

it("says so when there are no crash sentences", async () => {
  render(<App readPage={page} labeler={labeler([])} />);
  click();
  expect(await screen.findByText("No crash-describing sentences found.")).toBeTruthy();
});

it("shows the error when labeling fails", async () => {
  render(<App readPage={page} labeler={labeler(new Error('pages in "fr" are not supported; English only'))} />);
  click();
  expect(await screen.findByText(/Could not label the page: pages in "fr" are not supported/)).toBeTruthy();
});

it("shows the error when the page cannot be read", async () => {
  render(<App readPage={() => Promise.reject(new Error("Cannot access a chrome:// URL"))} labeler={labeler([])} />);
  click();
  expect(await screen.findByText(/Cannot access a chrome:\/\/ URL/)).toBeTruthy();
});

it("shows the counts computed by the Python scorer, with reference rates and no score", async () => {
  // fixture.json is written by tests/test_score_summary.py from nlp/score.py
  render(<App readPage={page} labeler={labeler(fixture as unknown as Labeled)} />);
  click();
  const body = await screen.findByText("Body: 3 of 4");
  expect(body.parentElement?.textContent).toMatch(/Toronto initial reports: 87%/);
  expect(screen.getByText("75%, 95% interval 30%–95%")).toBeTruthy();
  const headline = screen.getByText("Headline: 1 of 1");
  expect(headline.parentElement?.textContent).toMatch(/Toronto initial reports: 94%/);
  expect(screen.getByText("Too few crash sentences for a rate.")).toBeTruthy();
  expect(screen.getByText(/1 use "accident" \(counted separately\)/)).toBeTruthy();
  expect(screen.getByText(/exclude 1 quoted sentence\./)).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/\/100|score:|grade:/i);
});

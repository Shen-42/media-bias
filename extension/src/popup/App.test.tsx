import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { Labeler, ScoredSentence } from "../labeler";
import { App } from "./App";

const page = async () => ({ title: "t", text: "x", lang: "en" });
const labeler = (result: ScoredSentence[] | Error): Labeler => ({
  score: () => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)),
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

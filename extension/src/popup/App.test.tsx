import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";

const page = async () => ({ title: "t", text: "x", lang: "en" });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function serve(body: unknown, status = 200) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));
}

it("shows each label with its evidence, the quoted tag and suggestions marked as suggestions", async () => {
  serve({
    sentences: [
      {
        part: "body",
        text: "A cyclist was struck.",
        why: "",
        quoted: true,
        labels: { voice: ["agentless_passive", "passive 'struck', no by-agent"] },
        suggestions: [{ point: "Say who did what", note: "name the driver", rewrite: "A driver struck a cyclist." }],
      },
    ],
  });
  render(<App readPage={page} />);
  fireEvent.click(screen.getByRole("button", { name: "Label this page" }));
  expect((await screen.findByText("voice: agentless_passive")).getAttribute("title")).toBe(
    "passive 'struck', no by-agent",
  );
  expect(screen.getByText("quoted")).toBeTruthy();
  expect(screen.getByText(/not a measured result/)).toBeTruthy();
  expect(screen.getByText("Suggested: A driver struck a cyclist.")).toBeTruthy();
});

it("says so when there are no crash sentences", async () => {
  serve({ sentences: [] });
  render(<App readPage={page} />);
  fireEvent.click(screen.getByRole("button", { name: "Label this page" }));
  expect(await screen.findByText("No crash-describing sentences found.")).toBeTruthy();
});

it("gives the start-up hint only when the server fails", async () => {
  serve({}, 503);
  const { unmount } = render(<App readPage={page} />);
  fireEvent.click(screen.getByRole("button", { name: "Label this page" }));
  expect(await screen.findByText(/returned 503.*try again in a minute/)).toBeTruthy();
  unmount();

  render(<App readPage={() => Promise.reject(new Error("Cannot access a chrome:// URL"))} />);
  fireEvent.click(screen.getByRole("button", { name: "Label this page" }));
  const msg = await screen.findByText(/Cannot access a chrome:\/\/ URL/);
  expect(msg.textContent).not.toMatch(/try again/);
});

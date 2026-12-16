import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, expect, it } from "vitest";
import { HELP_SECTIONS, helpUrl } from "../browser";
import type { Accuracy } from "../copy";
import { render, sections } from "./content";
import { PAPERS } from "./studies";

const pending: Accuracy = { pending: true };
const g = (f: number, n: number) => ({ n, false: f, lo: 0.01, hi: 0.2, all_checked: false });
const measured: Accuracy = {
  total: 321,
  toronto: 70,
  groups: {
    no_agent: g(6, 60),
    driver_as_vehicle: g(3, 60),
    other_agent: g(2, 60),
    person_not_driver: g(1, 60),
    vru_as_actor: g(3, 60),
    driver: g(3, 60),
  },
  weighted: { pct: 4, lo: 2, hi: 7 },
  weighted_with_misses: { pct: 9, lo: 6, hi: 13 },
};

beforeEach(() => {
  document.body.innerHTML = '<main id="root"></main>';
});
const root = () => document.getElementById("root")!;

it("has the sections in the design's order, with the ids links open", () => {
  render(root(), pending);
  expect([...root().querySelectorAll("section[id]")].map((s) => s.id)).toEqual([...HELP_SECTIONS]);
  expect(root().querySelector("h1")?.textContent).toBe("How this works");
  expect([...root().querySelectorAll("h2")].map((h) => h.textContent)).toEqual([
    "What it counts",
    "Highlights need a mouse or touch",
    "What it doesn't tell you",
    "What the studies found",
    "How often the tool is wrong",
    "Privacy",
  ]);
  // headings in order: one h1, then h2 only
  expect(root().querySelectorAll("h1, h3, h4")).toHaveLength(1);
});

it("links only to the two papers", () => {
  render(root(), measured);
  expect([...root().querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(PAPERS);
  expect(root().querySelectorAll("script, img, iframe, link")).toHaveLength(0);
});

it("opens only its own sections", () => {
  expect(helpUrl()).toBe("src/help/index.html");
  expect(helpUrl("studies")).toBe("src/help/index.html#studies");
  expect(helpUrl("https://example.com")).toBe("src/help/index.html");
  // the page the popup and the cards open is the one the build bundles
  expect(readFileSync(join(__dirname, "..", "..", "vite.config.ts"), "utf8")).toContain(`"${helpUrl()}"`);
});

it("says the accuracy figures are not measured while the file is a placeholder", () => {
  render(root(), pending);
  const text = document.getElementById("accuracy")!.textContent;
  expect(text).toContain("Accuracy figures are not measured yet.");
  expect(text).not.toContain("We checked");
});

it("builds the accuracy section from the measured figures", () => {
  render(root(), measured);
  const section = document.getElementById("accuracy")!;
  expect(section.textContent).toContain("We checked 321 sentences from crash stories by CityNews, CTV and Global, 70 of them about Toronto. An LLM annotator, not a human, judged each one.");
  expect(section.querySelectorAll("li")).toHaveLength(6);
  expect(section.textContent).toContain(
    "Across all statements: 4% were false (2–7%). Counting every miss in “We didn't find anyone shown hitting” as false: 9% (6–13%).",
  );
});

it("never says victim-blaming, hides or bias, and gives no score", () => {
  const text = sections(measured)
    .flatMap((s) => [s.title, ...s.blocks.flat().map((b) => (typeof b === "string" ? b : b.text))])
    .join("\n");
  expect(text).not.toMatch(/\b(victim-blaming|hides|bias|biased)\b/i);
  expect(text).toContain("It gives no score or grade.");
});

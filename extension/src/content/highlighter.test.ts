import { afterEach, beforeEach, expect, it } from "vitest";
import type { Mark, PageSentence } from "../patterns";
import { type Highlighter, installHighlighter } from "./highlighter";

type G = typeof globalThis & {
  __cfl?: Highlighter;
  __cflMarks?: () => { pattern: string; text: string }[];
};
const g = globalThis as G;
const registry = new Map<string, unknown>();

beforeEach(() => {
  delete g.__cfl;
  registry.clear();
  // jsdom has no CSS Custom Highlight API
  (globalThis as unknown as { CSS: unknown }).CSS = { highlights: registry };
  (g as { Highlight?: unknown }).Highlight = class {
    ranges: Range[];
    constructor(...r: Range[]) {
      this.ranges = r;
    }
  };
  document.head.innerHTML = "";
  // headline outside <article>, body text split across nodes with odd whitespace
  document.body.innerHTML = `
    <h1>Cyclist struck by streetcar on King Street</h1>
    <article>
      <p>A cyclist was   <em>struck</em> near Spadina
      Avenue on Monday night.</p>
      <p>A car hit a cyclist on Bloor.</p>
      <script>var x = "A car hit a cyclist on Bloor.";</script>
    </article>`;
  installHighlighter();
});

afterEach(() => g.__cfl?.clear());

const mark = (pattern: Mark["pattern"], start: number, end: number): Mark => ({
  pattern,
  start,
  end,
  title: pattern,
  evidence: "ev",
  anchor: "voice",
});

const sentences: PageSentence[] = [
  { index: 0, part: "headline", text: "Cyclist struck by streetcar on King Street", marks: [mark("driver_as_vehicle", 18, 27)] },
  { index: 1, part: "body", text: "A cyclist was struck near Spadina Avenue on Monday night.", marks: [mark("no_agent", 10, 20)] },
  { index: 2, part: "body", text: "A car hit a cyclist on Bloor.", marks: [mark("driver_as_vehicle", 2, 5)] },
  { index: 3, part: "body", text: "A sentence that is not on the page.", marks: [] },
];

it("finds each sentence across nodes and whitespace and marks the matched phrase", () => {
  expect(g.__cfl?.show(sentences)).toEqual({ found: 3, total: 4 });
  expect(g.__cflMarks?.()).toEqual([
    { pattern: "driver_as_vehicle", text: "streetcar" },
    { pattern: "no_agent", text: "was   struck" },
    { pattern: "driver_as_vehicle", text: "car" },
  ]);
});

it("registers one highlight per pattern and a style, without changing the article text", () => {
  const before = document.querySelector("article")?.innerHTML;
  g.__cfl?.show(sentences);
  expect([...registry.keys()].sort()).toEqual(["cfl-driver_as_vehicle", "cfl-no_agent"]);
  expect(document.getElementById("cfl-style")).toBeTruthy();
  expect(document.querySelector("article")?.innerHTML).toBe(before);
});

it("ignores text inside scripts", () => {
  document.querySelector("article p:nth-of-type(2)")?.remove();
  expect(g.__cfl?.show([sentences[2]])).toEqual({ found: 0, total: 1 });
});

it("clears everything it added", () => {
  g.__cfl?.show(sentences);
  g.__cfl?.clear();
  expect(registry.size).toBe(0);
  expect(document.getElementById("cfl-style")).toBeNull();
  expect(g.__cfl?.scrollTo(1)).toBe(false);
});

it("opens a card when a highlighted phrase is clicked, and Escape closes it", () => {
  g.__cfl?.show(sentences);
  const em = document.querySelector("em")!.firstChild!;
  (document as unknown as { caretRangeFromPoint: () => Range }).caretRangeFromPoint = () => {
    const r = document.createRange();
    r.setStart(em, 2);
    return r;
  };
  document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 10, clientY: 10 }));
  expect(document.getElementById("cfl-card")).toBeTruthy();
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  expect(document.getElementById("cfl-card")).toBeNull();
});

it("installs once", () => {
  const first = g.__cfl;
  installHighlighter();
  expect(g.__cfl).toBe(first);
});

it("skips a hidden copy of a sentence in favour of the visible one", () => {
  document.body.insertAdjacentHTML("afterbegin", '<div class="sr">Cyclist struck by streetcar on King Street</div>');
  const hidden = document.querySelector(".sr") as Element & { checkVisibility?: () => boolean };
  for (const el of document.querySelectorAll("*")) {
    (el as Element & { checkVisibility?: () => boolean }).checkVisibility = () => el !== hidden;
  }
  g.__cfl?.show([sentences[0]]);
  const h = registry.get("cfl-driver_as_vehicle") as { ranges: Range[] };
  expect(h.ranges[0].toString()).toBe("streetcar");
  expect(h.ranges[0].startContainer.parentElement?.tagName).toBe("H1");
});

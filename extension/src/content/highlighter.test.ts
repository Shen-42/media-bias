import { afterEach, beforeEach, expect, it } from "vitest";
import type { Mark, PageSentence } from "../marks";
import { type Highlighter, installHighlighter } from "./highlighter";

type G = typeof globalThis & {
  __cfl?: Highlighter;
  __cflMarks?: () => { tag: string; text: string }[];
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
  // jsdom has no layout: every range is one line in the window's top left corner
  Range.prototype.getClientRects = () => [new DOMRect(0, 0, 100, 20)] as unknown as DOMRectList;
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

const CSS_TEXT = "::highlight(cfl-no_agent) { text-decoration: underline; }";
const mark = (tag: Mark["tag"], start: number, end: number): Mark => ({ tag, start, end, title: tag, body: "why", clearer: [], advice: null });

const sentences: PageSentence[] = [
  { index: 0, part: "headline", text: "Cyclist struck by streetcar on King Street", marks: [mark("driver_as_vehicle", 18, 27)] },
  { index: 1, part: "body", text: "A cyclist was struck near Spadina Avenue on Monday night.", marks: [mark("no_agent", 10, 20)] },
  { index: 2, part: "body", text: "A car hit a cyclist on Bloor.", marks: [mark("driver_as_vehicle", 2, 5)] },
  { index: 3, part: "body", text: "A sentence that is not on the page.", marks: [] },
];

it("finds each sentence across nodes and whitespace and marks the matched phrase", () => {
  expect(g.__cfl?.show(sentences, CSS_TEXT)).toEqual({ found: 3, total: 4 });
  expect(g.__cflMarks?.()).toEqual([
    { tag: "driver_as_vehicle", text: "streetcar" },
    { tag: "no_agent", text: "was   struck" },
    { tag: "driver_as_vehicle", text: "car" },
  ]);
});

it("registers one highlight per tag and the style it was given, without changing the article text", () => {
  const before = document.querySelector("article")?.innerHTML;
  g.__cfl?.show(sentences, CSS_TEXT);
  expect([...registry.keys()].sort()).toEqual(["cfl-driver_as_vehicle", "cfl-no_agent"]);
  expect(document.getElementById("cfl-style")?.textContent).toBe(CSS_TEXT);
  expect(document.querySelector("article")?.innerHTML).toBe(before);
});

it("takes the dark styles for marks on a dark background, whatever the system theme", () => {
  // the story is dark; the headline sits outside it, on the page's light background
  document.querySelector("article")!.setAttribute("style", "background-color: rgb(18, 18, 18)");
  g.__cfl?.show(sentences, CSS_TEXT);
  expect([...registry.keys()].sort()).toEqual(["cfl-dark-driver_as_vehicle", "cfl-dark-no_agent", "cfl-driver_as_vehicle"]);
  g.__cfl?.clear();
  expect(registry.size).toBe(0);
});

it("looks through a transparent background to the one behind it", () => {
  document.body.setAttribute("style", "background-color: #101418");
  document.querySelector("article")!.setAttribute("style", "background-color: rgba(0, 0, 0, 0)");
  g.__cfl?.show(sentences, CSS_TEXT);
  expect([...registry.keys()].sort()).toEqual(["cfl-dark-driver_as_vehicle", "cfl-dark-no_agent"]);
  document.body.removeAttribute("style");
});

it("closes the card on Escape when the page stops the key at the document", () => {
  g.__cfl?.show(sentences, CSS_TEXT);
  const em = document.querySelector("em")!.firstChild!;
  (document as unknown as { caretRangeFromPoint: () => Range }).caretRangeFromPoint = () => {
    const r = document.createRange();
    r.setStart(em, 2);
    return r;
  };
  document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 10, clientY: 10 }));
  expect(document.getElementById("cfl-card")).toBeTruthy();
  const stop = (e: Event) => e.stopPropagation();
  window.addEventListener("keydown", stop, true);
  document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  window.removeEventListener("keydown", stop, true);
  expect(document.getElementById("cfl-card")).toBeNull();
});

it("ignores text inside scripts", () => {
  document.querySelector("article p:nth-of-type(2)")?.remove();
  expect(g.__cfl?.show([sentences[2]], CSS_TEXT)).toEqual({ found: 0, total: 1 });
});

it("clears everything it added", () => {
  g.__cfl?.show(sentences, CSS_TEXT);
  g.__cfl?.clear();
  expect(registry.size).toBe(0);
  expect(document.getElementById("cfl-style")).toBeNull();
  expect(g.__cfl?.scrollTo(1)).toBe(false);
});

it("opens a card when a highlighted phrase is clicked, and Escape closes it", () => {
  g.__cfl?.show(sentences, CSS_TEXT);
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

it("opens the card and does not follow the link when the phrase is inside a link (bug 8)", () => {
  document.querySelector("article p:nth-of-type(2)")!.innerHTML = '<a href="/other">A car hit a cyclist on Bloor.</a>';
  g.__cfl?.show(sentences, CSS_TEXT);
  const text = document.querySelector("a")!.firstChild!;
  (document as unknown as { caretRangeFromPoint: () => Range }).caretRangeFromPoint = () => {
    const r = document.createRange();
    r.setStart(text, 3);
    return r;
  };
  const ev = new MouseEvent("click", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
  let reachedPage = false;
  document.querySelector("a")!.addEventListener("click", () => (reachedPage = true));
  document.querySelector("a")!.dispatchEvent(ev);
  expect(document.getElementById("cfl-card")).toBeTruthy();
  expect(ev.defaultPrevented).toBe(true);
  expect(reachedPage).toBe(false);
});

it("leaves a click on unmarked words alone", () => {
  g.__cfl?.show(sentences, CSS_TEXT);
  (document as unknown as { caretRangeFromPoint: () => Range }).caretRangeFromPoint = () => {
    const r = document.createRange();
    r.setStart(document.querySelector("h1")!.firstChild!, 1);
    return r;
  };
  const ev = new MouseEvent("click", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
  document.body.dispatchEvent(ev);
  expect(ev.defaultPrevented).toBe(false);
});

it("shows every mark under the click in one card (bug 10)", () => {
  const two: PageSentence[] = [
    {
      index: 0,
      part: "body",
      text: "A car hit a cyclist on Bloor.",
      marks: [
        { ...mark("driver_as_vehicle", 2, 5), title: "Vehicle shown hitting", body: "first", clearer: ["A driver hit a cyclist on Bloor."] },
        { ...mark("accident_term", 0, 9), title: "Second tag", body: "second", clearer: ["A driver hit a cyclist on Bloor."] },
      ],
    },
  ];
  g.__cfl?.show(two, CSS_TEXT);
  const text = document.querySelector("article p:nth-of-type(2)")!.firstChild!;
  (document as unknown as { caretRangeFromPoint: () => Range }).caretRangeFromPoint = () => {
    const r = document.createRange();
    r.setStart(text, 3);
    return r;
  };
  document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
  expect(g.__cfl?.cardText()).toEqual([
    { title: "Vehicle shown hitting", body: "first", clearer: ["A driver hit a cyclist on Bloor."], advice: null },
    { title: "Second tag", body: "second", clearer: ["A driver hit a cyclist on Bloor."], advice: null },
  ]);
});

it("a card carries a mark's advice in place of a rewritten sentence", () => {
  const said = "Say who or what hit the cyclist, if it's known.";
  const one: PageSentence[] = [
    { index: 0, part: "body", text: "A car hit a cyclist on Bloor.", marks: [{ ...mark("no_agent", 2, 5), advice: said }] },
  ];
  g.__cfl?.show(one, CSS_TEXT);
  const text = document.querySelector("article p:nth-of-type(2)")!.firstChild!;
  (document as unknown as { caretRangeFromPoint: () => Range }).caretRangeFromPoint = () => {
    const r = document.createRange();
    r.setStart(text, 3);
    return r;
  };
  document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
  expect(g.__cfl?.cardText()).toEqual([{ title: "no_agent", body: "why", clearer: [], advice: said }]);
});

it("reports a sentence that has left the page since it was marked (bug 9)", () => {
  // jsdom has no layout
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  window.scrollTo = () => {};
  g.__cfl?.show(sentences, CSS_TEXT);
  expect(g.__cfl?.scrollTo(1)).toBe(true);
  document.querySelector("article p:nth-of-type(1)")?.remove();
  expect(g.__cfl?.scrollTo(1)).toBe(false);
  expect(g.__cfl?.scrollTo(2)).toBe(true);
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
  g.__cfl?.show([sentences[0]], CSS_TEXT);
  const h = registry.get("cfl-driver_as_vehicle") as { ranges: Range[] };
  expect(h.ranges[0].toString()).toBe("streetcar");
  expect(h.ranges[0].startContainer.parentElement?.tagName).toBe("H1");
});

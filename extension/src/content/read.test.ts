import { beforeEach, expect, it } from "vitest";
import type { PageText } from "../pageText";
import { type Highlighter, installHighlighter } from "./highlighter";

// How the page is read (docs/designs/extension-newcomer.md, 1e). jsdom has no layout, so
// hidden text and CSS text-transform are tested in a real browser (e2e/page.spec.ts).
const g = globalThis as typeof globalThis & { __cfl?: Highlighter };
const P = "A cyclist was struck by a pickup truck on Bloor Street on Monday night, police say. ";

function read(html: string, head = "", title = ""): PageText {
  delete g.__cfl;
  document.head.innerHTML = head;
  document.title = title;
  document.body.innerHTML = html;
  installHighlighter();
  return g.__cfl!.read();
}

beforeEach(() => {
  document.documentElement.lang = "en";
});

it("reads the real article when a related-story card comes first (bug 7)", () => {
  const page = read(`
    <article class="card"><h1>Other story</h1><p>Leafs win.</p></article>
    <article><h1>Cyclist struck on Bloor</h1><p>${P}</p><p>${P}</p></article>`);
  expect(page.title).toBe("Cyclist struck on Bloor");
  expect(page.text).not.toContain("Leafs win");
  // the headline is part of the text; the labeler drops a line that repeats the headline
  expect(page.text.split("\n")).toEqual(["Cyclist struck on Bloor", P.trim(), P.trim()]);
});

it("moves from <main> to the <article> inside it that holds most of the text", () => {
  const page = read(`
    <main>
      <article><h1>Cyclist struck on Bloor</h1><p>${P}</p><p>${P}</p><p>${P}</p></article>
      <article><p>Raptors lose in overtime.</p></article>
      <article><p>Council passes budget.</p></article>
    </main>`);
  expect(page.text).toContain("pickup truck");
  expect(page.text).not.toContain("Raptors");
  expect(page.text).not.toContain("Council");
});

it("keeps <main> when the story is split across two containers", () => {
  const page = read(`
    <main>
      <article><p>First half. ${P}</p></article>
      <article><p>Second half. ${P}</p></article>
    </main>`);
  expect(page.text).toContain("First half.");
  expect(page.text).toContain("Second half.");
});

it("reads every entry of a live blog", () => {
  const entries = [1, 2, 3, 4, 5].map((i) => `<article><p>Entry ${i}. ${P}</p></article>`).join("");
  const page = read(`<main>${entries}</main>`);
  for (const i of [1, 2, 3, 4, 5]) expect(page.text).toContain(`Entry ${i}.`);
});

it("measures every step against the first element, not the previous one", () => {
  // inner holds 75% of main, innermost holds 75% of inner (56% of main): stop at inner
  const p = (n: number) => `<p>${"x".repeat(n)}</p>`;
  const page = read(`
    <main>${p(250)}
      <article id="inner">${p(190)}
        <article id="innermost">${p(560)}</article>
      </article>
    </main>`);
  expect(page.text.replace(/\s/g, "").length).toBe(750);
});

it("leaves out comment sections, related lists, asides and navigation inside the article", () => {
  const page = read(`
    <article>
      <p>${P}</p>
      <aside><p>Aside text.</p></aside>
      <nav><p>Nav text.</p></nav>
      <div class="related-stories"><p>Related story text.</p></div>
      <section id="comments"><p>A reader comment.</p></section>
      <div aria-label="Newsletter signup"><p>Sign up now.</p></div>
      <footer><p>Footer text.</p></footer>
    </article>`);
  expect(page.text.trim()).toBe(P.trim());
});

it("does not read form fields, scripts or editable boxes", () => {
  const page = read(`
    <article>
      <p>${P}</p>
      <textarea>A cyclist was hit by my draft comment.</textarea>
      <select><option>Option text</option></select>
      <button>Button text</button>
      <div contenteditable="true">Editable text</div>
      <script>var s = "Script text";</script>
    </article>`);
  expect(page.text.trim()).toBe(P.trim());
});

it("puts a line break between blocks so sentences do not run together", () => {
  const page = read("<article><p>One ends here</p><p>Two starts here</p><div>Three<br>Four</div></article>");
  expect(page.text).toBe("One ends here\nTwo starts here\nThree\nFour");
});

it("takes the headline from the h1 inside the article, not the site name (bug 7)", () => {
  const page = read(`<header><h1>City News</h1></header><article><h1>Cyclist struck</h1><p>${P}</p></article>`);
  expect(page.title).toBe("Cyclist struck");
});

it("else takes the nearest h1 before the article", () => {
  const page = read(
    `<header><h1>City News</h1></header><h1>Cyclist struck</h1><article><p>${P}</p></article><h1>Later</h1>`,
  );
  expect(page.title).toBe("Cyclist struck");
});

it("else takes og:title, else the page title without the site name", () => {
  expect(read(`<article><p>${P}</p></article>`, '<meta property="og:title" content="Cyclist struck">').title).toBe(
    "Cyclist struck",
  );
  const html = `<article><p>${P}</p></article>`;
  expect(read(html, "", "Cyclist struck on Bloor | City News").title).toBe("Cyclist struck on Bloor");
  expect(read(html, "", "Cyclist struck on Bloor – City News").title).toBe("Cyclist struck on Bloor");
});

it("uses the body when the page has no article or main element", () => {
  expect(read(`<div><p>${P}</p></div>`).text.trim()).toBe(P.trim());
});

it("reports the page language and kind", () => {
  document.documentElement.lang = "fr-CA";
  expect(read("<article><p>Un cycliste</p></article>")).toMatchObject({ lang: "fr", kind: "html" });
  document.documentElement.lang = "";
  expect(read("<article><p>x</p></article>").lang).toBe("en");
});

it("reads a story whose own container has a class such as comments-open or has-related", () => {
  for (const cls of ["post comments-open", "story has-related", "article-body related"]) {
    const page = read(`<main><div class="${cls}"><p>${P}</p><p>${P}</p></div><div class="comments"><p>A reader comment.</p></div></main>`);
    expect(page.text, cls).toContain("pickup truck");
    expect(page.text, cls).not.toContain("reader comment");
  }
});

it("matches whole words: commentary is not a comment section", () => {
  const page = read(`
    <article>
      <p>${P}</p>
      <div class="commentary"><p>Kept: an opinion paragraph.</p></div>
      <div id="unrelated-facts"><p>Kept: background.</p></div>
      <div class="story_comments"><p>A reader comment.</p></div>
      <div class="more-stories"><p>Another headline.</p></div>
    </article>`);
  expect(page.text).toContain("Kept: an opinion paragraph.");
  expect(page.text).toContain("Kept: background.");
  expect(page.text).not.toContain("reader comment");
  expect(page.text).not.toContain("Another headline");
});

it("never skips an article element that holds most of the page's paragraph text", () => {
  const page = read(`<article class="has-comments related"><h1>Cyclist struck</h1><p>${P}</p><p>${P}</p></article><footer><p>Footer.</p></footer>`);
  expect(page.title).toBe("Cyclist struck");
  expect(page.text).toContain("pickup truck");
});

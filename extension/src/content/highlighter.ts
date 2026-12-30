import type { PageText } from "../pageText";
import type { Mark, PageSentence } from "../marks";

export interface Highlighter {
  read(): PageText;
  // `css` styles the marks (markStyles.ts): one ::highlight(cfl-<tag>) rule per tag
  show(sentences: PageSentence[], css: string): { found: number; total: number };
  // what the last show() gave, when the marks it made are all still there
  shown(): { found: number; total: number } | null;
  scrollTo(index: number): boolean;
  clear(): void;
  // the open card's text, for tests (the card is in a closed shadow root)
  cardText(): { title: string; body: string; clearer: string[]; advice: string | null }[];
}

// Injected into the article tab with chrome.scripting.executeScript({ func }), so it must
// not use imports or anything outside its own body. It installs `globalThis.__cfl`.
//
// It also reads the page (`read`), so the text that is labeled and the text that is marked
// come from the same place and the same rules. Otherwise a mark could land on other words.
//
// Highlights use the CSS Custom Highlight API on text ranges: the article's DOM is not
// changed. Clicking marked words opens a small card (closed shadow root) with the tag, its
// explanation, the suggested wording if there is one and a close button. The marks arrive
// as data (marks.ts builds their text from copy.ts).
export function installHighlighter(): void {
  const g = globalThis as unknown as { __cfl?: Highlighter };
  if (g.__cfl) return;

  // registered highlight names: one per tag (cfl-<tag>, or cfl-dark-<tag> for marks on a
  // dark background), and the flash on a sentence the popup scrolls to
  let names: string[] = [];

  // Text that is never read: form fields and editable boxes (PRIVACY.md), code, and the card.
  const SKIP = "script,style,noscript,template,textarea,select,option,input,button,[contenteditable]:not([contenteditable=false]),#cfl-card";
  // Parts of an article element that are not the story. Own judgment, not a Chrome rule.
  // Whole words only: "commentary" and "unrelated" do not match.
  const NOT_STORY = /(^|[^a-z0-9])(comments?|related|recommended|more[-_ ]stories|newsletter)([^a-z0-9]|$)/i;
  const BLOCK = new Set(["P", "DIV", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "SECTION", "ARTICLE", "TR", "FIGCAPTION"]);

  // Soft hyphens, zero-width spaces and word joiners: the reader does not see them, and one
  // inside a word hides the word from the labeler.
  const INVISIBLE = /[\u00ad\u200b\u2060\ufeff]/g;
  const squeeze = (s: string) => s.replace(INVISIBLE, "").replace(/\s+/g, "");

  function shown(el: Element): boolean {
    const e = el as Element & { checkVisibility?: (o: object) => boolean };
    if (!e.checkVisibility) return true; // not supported (tests): treat as visible
    // Chrome before 121 knows only the first two option names, later versions the last two
    if (e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true })) return true;
    // display: contents: the element has no box of its own, so Chrome calls it hidden, but
    // what is in it shows wherever its parent shows its content
    const s = getComputedStyle(el);
    const up = el.parentElement;
    if (s.display !== "contents" || s.visibility !== "visible" || !up) return false;
    const closed = up.matches("details:not([open])") && el.tagName !== "SUMMARY";
    return !closed && getComputedStyle(up).contentVisibility !== "hidden" && shown(up);
  }

  // With less text than this the popup says it found no article (MIN_TEXT in popup/App.tsx).
  const MIN_TEXT = 200;
  // True while storyRoot() looks for a story that is not written in <p> elements.
  let anyText = false;

  // Characters of visible text under an element, in any kind of element.
  function visibleText(el: Element, story: boolean): number {
    let n = 0;
    if (shown(el)) walk(el, story, (t) => (n += t.nodeType === Node.TEXT_NODE ? (t as Text).data.replace(/\s+/g, "").length : 0));
    return n;
  }

  // Characters of visible paragraph text under an element.
  function paragraphs(el: Element): number {
    // on the second look, only an element with the headline in it can be the story's own container
    if (anyText && el.querySelector("h1")) return visibleText(el, false);
    let n = 0;
    for (const p of el.querySelectorAll("p")) {
      if (!p.closest(SKIP) && shown(p)) n += (p.textContent ?? "").replace(/\s+/g, "").length;
    }
    return n;
  }

  // Paragraph text by element, kept for one read() or show(): mainText() starts both and
  // empties it. Counting the whole page again for every comment froze pages with many.
  let counted = new WeakMap<Element, number>();
  function paragraphsOnce(el: Element): number {
    const n = counted.get(el) ?? paragraphs(el);
    counted.set(el, n);
    return n;
  }

  function notStory(el: Element): boolean {
    // WordPress prints an article's topics as classes: tag-newsletter is a story about one
    const classes = typeof el.className === "string" ? el.className.replace(/(^|\s)(tag|category)-\S+/g, " ") : "";
    const named =
      /^(ASIDE|NAV|FOOTER)$/.test(el.tagName) ||
      NOT_STORY.test(`${el.id} | ${classes} | ${el.getAttribute("aria-label") ?? ""}`);
    // Some sites put "comments-open" or "has-related" on the story's own container: an
    // element that holds most of the page's paragraph text is never left out.
    return named && 2 * paragraphsOnce(el) <= paragraphsOnce(document.body);
  }

  // Walks the text under `root`. With `story`, the parts that are not the story are left out.
  function walk(root: Node, story: boolean, visit: (n: Text | Element) => void) {
    // the walker tests only what is below `root`, and the whole page can be an editable box
    if ((root as Element).closest(SKIP)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(n) {
        if (n.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        const el = n as Element;
        if (el.matches(SKIP) || (story && notStory(el)) || !shown(el)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) visit(n as Text | Element);
  }

  // Whether the page puts the element's text on lines of its own. The browser also calls a
  // floated or positioned <span> a block, but that can be a drop cap in the middle of a sentence.
  function ownLine(el: Element): boolean {
    if (BLOCK.has(el.tagName)) return true;
    // In a flex or grid line, a link or bold word is called a block too, though it is part of
    // the sentence when the line has text of its own.
    const up = el.parentElement;
    if (up && /flex|grid/.test(getComputedStyle(up).display) && [...up.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n as Text).data.trim())) return false;
    const s = getComputedStyle(el);
    return !/^(inline|contents|ruby|none)/.test(s.display) && s.float === "none" && !/^(absolute|fixed)$/.test(s.position);
  }

  // The page's text as typed (not innerText, which applies CSS text-transform), one line
  // per block so sentences do not run together.
  function textOf(root: Element, story: boolean): string {
    let out = "";
    let block: Element | null | undefined;
    walk(root, story, (n) => {
      if (n.nodeType !== Node.TEXT_NODE) {
        // a heading stays on one line: the labeler drops a line only when it equals the headline
        if ((n as Element).tagName === "BR") out += (n as Element).closest("h1,h2,h3,h4,h5,h6") ? " " : "\n";
        return;
      }
      let b: Element | null = n.parentElement;
      while (b && b !== root && !ownLine(b)) b = b.parentElement;
      if (block !== undefined && b !== block) {
        // a heading stays on one line: the labeler drops a line only when it equals the headline
        const heading = b?.closest("h1,h2,h3,h4,h5,h6");
        out += heading && heading === block?.closest("h1,h2,h3,h4,h5,h6") ? " " : "\n";
      }
      block = b;
      out += (n as Text).data.replace(INVISIBLE, "").replace(/\s+/g, " ");
    });
    return out
      .split("\n")
      .map((l) => l.replace(/ +/g, " ").trim())
      .filter(Boolean)
      .join("\n");
  }

  // The main text: among <article> and <main>, start from the one with the most paragraph
  // text, then move to the innermost one inside it that still holds seven tenths of that amount.
  function mainText(): Element {
    counted = new WeakMap();
    const inNotStory = (el: Element, within: Element | null) => {
      for (let p = el.parentElement; p && p !== within; p = p.parentElement) if (notStory(p)) return true;
      return false;
    };
    const amount = (el: Element) => {
      let n = 0;
      for (const p of el.querySelectorAll("p")) {
        if (!p.closest(SKIP) && !inNotStory(p, el) && !notStory(p) && shown(p)) n += (p.textContent ?? "").replace(/\s+/g, "").length;
      }
      return n;
    };
    const candidates = [...document.querySelectorAll("article, main")]
      .filter((el) => !el.closest(SKIP) && !notStory(el) && !inNotStory(el, null))
      .map((el) => ({ el, n: amount(el) }));
    if (!candidates.length) return document.body;
    // no paragraphs in any of them: compare all their text, or the first would win with none
    if (anyText || candidates.every((c) => !c.n)) for (const c of candidates) c.n = visibleText(c.el, true);
    let start = candidates[0];
    for (const c of candidates) if (c.n > start.n) start = c;
    const inner = candidates.filter((c) => c.el !== start.el && start.el.contains(c.el) && c.n >= 0.7 * start.n);
    const innermost = inner.find((c) => !inner.some((d) => d.el !== c.el && c.el.contains(d.el)));
    return (innermost ?? start).el;
  }

  function headlineH1(root: Element): Element | undefined {
    const inStory = (el: Element) => {
      if (el.closest(SKIP) || !shown(el)) return false;
      for (let p = el.parentElement; p && p !== root && p !== document.body; p = p.parentElement) if (notStory(p)) return false;
      return true;
    };
    let h1s = [...document.querySelectorAll("h1")].filter(inStory);
    // "has-comments" can also be a class on the headline's own box: with no other h1, take it
    if (!h1s.length) h1s = [...document.querySelectorAll("h1")].filter((h) => !h.closest(`${SKIP},aside,nav,footer`) && shown(h));
    const lastBefore = (el: Element) => h1s.filter((h) => h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
    if (root === document.body) {
      // The whole page can start with a site name in an h1: take the last h1 before the first
      // paragraph that is longer than a tagline or a date. Own judgment, not a Chrome rule.
      const first = [...root.querySelectorAll("p")].find((p) => (p.textContent ?? "").trim().length >= 80 && inStory(p));
      return (first && lastBefore(first)) ?? h1s[0];
    }
    return h1s.find((h) => root.contains(h)) ?? lastBefore(root);
  }

  function headline(root: Element): string {
    const h = headlineH1(root);
    const fromH1 = h ? textOf(h, false).replace(/\n/g, " ").trim() : "";
    if (fromH1) return fromH1;
    const og = document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim();
    if (og) {
      // "Headline | Site name" above a story that has the headline alone: take the story's line,
      // or it is counted twice. Only a line that is most of og:title, not a section name.
      const own = textOf(root, true)
        .split("\n")
        .find((l) => og.startsWith(l) && /^ [|–—-] /.test(og.slice(l.length)) && 2 * l.length > og.length);
      return own ?? og;
    }
    // the page title without the site name: the part after the last separator
    const t = document.title;
    const cut = Math.max(t.lastIndexOf(" | "), t.lastIndexOf(" - "), t.lastIndexOf(" – "));
    return (cut > 0 ? t.slice(0, cut) : t).trim();
  }

  // The page's language code. "en_US", "eng" and "English" are common mistakes for "en". A
  // value that cannot be a code, such as an unfilled "{{lang}}", counts as none given.
  function language(): string {
    const code = /^[a-z]{2,8}(?![a-z])/.exec(document.documentElement.lang.trim().toLowerCase())?.[0] ?? "en";
    return code === "eng" || code === "english" ? "en" : code;
  }

  let marks: { range: Range; mark: Mark }[] = [];
  let sentenceRanges: (Range | null)[] = [];
  let last: { found: number; total: number } | null = null;
  let card: HTMLElement | null = null;
  let flashTimer: ReturnType<typeof setTimeout> | undefined;

  // The element that read() and show() use: the main text. Only when that is too short for
  // the popup to label, look again counting all text, then try the whole page.
  function storyRoot(): Element {
    anyText = false;
    const main = mainText();
    const length = textOf(main, true).length;
    if (length >= MIN_TEXT) return main;
    // The rest of the page has few paragraphs too: this is a short story beside links or lists.
    const own = paragraphs(main);
    if (main !== document.body && own > 0 && paragraphs(document.body) - own < MIN_TEXT) return main;
    anyText = true;
    const other = mainText();
    if (textOf(other, true).length >= MIN_TEXT) return other;
    // An element with text and an h1 of its own is a short story: the rest of the page is not it.
    const brief = main !== document.body && length > 0 && main.querySelector("h1");
    // the page must hold a story's worth of text besides the element, not a few stray words
    if (!brief && textOf(document.body, true).length >= length + MIN_TEXT) return document.body;
    // nothing better: the first choice, measured in the first way again
    anyText = false;
    return mainText();
  }

  interface Index {
    nodes: Text[];
    starts: number[];
    compact: string;
    map: number[]; // compact position -> position in the concatenated text
    cursor: number; // where the next body sentence search starts (repeated sentences)
  }

  function index(root: Node, story: boolean): Index {
    const nodes: Text[] = [];
    const starts: number[] = [];
    let full = "";
    walk(root, story, (n) => {
      if (n.nodeType !== Node.TEXT_NODE) return;
      nodes.push(n as Text);
      starts.push(full.length);
      full += (n as Text).data;
    });
    // Compare without whitespace and invisible characters: the text the labeler saw and the
    // DOM text differ in those, never in the other characters.
    let compact = "";
    const map: number[] = [];
    for (let i = 0; i < full.length; i++) {
      if (squeeze(full[i])) {
        compact += full[i];
        map.push(i);
      }
    }
    return { nodes, starts, compact, map, cursor: 0 };
  }

  function nodeAt(ix: Index, pos: number): [Text, number] {
    let lo = 0;
    let hi = ix.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ix.starts[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return [ix.nodes[lo], pos - ix.starts[lo]];
  }

  // Range over compact characters [cs, ce).
  function range(ix: Index, cs: number, ce: number): Range {
    const r = document.createRange();
    const [sn, so] = nodeAt(ix, ix.map[cs]);
    const [en, eo] = nodeAt(ix, ix.map[ce - 1]);
    r.setStart(sn, so);
    r.setEnd(en, eo + 1);
    return r;
  }

  function visible(node: Node): boolean {
    return !node.parentElement || shown(node.parentElement);
  }

  function locate(ix: Index, s: PageSentence): { sentence: Range; parts: { range: Range; mark: Mark }[] } | null {
    const target = squeeze(s.text);
    if (!target) return null;
    // Pages often repeat a headline or sentence in hidden markup (menus, share widgets,
    // screen-reader copies). Take the first visible occurrence, searching from the cursor.
    const occurrences = (from: number) => {
      const out: number[] = [];
      for (let i = ix.compact.indexOf(target, from); i >= 0; i = ix.compact.indexOf(target, i + 1)) out.push(i);
      return out;
    };
    const all = [...occurrences(ix.cursor), ...occurrences(0).filter((i) => i < ix.cursor)];
    if (!all.length) return null;
    const at = all.find((i) => visible(nodeAt(ix, ix.map[i])[0])) ?? all[0];
    if (s.part === "body") ix.cursor = at + target.length;
    const c = (off: number) => at + squeeze(s.text.slice(0, off)).length;
    const parts = s.marks
      .filter((m) => c(m.end) > c(m.start))
      .map((m) => ({ range: range(ix, c(m.start), c(m.end)), mark: m }));
    return { sentence: range(ix, at, at + target.length), parts };
  }

  function rgba(color: string): number[] | null {
    const m = /^rgba?\(([^)]+)\)$/.exec(color);
    if (m) return m[1].split(/[\s,/]+/).map(Number);
    // another notation (oklch(), color()): the browser converts it
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  }

  // Whether the text at `node` sits on a dark background. The page's own colours decide,
  // not the system theme: the first background colour behind the text that is not see-through.
  // With none, the reader sees the browser's canvas, which is dark only when the page opts
  // in to dark colours and the system asks for them. Background images are not read.
  function onDark(node: Node): boolean {
    for (let el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement; el; el = el.parentElement) {
      const c = rgba(getComputedStyle(el).backgroundColor);
      if (!c || c.length < 3 || (c[3] ?? 1) < 0.5) continue;
      const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      // below this luminance, light lines have more contrast than dark ones
      return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.179;
    }
    const scheme = getComputedStyle(document.documentElement).colorScheme ?? "";
    return /dark/.test(scheme) && !!globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches;
  }

  const nameFor = (range: Range, tag: string) => (onDark(range.startContainer) ? `cfl-dark-${tag}` : `cfl-${tag}`);

  function unpaint() {
    const reg = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
    for (const name of [...names, "cfl-flash", "cfl-dark-flash"]) reg?.delete(name);
    names = [];
  }

  function paint() {
    const reg = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
    const H = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (!reg || !H) return;
    unpaint();
    const byName = new Map<string, Range[]>();
    for (const m of marks) {
      const name = nameFor(m.range, m.mark.tag);
      byName.set(name, [...(byName.get(name) ?? []), m.range]);
    }
    for (const [name, ranges] of byName) {
      reg.set(name, new H(...ranges));
      names.push(name);
    }
  }

  function closeCard() {
    card?.remove();
    card = null;
    cardMarks = [];
  }

  let cardMarks: Mark[] = [];

  // One card for every mark under the click (two patterns can cover the same words).
  // `words`: the box around the clicked marked words. The card goes under it, or over it
  // when there is more room there, and never on it.
  function openCard(hits: Mark[], x: number, words: { top: number; bottom: number }) {
    closeCard();
    cardMarks = hits;
    card = document.createElement("div");
    card.id = "cfl-card";
    // the page's own rules reach this element (div:empty{display:none}): reset them all
    card.style.cssText = `all:initial!important;position:fixed!important;z-index:2147483647!important;left:${Math.max(8, Math.min(x, innerWidth - 328))}px!important;top:0!important`;
    const root = card.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `
      .c { width: 300px; box-sizing: border-box; overflow-y: auto; font: 13px/1.45 system-ui, sans-serif; color: #1d1d1f; background: #fff;
           border: 1px solid #dadce0; border-radius: 8px; padding: 10px 12px; box-shadow: 0 4px 16px rgba(0,0,0,.18); }
      .t { font-weight: 600; margin: 0 0 4px; }
      .e { color: #5f6368; margin: 0 0 8px; }
      .s { margin: 0 0 8px; }
      .s b { font-weight: 600; }
      .r { display: flex; justify-content: flex-end; }
      button { font: inherit; padding: 4px 10px; border-radius: 6px; border: 1px solid #dadce0; background: #f1f3f4; color: inherit; cursor: pointer; }
      button:focus-visible { outline: 2px solid #1a73e8; outline-offset: 1px; }
      @media (prefers-color-scheme: dark) {
        .c { color: #e8eaed; background: #292a2d; border-color: #5f6368; }
        .e { color: #bdc1c6; }
        button { background: #3c4043; border-color: #5f6368; }
      }`;
    const box = document.createElement("div");
    box.className = "c";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", hits.map((m) => m.title).join("; "));
    for (const mark of hits) {
      const t = document.createElement("p");
      t.className = "t";
      t.textContent = mark.title;
      const e = document.createElement("p");
      e.className = "e";
      e.textContent = mark.body;
      box.append(t, e);
    }
    // marks under one click are of one sentence, so its suggested wordings show once
    for (const text of new Set(hits.flatMap((m) => m.clearer))) {
      const s = document.createElement("p");
      s.className = "s";
      const label = document.createElement("b");
      label.textContent = "Suggested wording:";
      s.append(label, ` ${text}`);
      box.append(s);
    }
    // advice stands where a rewritten sentence would: the sentence names no one as hitting
    for (const text of new Set(hits.flatMap((m) => (m.advice ? [m.advice] : [])))) {
      const s = document.createElement("p");
      s.className = "s";
      s.textContent = text;
      box.append(s);
    }
    const row = document.createElement("div");
    row.className = "r";
    const close = document.createElement("button");
    close.textContent = "Close";
    close.addEventListener("click", closeCard);
    row.append(close);
    box.append(row);
    root.append(style, box);
    document.documentElement.append(card);
    const gap = 8;
    const below = innerHeight - words.bottom - 2 * gap;
    const above = words.top - 2 * gap;
    const height = box.getBoundingClientRect().height;
    const under = height <= below || below >= above;
    // too tall for the side it is on: the card scrolls inside
    box.style.maxHeight = `${Math.max(under ? below : above, 0)}px`;
    const shown = Math.min(height, Math.max(under ? below : above, 0));
    card.style.setProperty("top", `${under ? words.bottom + gap : words.top - gap - shown}px`, "important");
    close.focus({ preventScroll: true });
  }

  function caret(x: number, y: number): [Node, number] | null {
    const d = document as Document & {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    };
    const p = d.caretPositionFromPoint?.(x, y);
    if (p) return [p.offsetNode, p.offset];
    const r = document.caretRangeFromPoint?.(x, y);
    return r ? [r.startContainer, r.startOffset] : null;
  }

  // Whether a click landed on the words of a range. The caret cannot tell: it is the nearest
  // text, however far away. Chrome rounds a click down to a whole pixel, so any part of that
  // pixel counts. A click from the keyboard or from element.click() is at 0,0: on no words.
  function onWords(r: Range, x: number, y: number): boolean {
    if (!x && !y) return false;
    return [...r.getClientRects()].some((b) => b.width > 0 && x + 1 > b.left && x < b.right && y + 1 > b.top && y < b.bottom);
  }

  function onClick(ev: MouseEvent) {
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return; // new tab, new window, download
    if (card && ev.composedPath().includes(card)) return;
    // The end of a drag that selected text. A plain click can also find text selected (Chrome
    // drops the selection only after the click), so the mouse must have moved too.
    if (getSelection()?.isCollapsed === false && Math.hypot(ev.clientX - pressed.x, ev.clientY - pressed.y) > 3) return closeCard();
    const at = caret(ev.clientX, ev.clientY);
    const hits = at
      ? marks.filter((m) => {
          try {
            // the caret is in something else when the page shows it on top of the marked words
            return m.range.isPointInRange(at[0], at[1]) && onWords(m.range, ev.clientX, ev.clientY);
          } catch {
            return false;
          }
        })
      : [];
    if (!hits.length) return closeCard();
    // marked words inside a link: open the card, do not follow the link
    ev.preventDefault();
    ev.stopPropagation();
    // the box around every marked range under the click (jsdom has no range boxes)
    const boxes = hits.map((h) => h.range.getBoundingClientRect?.()).filter((b): b is DOMRect => !!b && b.height > 0);
    const words = boxes.length
      ? { top: Math.min(...boxes.map((b) => b.top)), bottom: Math.max(...boxes.map((b) => b.bottom)) }
      : { top: ev.clientY - 8, bottom: ev.clientY + 8 };
    openCard(
      hits.map((h) => h.mark),
      ev.clientX,
      words,
    );
  }

  let pressed = { x: 0, y: 0 }; // where the mouse button last went down

  function onDown(ev: MouseEvent) {
    pressed = { x: ev.clientX, y: ev.clientY };
  }

  function onKey(ev: KeyboardEvent) {
    if (ev.key === "Escape") closeCard();
  }

  const api: Highlighter = {
    read() {
      const root = storyRoot();
      return {
        title: headline(root).replace(INVISIBLE, ""),
        text: textOf(root, true),
        lang: language(),
        kind: document.contentType === "application/pdf" ? "pdf" : "html",
      };
    },
    cardText: () => cardMarks.map((m) => ({ title: m.title, body: m.body, clearer: m.clearer, advice: m.advice })),
    show(sentences, css) {
      api.clear();
      // the same main text that read() gave the labeler; the headline may sit outside it
      const article = storyRoot();
      const ixBody = index(article, true);
      const ixPage = index(document.body, false);
      // the h1 first: a breadcrumb or a trending list above it can repeat its words
      const h1 = headlineH1(article);
      const ixHeadline = h1 ? index(h1, false) : ixPage;
      let found = 0;
      sentenceRanges = sentences.map((s) => {
        const hit = locate(s.part === "headline" ? ixHeadline : ixBody, s) ?? locate(ixPage, s);
        if (!hit) return null;
        found++;
        marks.push(...hit.parts);
        return hit.sentence;
      });
      const style = document.createElement("style");
      style.id = "cfl-style";
      style.textContent = css;
      document.head.append(style);
      paint();
      addEventListener("mousedown", onDown, true);
      document.addEventListener("click", onClick, true);
      // on the window, first in line: a page that stops the key lower down cannot keep the card open
      addEventListener("keydown", onKey, true);
      last = { found, total: sentences.length };
      return last;
    },
    shown() {
      // a range collapses when the page removes its text
      const there = [...marks.map((m) => m.range), ...sentenceRanges].every((r) => !r || (!r.collapsed && r.startContainer.isConnected));
      return there && document.getElementById("cfl-style") ? last : null;
    },
    scrollTo(i) {
      const r = sentenceRanges[i];
      // a range collapses when the page removes its text after it was marked
      if (!r || r.collapsed || !r.startContainer.isConnected) return false;
      // the page can also hide it, for example in a closed <details>. Opacity does not count:
      // some pages fade text in only once it is on screen.
      let box = r.startContainer.parentElement;
      // a display: contents element has no box of its own, though its text shows
      while (box && getComputedStyle(box).display === "contents") box = box.parentElement;
      if (box?.checkVisibility?.({ checkVisibilityCSS: true, visibilityProperty: true }) === false) return false;
      const rect = r.getBoundingClientRect();
      let top = rect.top;
      // on some pages body, main or another box scrolls: scroll each one, innermost first
      for (let el = r.startContainer.parentElement; el && el !== document.documentElement; el = el.parentElement) {
        if (!/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
        // body's overflow applies to the window unless the html element sets its own
        if (el === document.body && getComputedStyle(document.documentElement).overflowY === "visible") continue;
        const from = el.scrollTop;
        const wanted = from + top - el.getBoundingClientRect().top - el.clientHeight / 3;
        const to = Math.max(0, Math.min(wanted, el.scrollHeight - el.clientHeight));
        el.scrollTo({ top: to, behavior: "smooth" });
        top -= to - from;
      }
      scrollTo({ top: scrollY + top - innerHeight / 3, behavior: "smooth" });
      const reg = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
      const H = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
      if (reg && H) {
        const flash = nameFor(r, "flash");
        // the last flash may have the other name, and its timer is cancelled below
        for (const name of ["cfl-flash", "cfl-dark-flash"]) reg.delete(name);
        reg.set(flash, new H(r));
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => reg.delete(flash), 1500);
      }
      return true;
    },
    clear() {
      unpaint();
      document.getElementById("cfl-style")?.remove();
      closeCard();
      removeEventListener("mousedown", onDown, true);
      document.removeEventListener("click", onClick, true);
      removeEventListener("keydown", onKey, true);
      marks = [];
      sentenceRanges = [];
    },
  };
  g.__cfl = api;
  // for tests: the located ranges' text, and with `rects` their position on screen
  (g as { __cflMarks?: (rects?: boolean) => unknown[] }).__cflMarks = (rects = false) =>
    marks.map((m) => ({
      tag: m.mark.tag,
      text: m.range.toString(),
      ...(rects ? { rect: m.range.getBoundingClientRect().toJSON() } : {}),
    }));
}

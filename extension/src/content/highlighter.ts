import type { Mark, PageSentence } from "../patterns";

export interface Highlighter {
  show(sentences: PageSentence[]): { found: number; total: number };
  scrollTo(index: number): boolean;
  clear(): void;
}

// Injected into the article tab with chrome.scripting.executeScript({ func }), so it must
// not use imports or anything outside its own body. It installs `globalThis.__cfl`.
//
// Highlights use the CSS Custom Highlight API on text ranges: the article's DOM is not
// changed. Clicking a highlighted phrase opens a small card (closed shadow root) with the
// pattern, the rule evidence and a button that opens the bundled rules page.
export function installHighlighter(): void {
  const g = globalThis as unknown as { __cfl?: Highlighter };
  if (g.__cfl) return;

  const NAMES = ["no_agent", "driver_as_vehicle", "vru_as_actor", "accident_term", "quoted", "flash"];
  const STYLE = `
    ::highlight(cfl-no_agent) { background-color: rgba(217,119,6,.2); text-decoration: underline solid #d97706 2px; }
    ::highlight(cfl-driver_as_vehicle) { background-color: rgba(217,119,6,.2); text-decoration: underline dashed #d97706 2px; }
    ::highlight(cfl-vru_as_actor) { background-color: rgba(217,119,6,.2); text-decoration: underline dotted #d97706 3px; }
    ::highlight(cfl-accident_term) { background-color: rgba(217,119,6,.2); text-decoration: underline double #d97706; }
    ::highlight(cfl-quoted) { text-decoration: underline solid rgba(128,128,128,.6) 1px; }
    ::highlight(cfl-flash) { background-color: rgba(217,119,6,.5); }`;

  let marks: { range: Range; mark: Mark }[] = [];
  let sentenceRanges: (Range | null)[] = [];
  let card: HTMLElement | null = null;
  let flashTimer: ReturnType<typeof setTimeout> | undefined;

  interface Index {
    nodes: Text[];
    starts: number[];
    compact: string;
    map: number[]; // compact position -> position in the concatenated text
    cursor: number; // where the next body sentence search starts (repeated sentences)
  }

  function index(root: Node): Index {
    const nodes: Text[] = [];
    const starts: number[] = [];
    let full = "";
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p || p.closest("script,style,noscript,template,#cfl-card")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      nodes.push(n as Text);
      starts.push(full.length);
      full += (n as Text).data;
    }
    // Compare without whitespace: innerText (what the labeler saw) and DOM text differ
    // in line breaks and spacing, never in the other characters.
    let compact = "";
    const map: number[] = [];
    for (let i = 0; i < full.length; i++) {
      if (!/\s/.test(full[i])) {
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
    const el = node.parentElement as (Element & { checkVisibility?: (o: object) => boolean }) | null;
    if (!el?.checkVisibility) return true; // not supported (tests): treat as visible
    return el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  }

  function locate(ix: Index, s: PageSentence): { sentence: Range; parts: { range: Range; mark: Mark }[] } | null {
    const target = s.text.replace(/\s+/g, "");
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
    const c = (off: number) => at + s.text.slice(0, off).replace(/\s+/g, "").length;
    const parts = s.marks
      .filter((m) => c(m.end) > c(m.start))
      .map((m) => ({ range: range(ix, c(m.start), c(m.end)), mark: m }));
    return { sentence: range(ix, at, at + target.length), parts };
  }

  function paint() {
    const reg = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
    const H = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (!reg || !H) return;
    for (const name of NAMES) reg.delete(`cfl-${name}`);
    for (const name of NAMES.slice(0, -1)) {
      const rs = marks.filter((m) => m.mark.pattern === name).map((m) => m.range);
      if (rs.length) reg.set(`cfl-${name}`, new H(...rs));
    }
  }

  function closeCard() {
    card?.remove();
    card = null;
  }

  function openCard(mark: Mark, x: number, y: number) {
    closeCard();
    card = document.createElement("div");
    card.id = "cfl-card";
    card.style.cssText = `position:fixed;z-index:2147483647;left:${Math.max(8, Math.min(x, innerWidth - 328))}px;top:${y + 16 > innerHeight - 180 ? Math.max(8, y - 180) : y + 16}px`;
    const root = card.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `
      .c { width: 300px; font: 13px/1.45 system-ui, sans-serif; color: #1d1d1f; background: #fff;
           border: 1px solid #dadce0; border-radius: 8px; padding: 10px 12px; box-shadow: 0 4px 16px rgba(0,0,0,.18); }
      .t { font-weight: 600; margin: 0 0 4px; }
      .e { color: #5f6368; margin: 0 0 8px; }
      .r { display: flex; gap: 8px; justify-content: flex-end; }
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
    box.setAttribute("aria-label", mark.title);
    const t = document.createElement("p");
    t.className = "t";
    t.textContent = mark.title;
    const e = document.createElement("p");
    e.className = "e";
    e.textContent = `Rule evidence: ${mark.evidence}`;
    const row = document.createElement("div");
    row.className = "r";
    const rule = document.createElement("button");
    rule.textContent = "Read the rule";
    rule.addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "cfl-open-rule", anchor: mark.anchor });
      closeCard();
    });
    const close = document.createElement("button");
    close.textContent = "Close";
    close.addEventListener("click", closeCard);
    row.append(rule, close);
    box.append(t, e, row);
    root.append(style, box);
    document.documentElement.append(card);
    rule.focus({ preventScroll: true });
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

  function onClick(ev: MouseEvent) {
    if (card && ev.composedPath().includes(card)) return;
    const at = caret(ev.clientX, ev.clientY);
    const hit = at && marks.find((m) => {
      try {
        return m.range.isPointInRange(at[0], at[1]);
      } catch {
        return false;
      }
    });
    if (hit) openCard(hit.mark, ev.clientX, ev.clientY);
    else closeCard();
  }

  function onKey(ev: KeyboardEvent) {
    if (ev.key === "Escape") closeCard();
  }

  const api: Highlighter = {
    show(sentences) {
      api.clear();
      const article = document.querySelector("article") || document.querySelector("main") || document.body;
      const ixBody = index(article);
      const ixPage = article === document.body ? ixBody : index(document.body);
      let found = 0;
      sentenceRanges = sentences.map((s) => {
        const hit = locate(s.part === "headline" ? ixPage : ixBody, s) ?? (s.part === "body" ? locate(ixPage, s) : null);
        if (!hit) return null;
        found++;
        marks.push(...hit.parts);
        return hit.sentence;
      });
      const style = document.createElement("style");
      style.id = "cfl-style";
      style.textContent = STYLE;
      document.head.append(style);
      paint();
      document.addEventListener("click", onClick, true);
      document.addEventListener("keydown", onKey, true);
      return { found, total: sentences.length };
    },
    scrollTo(i) {
      const r = sentenceRanges[i];
      if (!r) return false;
      const rect = r.getBoundingClientRect();
      scrollTo({ top: scrollY + rect.top - innerHeight / 3, behavior: "smooth" });
      const reg = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
      const H = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
      if (reg && H) {
        reg.set("cfl-flash", new H(r));
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => reg.delete("cfl-flash"), 1500);
      }
      return true;
    },
    clear() {
      const reg = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
      for (const name of NAMES) reg?.delete(`cfl-${name}`);
      document.getElementById("cfl-style")?.remove();
      closeCard();
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey, true);
      marks = [];
      sentenceRanges = [];
    },
  };
  g.__cfl = api;
  // for tests: the located ranges' text, and with `rects` their position on screen
  (g as { __cflMarks?: (rects?: boolean) => unknown[] }).__cflMarks = (rects = false) =>
    marks.map((m) => ({
      pattern: m.mark.pattern,
      text: m.range.toString(),
      ...(rects ? { rect: m.range.getBoundingClientRect().toJSON() } : {}),
    }));
}

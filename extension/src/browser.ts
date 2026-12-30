import { type Highlighter, installHighlighter } from "./content/highlighter";
import type { Report } from "./labeler";
import { DEFAULT_TITLE, badgeText, badgeTitle } from "./copy";
import { highlightCss } from "./markStyles";
import type { PageSentence } from "./marks";
import { PageError, type PageText, pageOf, restricted } from "./pageText";

// The bundled About page.
export const HELP_URL = "src/help/index.html";

export interface Tab {
  id: number;
  url: string;
}

// Saved per tab in chrome.storage.session: memory only, cleared when the browser closes or
// the tab navigates (background.ts). Never written to disk.
export interface Saved {
  url: string;
  labeled: Report;
  highlights: boolean;
}

// Everything the popup needs from Chrome, so tests can pass a fake.
export interface Browser {
  activeTab(): Promise<Tab>;
  // Rejects with a PageError when the page cannot be read.
  readPage(tab: Tab): Promise<PageText>;
  // The tab's address now; null when the tab is gone or Chrome withholds the address.
  currentUrl(tab: Tab): Promise<string | null>;
  clearBadge(tab: Tab): Promise<void>;
  load(tab: Tab): Promise<Saved | null>;
  save(tab: Tab, saved: Saved): Promise<void>;
  setBadge(tab: Tab, labeled: Report): Promise<void>;
  // `ifGone`: leaves the page alone when every mark is still there.
  highlight(tab: Tab, sentences: PageSentence[], ifGone?: boolean): Promise<{ found: number; total: number }>;
  scrollTo(tab: Tab, index: number): Promise<boolean>;
  clearHighlights(tab: Tab): Promise<void>;
  openHelp(): void;
  // the installed version, from the manifest
  version(): string;
}

const key = (tab: Tab) => `tab:${tab.id}`;

async function run<A extends unknown[], R>(tab: Tab, func: (...args: A) => R, args: A): Promise<R> {
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args });
  return res?.result as R;
}

export const chromeBrowser: Browser = {
  async activeTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) throw new Error("no active tab");
    // activeTab grants the URL of the tab the user clicked on
    return { id: tab.id, url: tab.url ?? "" };
  },
  async readPage(tab) {
    if (restricted(tab.url)) throw new PageError("restricted");
    try {
      await run(tab, installHighlighter, []);
    } catch {
      // any rejection of the first script is a refusal by Chrome (its PDF viewer included)
      throw new PageError(/\.pdf$/i.test(pageOf(tab.url).split("?")[0]) ? "pdf" : "restricted");
    }
    const page = await run(
      tab,
      () => {
        try {
          return (globalThis as unknown as { __cfl: Highlighter }).__cfl.read();
        } catch {
          return null;
        }
      },
      [],
    ).catch(() => null);
    if (!page) throw new PageError("failed");
    return page;
  },
  async currentUrl(tab) {
    try {
      return (await chrome.tabs.get(tab.id)).url || null;
    } catch {
      return null;
    }
  },
  async clearBadge(tab) {
    await chrome.action.setBadgeText({ tabId: tab.id, text: "" });
    await chrome.action.setTitle({ tabId: tab.id, title: DEFAULT_TITLE });
  },
  async load(tab) {
    const saved = (await chrome.storage.session.get(key(tab)))[key(tab)] as Saved | undefined;
    if (!saved) return null;
    if (pageOf(saved.url) === pageOf(tab.url)) return saved;
    // a result for another address (the page changed its address without loading)
    await chrome.storage.session.remove(key(tab));
    return null;
  },
  save: (tab, saved) => chrome.storage.session.set({ [key(tab)]: saved }),
  async setBadge(tab, labeled) {
    await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: "#5f6368" });
    await chrome.action.setBadgeTextColor({ tabId: tab.id, color: "#ffffff" });
    await chrome.action.setBadgeText({ tabId: tab.id, text: badgeText(labeled.summary) });
    await chrome.action.setTitle({ tabId: tab.id, title: badgeTitle(labeled.summary) });
  },
  async highlight(tab, sentences, ifGone = false) {
    // sent together, so that a click on the switch cannot clear the marks between the two
    const [, located] = await Promise.all([
      run(tab, installHighlighter, []),
      run(
        tab,
        (s: PageSentence[], css: string, ifGone: boolean) => {
          // a range collapses when the page removes its text
          const there = [...CSS.highlights]
            .filter(([name]) => /^cfl-(?!(dark-)?flash$)/.test(name))
            .flatMap(([, h]) => [...h] as Range[])
            .filter((r) => !r.collapsed).length;
          const all = s.flatMap((x) => x.marks).length;
          if (ifGone && there === all && document.getElementById("cfl-style")) return { found: s.length, total: s.length };
          return (globalThis as unknown as { __cfl: Highlighter }).__cfl.show(s, css);
        },
        [sentences, highlightCss(), ifGone],
      ),
    ]);
    return located;
  },
  async scrollTo(tab, index) {
    await run(tab, installHighlighter, []);
    return run(tab, (i: number) => (globalThis as unknown as { __cfl: Highlighter }).__cfl.scrollTo(i), [index]);
  },
  async clearHighlights(tab) {
    await run(tab, () => (globalThis as unknown as { __cfl?: Highlighter }).__cfl?.clear(), []);
  },
  openHelp() {
    chrome.tabs.create({ url: chrome.runtime.getURL(HELP_URL) });
  },
  version: () => chrome.runtime.getManifest().version,
};

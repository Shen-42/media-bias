import { type Highlighter, installHighlighter } from "./content/highlighter";
import type { Report } from "./labeler";
import { DEFAULT_TITLE, badgeText, badgeTitle } from "./copy";
import { highlightCss } from "./markStyles";
import type { PageSentence } from "./marks";
import { PageError, type PageText, pageOf, restricted } from "./pageText";

// Sections of the bundled help page that a link may open.
export const HELP_SECTIONS = ["counts", "pointer", "not-told", "studies", "accuracy", "privacy"] as const;
export type HelpSection = (typeof HELP_SECTIONS)[number];
export const helpUrl = (section?: string) =>
  `src/help/index.html${(HELP_SECTIONS as readonly string[]).includes(section ?? "") ? `#${section}` : ""}`;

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
  highlight(tab: Tab, sentences: PageSentence[]): Promise<{ found: number; total: number }>;
  scrollTo(tab: Tab, index: number): Promise<boolean>;
  clearHighlights(tab: Tab): Promise<void>;
  openHelp(section?: HelpSection): void;
  // the installed version, from the manifest
  version(): string;
  firstRun(): Promise<boolean>;
  dismissFirstRun(): Promise<void>;
}

const key = (tab: Tab) => `tab:${tab.id}`;
export { DEFAULT_TITLE };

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
  async highlight(tab, sentences) {
    await run(tab, installHighlighter, []);
    return run(
      tab,
      (s: PageSentence[], css: string) => (globalThis as unknown as { __cfl: Highlighter }).__cfl.show(s, css),
      [sentences, highlightCss()],
    );
  },
  async scrollTo(tab, index) {
    await run(tab, installHighlighter, []);
    return run(tab, (i: number) => (globalThis as unknown as { __cfl: Highlighter }).__cfl.scrollTo(i), [index]);
  },
  async clearHighlights(tab) {
    await run(tab, () => (globalThis as unknown as { __cfl?: Highlighter }).__cfl?.clear(), []);
  },
  openHelp(section) {
    chrome.tabs.create({ url: chrome.runtime.getURL(helpUrl(section)) });
  },
  version: () => chrome.runtime.getManifest().version,
  async firstRun() {
    return !(await chrome.storage.local.get("introDismissed")).introDismissed;
  },
  dismissFirstRun: () => chrome.storage.local.set({ introDismissed: true }),
};

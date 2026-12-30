// Background service worker. It needs no permission warning.
// Clear the tab's badge, tooltip and saved result when the tab goes to another page. The
// Action API keeps per-tab badge text until the tab closes, so without this the count
// would stay on the next page. tabs.onUpdated reports `status` without the tabs
// permission, and Chrome reports "loading" for history.pushState too (checked in
// e2e/page.spec.ts), so a page that changes its address without loading is covered.
import type { Saved } from "./browser";
import { DEFAULT_TITLE } from "./copy";
import { pageOf } from "./pageText";

chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== "loading" || (await sameDocument(tabId, tab.url))) return;
  chrome.action.setBadgeText({ tabId, text: "" });
  chrome.action.setTitle({ tabId, title: DEFAULT_TITLE });
  chrome.storage.session.remove(`tab:${tabId}`);
});

// Chrome also reports "loading" for a "#section" link, a replaceState and a frame that
// loads, when the reader has not left the page. The address alone does not tell these from
// a reload, so this looks for the highlighter: it is in the document that was read, and not
// in one loaded after it. With no address or no answer from Chrome, the page counts as left.
async function sameDocument(tabId: number, url?: string): Promise<boolean> {
  const key = `tab:${tabId}`;
  const saved = (await chrome.storage.session.get(key))[key] as Saved | undefined;
  if (!saved || !url || pageOf(url) !== pageOf(saved.url)) return false;
  return chrome.scripting
    .executeScript({ target: { tabId }, func: () => "__cfl" in globalThis, injectImmediately: true })
    .then(([r]) => r?.result === true, () => false);
}

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(`tab:${tabId}`);
});

// Chrome gives a tab a new id when it discards it to save memory. The result under the old
// id would outlive the tab.
chrome.tabs.onReplaced.addListener((_, oldId) => {
  chrome.storage.session.remove(`tab:${oldId}`);
});

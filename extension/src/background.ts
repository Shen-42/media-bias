// Background service worker. Two jobs, neither needs a permission warning:
// 1. Clear the tab's badge, tooltip and saved result when the tab loads a new page. The
//    Action API keeps per-tab badge text until the tab closes, so without this the count
//    would stay on the next page. tabs.onUpdated reports `status` without the tabs
//    permission, and Chrome reports "loading" for history.pushState too (checked in
//    e2e/page.spec.ts), so a page that changes its address without loading is covered.
// 2. Open the bundled help page when a card's "How this works" is clicked.
import { DEFAULT_TITLE, helpUrl } from "./browser";

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status !== "loading") return;
  chrome.action.setBadgeText({ tabId, text: "" });
  chrome.action.setTitle({ tabId, title: DEFAULT_TITLE });
  chrome.storage.session.remove(`tab:${tabId}`);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(`tab:${tabId}`);
});

chrome.runtime.onMessage.addListener((msg: { type?: string; section?: unknown }) => {
  if (msg?.type !== "cfl-open-help") return;
  // only one of the help page's own section ids is accepted
  chrome.tabs.create({ url: chrome.runtime.getURL(helpUrl(typeof msg.section === "string" ? msg.section : undefined)) });
});

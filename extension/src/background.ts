// Background service worker. It needs no permission warning.
// Clear the tab's badge, tooltip and saved result when the tab loads a new page. The
// Action API keeps per-tab badge text until the tab closes, so without this the count
// would stay on the next page. tabs.onUpdated reports `status` without the tabs
// permission, and Chrome reports "loading" for history.pushState too (checked in
// e2e/page.spec.ts), so a page that changes its address without loading is covered.
import { DEFAULT_TITLE } from "./copy";

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status !== "loading") return;
  chrome.action.setBadgeText({ tabId, text: "" });
  chrome.action.setTitle({ tabId, title: DEFAULT_TITLE });
  chrome.storage.session.remove(`tab:${tabId}`);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(`tab:${tabId}`);
});

// Chrome gives a tab a new id when it discards it to save memory. The result under the old
// id would outlive the tab.
chrome.tabs.onReplaced.addListener((_, oldId) => {
  chrome.storage.session.remove(`tab:${oldId}`);
});

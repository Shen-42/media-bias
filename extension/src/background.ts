// Background service worker. Two jobs, neither needs a permission warning:
// 1. Clear the tab's badge, tooltip and saved result when the tab loads a new page. The
//    Action API keeps per-tab badge text until the tab closes, so without this the count
//    would stay on the next page. tabs.onUpdated reports `status` without the tabs
//    permission, and Chrome reports "loading" for history.pushState too (checked in
//    e2e/page.spec.ts), so a page that changes its address without loading is covered.
// 2. Open the bundled rules page when a highlight card's "Read the rule" is clicked.
import { DEFAULT_TITLE } from "./browser";

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status !== "loading") return;
  chrome.action.setBadgeText({ tabId, text: "" });
  chrome.action.setTitle({ tabId, title: DEFAULT_TITLE });
  chrome.storage.session.remove(`tab:${tabId}`);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(`tab:${tabId}`);
});

chrome.runtime.onMessage.addListener((msg: { type?: string; anchor?: unknown }) => {
  if (msg?.type !== "cfl-open-rule") return;
  // only a codebook label name is accepted as the anchor
  const anchor = typeof msg.anchor === "string" && /^[a-z_]+$/.test(msg.anchor) ? `#${msg.anchor}` : "";
  chrome.tabs.create({ url: chrome.runtime.getURL(`src/rules/index.html${anchor}`) });
});

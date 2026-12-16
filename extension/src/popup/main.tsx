import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { type Browser, chromeBrowser } from "../browser";
import { type Labeler, LabelerError, startLabeler } from "../labeler";
import { App } from "./App";
import "./popup.css";

declare const __E2E__: boolean;

let browser: Browser = chromeBrowser;
let start: () => Labeler = startLabeler;

if (__E2E__) {
  // Test build only (E2E=1). Playwright opens the popup as a page, where it would take
  // itself for the active tab: ?tab=<id> names the tab, ?fail=load forces a labeler
  // failure. check-manifest fails on any folder that contains this marker.
  document.documentElement.dataset.cfl = "cfl-e2e-hook";
  const query = new URLSearchParams(location.search);
  const id = Number(query.get("tab"));
  if (id) {
    browser = { ...chromeBrowser, activeTab: async () => ({ id, url: (await chrome.tabs.get(id)).url ?? "" }) };
  }
  if (query.get("fail") === "load") {
    start = () => ({ score: () => Promise.reject(new LabelerError("loading the labeler", "ForcedByTheTest")), stop() {} });
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App startLabeler={start} browser={browser} />
  </StrictMode>,
);

import { defineManifest } from "@crxjs/vite-plugin";
import pkg from "./package.json";

// activeTab + scripting: when the user opens the popup, it reads the current tab's text and
// marks the labeled phrases there. storage: the result is kept per tab in
// chrome.storage.session (memory only) so reopening the popup does not relabel. offscreen:
// a hidden page of the extension keeps the labeler loaded between popups (D-158). None of
// these shows an install warning. No host_permissions and no declared content script: the
// labeler runs in the extension (Pyodide, D-105), so nothing is fetched from any site, and
// the extension touches only pages the user opens it on. The background worker clears the
// badge when a tab navigates and opens the bundled help page (D-107, D-122). 'wasm-unsafe-eval' lets the extension's own
// bundled WebAssembly (Python and spaCy) run; MV3 allows it and no remote code is loaded.
export default defineManifest({
  manifest_version: 3,
  // The oldest Chrome the bundled labeler was seen to work on
  // (docs/development.md, "Minimum Chrome version").
  minimum_chrome_version: "113",
  name: "Crash Framing Labels",
  version: pkg.version,
  description: pkg.description,
  icons: {
    16: "icons/icon-16.png",
    32: "icons/icon-32.png",
    48: "icons/icon-48.png",
    128: "icons/icon-128.png",
  },
  action: {
    default_popup: "src/popup/index.html",
    default_title: "Label crash sentences",
    default_icon: {
      16: "icons/icon-16.png",
      32: "icons/icon-32.png",
    },
  },
  background: { service_worker: "src/background.ts", type: "module" },
  permissions: ["activeTab", "offscreen", "scripting", "storage"],
  // Test builds only (E2E=1 npm run build): Playwright cannot click the toolbar icon, so it
  // cannot trigger the activeTab grant. Release builds never set E2E.
  ...(process.env.E2E ? { host_permissions: ["<all_urls>"] } : {}),
  content_security_policy: {
    extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
  },
});

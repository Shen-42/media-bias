import { defineManifest } from "@crxjs/vite-plugin";
import pkg from "./package.json";

// Only activeTab + scripting: the popup reads the current tab's text when the user clicks
// "Label this page". No host_permissions: the labeler runs in the extension (Pyodide,
// D-105), so nothing is fetched from any site. 'wasm-unsafe-eval' lets the extension's own
// bundled WebAssembly (Python and spaCy) run; MV3 allows it and no remote code is loaded.
export default defineManifest({
  manifest_version: 3,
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
  permissions: ["activeTab", "scripting"],
  content_security_policy: {
    extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
  },
});

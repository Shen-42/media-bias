import { defineManifest } from "@crxjs/vite-plugin";
import pkg from "./package.json";

// Only activeTab + scripting: the popup reads the current tab's text when the user clicks
// "Label this page". No host_permissions: the scoring server allows extension origins
// through CORS, so the fetch needs no host access.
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
});

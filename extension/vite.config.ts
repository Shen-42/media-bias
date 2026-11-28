import { crx } from "@crxjs/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import manifest from "./manifest.config";

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  worker: { format: "es" },
  // the bundled rules page is not referenced by the manifest, so list it as an input
  build: { rollupOptions: { input: { rules: "src/rules/index.html" } } },
  server: { port: 5173, strictPort: true, hmr: { port: 5173 }, cors: { origin: [/chrome-extension:\/\//] } },
  test: { environment: "jsdom" },
});

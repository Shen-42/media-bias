import { crx } from "@crxjs/vite-plugin";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
import manifest from "./manifest.config";

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  worker: { format: "es" },
  // true only in the Playwright test build (E2E=1); a release build drops the test hooks
  define: { __E2E__: JSON.stringify(Boolean(process.env.E2E)) },
  // the bundled rules page is not referenced by the manifest, so list it as an input
  build: { rollupOptions: { input: { rules: "src/rules/index.html" } } },
  server: { port: 5173, strictPort: true, hmr: { port: 5173 }, cors: { origin: [/chrome-extension:\/\//] } },
  test: {
    environment: "jsdom",
    // The release check fails until the popup's rows are rebuilt, so it runs only through
    // `npm run release-check`. Playwright specs under e2e/ are not vitest tests.
    exclude: [
      ...configDefaults.exclude,
      "e2e/**",
      "dist-e2e/**",
      ...(process.env.RELEASE_CHECK ? [] : ["src/releaseCheck.test.ts"]),
    ],
  },
});

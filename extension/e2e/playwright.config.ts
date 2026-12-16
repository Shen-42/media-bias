import { defineConfig } from "@playwright/test";

// Runs against the test build in dist-e2e/ (npm run e2e). One worker: every test shares
// one browser with the extension loaded.
export default defineConfig({
  testDir: ".",
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 90_000 },
  reporter: [["list"]],
  outputDir: "../test-results",
});

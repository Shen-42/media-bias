import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type BrowserContext, type Page, chromium } from "@playwright/test";

const dist = join(dirname(fileURLToPath(import.meta.url)), "..", "dist-e2e");

// The browser with the test build loaded, and `ext`: a tab on the extension's own manifest.
// The helpers ask Chrome for a tab id, a stored value or the badge from that tab. They used
// to ask through the background worker. Chrome stops an idle worker, and on Chrome 113 the
// handle Playwright held then lost chrome.tabs and chrome.storage part-way through a file
// (docs/development.md, "Minimum Chrome version"). A tab of the extension has the same chrome.* calls and stays open.
export async function launch(): Promise<{ context: BrowserContext; extension: string; ext: Page }> {
  const context = await chromium.launchPersistentContext("", {
    channel: process.env.CFL_CHROME ? undefined : "chromium",
    executablePath: process.env.CFL_CHROME || undefined,
    headless: !process.env.CFL_CHROME,
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const extension = new URL(worker.url()).host;
  const ext = await context.newPage();
  await ext.goto(`chrome-extension://${extension}/manifest.json`);
  return { context, extension, ext };
}

// Closes every tab a test opened.
export async function closeTabs(context: BrowserContext, ext: Page): Promise<void> {
  for (const page of context.pages()) if (page !== ext) await page.close();
}

// Unloads the labeler, so the next popup has to load it again. Call it with no popup open.
export function unloadLabeler(ext: Page): Promise<void> {
  return ext.evaluate(() => chrome.offscreen.closeDocument().catch(() => {}));
}

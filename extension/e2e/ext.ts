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
    // the last one lets clickIcon use Extensions.triggerAction
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, "--enable-unsafe-extension-debugging"],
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

// Clicks the toolbar icon on a page. This opens the real popup, which closes when another tab
// comes to the front. A popup opened as a tab does not shut down the same way.
export async function clickIcon(context: BrowserContext, extension: string, page: Page): Promise<void> {
  await page.bringToFront();
  const cdp = await context.browser()!.newBrowserCDPSession();
  const { targetInfos } = await cdp.send("Target.getTargets", { filter: [{ type: "tab" }] });
  const { targetId } = targetInfos.find((t) => t.url === page.url())!;
  await cdp.send("Extensions.triggerAction", { id: extension, targetId });
  await cdp.detach();
}

// What the real popup says, or null when it is closed.
export function popupStatus(ext: Page): Promise<string | null> {
  return ext.evaluate(() => chrome.extension.getViews({ type: "popup" })[0]?.document.querySelector(".status")?.textContent ?? null);
}

// Unloads the labeler, so the next popup has to load it again. Call it with no popup open.
export function unloadLabeler(ext: Page): Promise<void> {
  return ext.evaluate(() => chrome.offscreen.closeDocument().catch(() => {}));
}

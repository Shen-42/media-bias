# Running the tests on the minimum Chrome version (R5)

The manifest sets `minimum_chrome_version` to 113. This is how the built extension is run on that version.

1. Download Chrome for Testing 113.0.5672.63 for your platform from `https://storage.googleapis.com/chrome-for-testing-public/113.0.5672.63/mac-arm64/chrome-mac-arm64.zip` (replace `mac-arm64` twice for another platform) and unzip it outside the repository.
2. Build and run the browser tests with that binary. The tests run with a visible window when `CFL_CHROME` is set.

```
cd extension
CFL_CHROME="/path/to/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" npm run e2e
```

## Result, 2026-12-16

One full run of the suite on Chrome 113.0.5672.63 passed 49 of 49 tests, with nothing retried. The suite has 44 tests from the first run of that day and 5 added since (one-page scrolling, "Try again", mark colours on a dark page, the card's place, and Escape on a page that stops keys). The run before it, with the 44 older tests, also passed 44 of 44. The minimum version stays at 113.

Earlier the same day no full run was clean: four runs passed 23, 26, 21 and 26 of 44. Every failure was raised inside the test helpers, not in the extension: `worker.evaluate: TypeError: Cannot read properties of undefined (reading 'query')` or `(reading 'local')`. The helpers asked the extension's background worker for a tab id or a stored value through Playwright, and on Chrome 113 the worker handle that Playwright holds stops exposing `chrome.tabs` and `chrome.storage` part-way through a file. The helpers now ask from a tab on the extension's own `manifest.json` (`e2e/ext.ts`), which has the same `chrome.*` calls and is never stopped.

Not checked on 113: a hand run of the release build (`dist/`) from the toolbar. The tests load the test build (`dist-e2e/`) and open the popup as a tab.

2026-12-16, evening, after the hitter fixes and the row warning: one full run on Chrome 113.0.5672.63 passed 49 of 49 tests, with nothing retried.

After the local merge of the second study correction (16 December 2026, D-135): 49 of 49 passed on current Chromium and 49 of 49 on Chrome 113, one run each.

After the small-sample row note (D-137): 49 of 49 on current Chromium and 49 of 49 on Chrome 113, one run each.

After the popup was simplified and headlines were counted (D-138, D-139): 49 of 49 on current Chromium and 49 of 49 on Chrome 113.0.5672.63, one run each. The suite still has 49 tests: the tests of the rows, the first-run note and researcher details were replaced by tests of the three limits, the highlights switch and the uncounted line.

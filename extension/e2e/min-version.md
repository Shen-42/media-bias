# Running the tests on the minimum Chrome version (R5)

The manifest sets `minimum_chrome_version` to 113. This is how the built extension is run on that version.

1. Download Chrome for Testing 113.0.5672.63 for your platform from `https://storage.googleapis.com/chrome-for-testing-public/113.0.5672.63/mac-arm64/chrome-mac-arm64.zip` (replace `mac-arm64` twice for another platform) and unzip it outside the repository.
2. Build and run the browser tests with that binary. The tests run with a visible window when `CFL_CHROME` is set.

```
cd extension
CFL_CHROME="/path/to/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" npm run e2e
```

## Result, 2026-12-16

Every one of the 44 tests passed on Chrome 113.0.5672.63 in at least one run, including the transparent-duplicate fixture ("skips hidden text and a transparent copy") and the marked words, cards, keyboard, 200% text and colour-mode tests. The minimum version stays at 113.

No single run of the whole suite was clean. Four full runs passed 23, 26, 21 and 26 of 44, and `page.spec.ts` run alone passed 25 of 25 once and 4 of 25 once. Every failure was one of two errors raised inside the test helpers, not in the extension: `worker.evaluate: TypeError: Cannot read properties of undefined (reading 'query')` or `(reading 'local')`. The helpers ask the extension's background worker for a tab id or a stored value through Playwright. On Chrome 113 the worker handle that Playwright holds stops exposing `chrome.tabs` and `chrome.storage` part-way through a file, and every later test in that file fails at its first helper call. On the current Chrome the same suite passes 44 of 44.

Not checked on 113: one clean run of the whole suite, and a hand run of the release build (`dist/`) from the toolbar. The tests load the test build (`dist-e2e/`) and open the popup as a tab.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import pkg from "../package.json";
import accuracyFile from "./accuracy.json";
import { type Accuracy, GROUPS, ROW_MIN_FOR_RATE, ROW_UNCLEAR, ROW_WARN, falseShare, rowWarning } from "./copy";
import { ROW_PATTERNS, rowsFor } from "./patterns";
import contract from "./rows.contract.json";

// Release check. `npm run release-check` runs all of it, and the release workflow runs
// that on every tag.
//
// 1. The popup's rows must account for its count. The contract file is written by
//    tests/test_score_summary.py from nlp/score.py. Part of `npm test`.
// 2. The accuracy figures must be measured (docs/designs/extension-newcomer.md, 2g) and
//    under the stop rule (R3). In `npm test` this part starts to run once the measurement
//    is committed (eval/reports/extension_rows.csv), so a placeholder cannot come back.

it("has a popup row for every counted pattern", () => {
  const missing = contract.counted.filter((p) => !(ROW_PATTERNS as string[]).includes(p));
  expect(missing, `counted patterns with no popup row: ${missing.join(", ")}`).toEqual([]);
});

it("puts every counted sentence in at least one row", () => {
  const unclaimed = contract.cases
    .filter((c) => c.patterns.driver_not_agent && rowsFor(c.patterns).length === 0)
    .map((c) => `hitter=${c.hitter}${c.vru_as_actor ? " with vru_as_actor" : ""}`);
  expect(unclaimed, `counted sentences that no row shows: ${unclaimed.join("; ")}`).toEqual([]);
});

it("uses one short description, in the manifest and in the store listing, within the store's 132 characters", () => {
  // the manifest takes package.json's description (manifest.config.ts)
  const listing = readFileSync(join(__dirname, "..", "..", "docs", "store-listing.md"), "utf8");
  const short = /## Short description[^\n]*\n\n([^\n]+)\n/.exec(listing)?.[1];
  expect(short).toBe(pkg.description);
  expect(pkg.description.length).toBeLessThanOrEqual(132);
});

const accuracy = accuracyFile as Accuracy & { weighted?: { value: number }; weighted_with_misses?: { value: number } };
const measured = existsSync(join(__dirname, "..", "..", "eval", "reports", "extension_rows.csv"));
const strict = Boolean(process.env.RELEASE_CHECK) || measured;

it.skipIf(!strict)("has measured accuracy figures for all six groups", () => {
  expect(accuracy.pending, "accuracy.json is the placeholder: the accuracy figures are not measured yet").toBeFalsy();
  if (accuracy.pending) return;
  expect(Object.keys(accuracy.groups).sort()).toEqual([...GROUPS].sort());
});

it.skipIf(!strict)("is under the stop rule: 5% false by what the wording claims, 10% counting misses", () => {
  if (accuracy.pending) return; // the test above reports the placeholder
  expect(accuracy.weighted?.value).toBeLessThanOrEqual(0.05);
  expect(accuracy.weighted_with_misses?.value).toBeLessThanOrEqual(0.1);
});

it.skipIf(!strict)("has no row above 20% false without its warning, and none above 40%", () => {
  if (accuracy.pending) return;
  for (const row of ROW_PATTERNS) {
    const share = falseShare(row, accuracy) ?? 0;
    // above 40% the row's sentences must be treated as "Unclear, not counted" before a release
    expect(share, `${row} is false in ${Math.round(100 * share)}% of checked sentences`).toBeLessThanOrEqual(ROW_UNCLEAR);
    if (share > ROW_WARN) expect(rowWarning(row, accuracy), `${row} needs its warning`).toMatch(/^We (get this row wrong about \d+ in 10 times|often get this row wrong\. We could check only \d+ sentences)\.$/);
    // a row checked on fewer than 30 sentences says how few, whatever its share
    const n = accuracy.groups[row]?.n ?? 0;
    if (n > 0 && n < ROW_MIN_FOR_RATE) expect(rowWarning(row, accuracy), `${row} was checked on ${n} sentences`).toMatch(/We could check only \d+ sentences/);
  }
});

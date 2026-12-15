import { expect, it } from "vitest";
import { ROW_PATTERNS, rowsFor } from "./patterns";
import contract from "./rows.contract.json";

// Release check: the popup's rows must account for its headline count. The contract file is
// written by tests/test_score_summary.py from nlp/score.py. Not part of `npm test` until
// the rows are rebuilt (docs/designs/extension-newcomer.md, Stage 0); run it with
// `npm run release-check`.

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

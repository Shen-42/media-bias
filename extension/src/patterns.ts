import type { Row } from "./copy";

// The rows under the main line, one per pattern nlp/score.py counts (COUNTED), in the
// order they are shown. releaseCheck.test.ts fails when a counted pattern has no row.
export const ROW_PATTERNS: Row[] = ["no_agent", "driver_as_vehicle", "other_agent", "person_not_driver", "vru_as_actor"];

// The rows that claim a sentence with these pattern flags.
export function rowsFor(flags: Record<string, boolean>): Row[] {
  return ROW_PATTERNS.filter((p) => flags[p]);
}

import { expect, it } from "vitest";
import type { ScoredSentence, Summary } from "./labeler";
import { badgeText, badgeTitle, marksFor } from "./patterns";

const summary = (k: number, n: number) => ({ body: { k, n } }) as unknown as Summary;

it("puts the body count in the badge, four characters at most", () => {
  expect(badgeText(summary(3, 4))).toBe("3/4");
  expect(badgeText(summary(12, 15))).toBe("12");
  expect(badgeText(summary(9, 12))).toBe("9/12");
  expect(badgeText(summary(0, 0))).toBe("");
});

it("spells the count out in the tooltip", () => {
  expect(badgeTitle(summary(1, 1))).toBe(
    "1 of 1 crash sentence does not present a driver as the one who acted. Click for details.",
  );
  expect(badgeTitle(summary(0, 0))).toMatch(/No crash sentences/);
});

const sentence = (over: Partial<ScoredSentence>): ScoredSentence => ({
  part: "body",
  text: "A car hit a cyclist on Bloor.",
  why: "",
  quoted: false,
  labels: { driver_reference: ["vehicle", "vehicle noun 'car' in impact clause"] },
  suggestions: [],
  spans: [{ pattern: "driver_as_vehicle", start: 2, end: 5 }],
  ...over,
});

it("turns each span into a mark with its rule evidence and rule anchor", () => {
  expect(marksFor(sentence({}))).toEqual([
    {
      pattern: "driver_as_vehicle",
      start: 2,
      end: 5,
      title: "Vehicle named, not the driver",
      evidence: "vehicle noun 'car' in impact clause",
      anchor: "driver_reference",
    },
  ]);
});

it("marks a quoted sentence as a whole and not as a counted pattern", () => {
  const [m] = marksFor(sentence({ quoted: true }));
  expect(m.pattern).toBe("quoted");
  expect([m.start, m.end]).toEqual([0, 29]);
});

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import * as copy from "./copy";
import type { Summary } from "./labeler";
import fixture from "./popup/fixture.json";

// The design's tables, row by row (docs/designs/extension-newcomer.md, "Exact popup text").
const TAIL = "a driver doing the hitting.";

it.each([
  [5, 0, `None of the 5 crash sentences in the article text shows ${TAIL}`],
  [5, 1, `1 of 5 crash sentences in the article text shows ${TAIL}`],
  [5, 3, `3 of 5 crash sentences in the article text show ${TAIL}`],
  [5, 5, `All 5 crash sentences in the article text show ${TAIL}`],
  [3, 0, `None of the 3 crash sentences in the article text shows ${TAIL}`],
  [2, 0, `Neither of the 2 crash sentences in the article text shows ${TAIL}`],
  [2, 1, `1 of 2 crash sentences in the article text shows ${TAIL}`],
  [2, 2, `Both crash sentences in the article text show ${TAIL}`],
  [1, 0, `There is 1 crash sentence in the article text. It doesn't show ${TAIL}`],
  [1, 1, `There is 1 crash sentence in the article text. It shows ${TAIL}`],
])("main line for n=%i, shown=%i", (n, shown, text) => {
  expect(copy.mainLine(n, shown)).toBe(text);
});

it("never says only or just in a main line", () => {
  for (let n = 1; n <= 12; n++) {
    for (let shown = 0; shown <= n; shown++) expect(copy.mainLine(n, shown)).not.toMatch(/\b(only|just)\b/i);
  }
});

it("has a main line for the cases with no number", () => {
  expect(copy.uncountedLine(0)).toBe("We didn't find a crash sentence in the article text.");
  expect(copy.uncountedLine(1)).toBe("We found 1 crash sentence in the article text, but couldn't count it.");
  expect(copy.uncountedLine(3)).toBe("We found 3 crash sentences in the article text, but couldn't count them.");
});

it.each([
  [1, 0, ["It is a quote."]],
  [0, 1, ["It is unclear."]],
  [1, 1, ["1 is a quote.", "1 is unclear."]],
  [2, 3, ["2 are quotes.", "3 are unclear."]],
  [0, 2, ["2 are unclear."]],
])("gives the reasons, quotes first: %i quoted, %i unclear", (q, u, lines) => {
  expect(copy.uncountedReasons(q, u)).toEqual(lines);
});

it("has the lines under the main line", () => {
  expect(copy.CAN_MISS).toBe("This tool can miss a driver that a sentence mentions.");
  expect(copy.headlineLine("shown")).toBe("Headline: shows a driver doing the hitting.");
  expect(copy.headlineLine("not_shown")).toBe("Headline: doesn't show a driver doing the hitting.");
  expect(copy.headlineLine("unclear")).toBe("Headline: unclear, not counted.");
  expect(copy.headlineLine("quoted")).toBe("Headline: a quote, not counted.");
  expect(copy.headlineLine("none")).toBeNull();
  expect([copy.unclearLine(0), copy.unclearLine(1), copy.unclearLine(2)]).toEqual([
    null,
    "1 sentence unclear, not counted.",
    "2 sentences unclear, not counted.",
  ]);
  expect([copy.quotedLine(0), copy.quotedLine(1), copy.quotedLine(2)]).toEqual([
    null,
    "1 sentence inside quotation marks, not counted.",
    "2 sentences inside quotation marks, not counted.",
  ]);
});

it.each([
  [5, 2, "How the other 3 are worded"],
  [5, 4, "How the other sentence is worded"],
  [5, 0, "How the 5 sentences are worded"],
  [1, 0, "How it is worded"],
  [5, 5, null],
  [1, 1, null],
])("rows heading for n=%i, shown=%i", (n, shown, text) => {
  expect(copy.rowsHeading(n, shown)).toBe(text);
});

it("has the five rows and the other tags", () => {
  expect(copy.TAGS).toEqual({
    no_agent: "We didn't find anyone shown hitting",
    driver_as_vehicle: "A vehicle shown hitting",
    other_agent: "Something other than a person shown hitting",
    person_not_driver: "A person shown hitting, but not called a driver",
    vru_as_actor: "The pedestrian or cyclist shown as acting",
    driver: "A driver shown hitting",
    accident_term: "Uses the word “accident”",
    quoted: "Inside quotation marks: not counted",
    unclear: "Unclear",
  });
  expect([copy.accidentLine(0), copy.accidentLine(1), copy.accidentLine(2)]).toEqual([
    null,
    "1 sentence uses the word “accident”.",
    "2 sentences use the word “accident”.",
  ]);
});

it("explains each tag with the marked words", () => {
  expect(copy.explanation("no_agent", "was struck")).toBe(
    "We didn't find a word in this sentence for who or what did the hitting. This tool can miss some.",
  );
  expect(copy.explanation("driver_as_vehicle", "a car")).toBe("This sentence shows “a car” doing the hitting.");
  expect(copy.explanation("other_agent", "A Honda Civic")).toBe("This sentence shows “A Honda Civic” doing the hitting.");
  expect(copy.explanation("person_not_driver", "A man")).toBe(
    "“A man” is shown hitting. The sentence doesn't call this person a driver.",
  );
  expect(copy.explanation("vru_as_actor", "A cyclist")).toBe("“A cyclist” is the pedestrian or cyclist, shown as the one acting.");
  expect(copy.explanation("driver", "A driver")).toBe("“A driver” is shown hitting.");
  expect(copy.explanation("unclear", "hit")).toBe(
    "We couldn't tell who or what this sentence shows hitting, so it is not counted.",
  );
});

it("puts shown/n in the badge, or nothing when that is over four characters", () => {
  const s = (k: number, n: number) => ({ body: { k, n } }) as unknown as Summary;
  expect(copy.badgeText(s(3, 4))).toBe("1/4");
  expect(copy.badgeText(s(0, 12))).toBe("");
  expect(copy.badgeText(s(3, 12))).toBe("9/12");
  expect(copy.badgeText(s(0, 0))).toBe("");
  expect(copy.badgeTitle(s(3, 4))).toBe(copy.mainLine(4, 1));
  expect(copy.badgeTitle(s(0, 0))).toBe(copy.DEFAULT_TITLE);
});

// --- Toronto figures --------------------------------------------------------------------

const reference = (fixture as unknown as { summary: Summary }).summary.reference;

it("takes the Toronto figures from the summary's reference", () => {
  const t = Math.round(100 * (1 - reference.body!.driver_not_agent!));
  const tp = Math.round(100 * (1 - reference.body!.driver_not_agent_people!));
  const line = copy.torontoLine(reference)!;
  expect(line).toContain(`(2023–2026), ${t}% of crash sentences in article text showed a driver doing the hitting.`);
  expect(line).toContain(`Counting any person shown hitting as a driver, it's ${tp}%.`);
  expect(line).toMatch(/This isn't a target, and it isn't an average for other places\.$/);
  // another table gives another line: nothing is fixed in the text
  const other = copy.torontoLine({ body: { driver_not_agent: 0.5, driver_not_agent_people: 0.25 } })!;
  expect(other).toContain(" 50% of crash sentences");
  expect(other).toContain("it's 75%.");
});

it("leaves the Toronto line out when the table lacks a row", () => {
  expect(copy.torontoLine({})).toBeNull();
  expect(copy.torontoLine({ body: { driver_not_agent: 0.5 } })).toBeNull();
});

// No Toronto figure may be typed into the extension: every percentage in the source must
// be built from a number at run time ("${t}%"). The two things left out are the name
// "95% interval" and a CSS size in a style string ("max-width: 70%"). One file is left out: help/studies.ts
// holds the two experiments' own figures, which are not about Toronto.
const typedPercentages = (text: string) =>
  text.replace(/95% interval/g, "").replace(/[a-z-]+: \d+%;/g, "").match(/\d+(\.\d+)?\s?(%|per ?cent)/g) ?? [];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    if (path.endsWith(join("help", "studies.ts"))) return [];
    return /\.(ts|tsx|html|json)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path] : [];
  });
}

it("has no percentage typed into the extension's text", () => {
  const typed = sources(__dirname).flatMap((path) => {
    return typedPercentages(readFileSync(path, "utf8")).map((f) => `${path}: ${f}`);
  });
  expect(typed).toEqual([]);
  expect(readFileSync(join(__dirname, "help", "studies.ts"), "utf8")).not.toMatch(/Toronto(?! figure)/);
});

it("finds a typed percentage when there is one", () => {
  expect(typedPercentages("showed a driver in 13% of sentences")).toEqual(["13%"]);
  expect(typedPercentages("it's 9 percent, 95% interval 6–12%")).toEqual(["9 percent", "12%"]);
  expect(typedPercentages("${t}% of crash sentences (95% interval ${lo}–${hi}%); max-width: 70%;")).toEqual([]);
});

// --- words this tool never uses ---------------------------------------------------------

it("never says victim-blaming, hides or bias", () => {
  const strings: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") strings.push(v);
    else if (typeof v === "function") return;
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(copy);
  strings.push(copy.mainLine(5, 2), copy.torontoLine(reference)!, copy.MSG.language("fr"), copy.MSG.notMarked(1, 2));
  for (const tag of Object.keys(copy.TAGS) as copy.Tag[]) strings.push(copy.explanation(tag, "x"));
  for (const s of strings) {
    if (/^https:/.test(s)) continue;
    expect(s).not.toMatch(/\b(victim-blaming|hides|bias)\b/i);
  }
});

// --- accuracy ---------------------------------------------------------------------------

it("says the figures are not measured while the file is a placeholder", () => {
  expect(copy.accuracyLines({ pending: true })).toBeNull();
  expect(copy.ACCURACY_PENDING).toBe("Accuracy figures are not measured yet.");
});

it("writes the accuracy lines from the measured figures", () => {
  const g = (f: number, n: number, all = false) => ({ n, false: f, lo: 0.01, hi: 0.2, all_checked: all });
  const lines = copy.accuracyLines({
    total: 300,
    toronto: 64,
    groups: {
      no_agent: g(6, 60),
      driver_as_vehicle: g(3, 60),
      other_agent: g(2, 40, true),
      person_not_driver: g(0, 0),
      vru_as_actor: g(3, 60),
      driver: g(3, 60),
    },
    weighted: { pct: 4, lo: 2, hi: 7 },
    weighted_with_misses: { pct: 9, lo: 6, hi: 13 },
  })!;
  const pct = (x: number) => `${Math.round(100 * x)}%`;
  expect(lines.intro).toBe(
    "How often the tool was wrong, in 300 sentences from crash stories by CityNews, CTV and Global, 64 of them about Toronto, judged by an LLM annotator, not a human:",
  );
  expect(lines.groups[0]).toBe(
    `We didn't find anyone shown hitting: in 6 of 60, the sentence did show one (${pct(0.1)}, 95% interval ${Math.round(1)}–${Math.round(20)}%).`,
  );
  expect(lines.groups[2]).toMatch(/^Something other than a person shown hitting: 2 of 40 false .* All 40 available sentences were checked\.$/);
  expect(lines.groups[3]).toBe("A person shown hitting, but not called a driver: no sentences to check.");
  expect(lines.weighted).toContain("4% false (2–7%)");
  expect(lines.misses).toContain("9% (6–13%)");
});

it("the list heading says how many of its sentences the main line counts", () => {
  expect(copy.LIST.heading(10, 7)).toBe("The sentences (10): 7 counted, 3 not counted");
  expect(copy.LIST.heading(5, 5)).toBe("The sentences (5)");
});

it("the popup names the study", () => {
  expect(copy.POOLED).toContain("This project's study of Toronto crash news reports them");
  const part = { n: 10, k: 7, rate: { value: 0.7, lo: 0.4, hi: 0.9 } } as never;
  expect(copy.studyDirection(part)).toContain("this project's study of Toronto crash news reports");
  expect(copy.studyDirection(part)).not.toContain("the study");
});

it("warns on a row that is wrong in more than 20% and up to 40% of checked sentences", () => {
  const acc = (f: number, n = 60) =>
    ({ total: 1, toronto: 0, groups: { person_not_driver: { n, false: f } } }) as unknown as copy.Accuracy;
  expect(copy.rowWarning("person_not_driver", acc(12))).toBeNull(); // 20%
  expect(copy.rowWarning("person_not_driver", acc(13))).toBe("We get this row wrong about 2 in 10 times.");
  expect(copy.rowWarning("person_not_driver", acc(21))).toBe("We get this row wrong about 4 in 10 times.");
  expect(copy.rowWarning("person_not_driver", acc(24))).toBe("We get this row wrong about 4 in 10 times.");
  expect(copy.rowWarning("person_not_driver", acc(0, 0))).toBeNull();
  // fewer than 30 checked: no rate
  expect(copy.rowWarning("person_not_driver", acc(2, 5))).toBe("We often get this row wrong. We could check only 5 sentences.");
  // a row checked on fewer than 30 sentences says so, even at 20% or less
  expect(copy.rowWarning("person_not_driver", acc(3, 16))).toBe("We could check only 16 sentences for this row.");
  expect(copy.rowWarning("person_not_driver", acc(3, 15))).toBe("We could check only 15 sentences for this row."); // exactly 20%
  expect(copy.rowWarning("person_not_driver", acc(0, 29))).toBe("We could check only 29 sentences for this row.");
  expect(copy.rowWarning("person_not_driver", acc(0, 30))).toBeNull();
  expect(copy.rowWarning("person_not_driver", acc(7, 30))).toBe("We get this row wrong about 2 in 10 times.");
  expect(copy.rowWarning("person_not_driver", { pending: true })).toBeNull();
});

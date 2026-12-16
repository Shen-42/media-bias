// Every reader-facing string of the popup, the cards, the toolbar and the About page's
// figures, kept in one file so the wording can be checked. Each function takes
// numbers or words and returns the exact text; copy.test.ts holds the expected text.
//
// Voice: "we" for what happened on this page, "this tool" for what the tool is or cannot do.
// No Toronto figure is typed here: the Toronto line takes its numbers from the study's
// table (analysis/tables/score_reference.csv).
import type { Pattern, Step, Summary } from "./labeler";

export const NAME = "Crash Framing Labels";
export const ABOUT = "About";
export const HIGHLIGHTS = "Highlights";
export const WORKING = "Reading this page… Keep this window open.";

// --- tags -------------------------------------------------------------------------------

export type Row = "no_agent" | "driver_as_vehicle" | "other_agent" | "person_not_driver" | "vru_as_actor";
export type Tag = Row | "driver" | "accident_term" | "quoted" | "unclear";

// The same wording in the popup, on a card and on the About page.
export const TAGS: Record<Tag, string> = {
  no_agent: "We didn't find anyone shown hitting",
  driver_as_vehicle: "Vehicle shown hitting",
  other_agent: "Something other than a person shown hitting",
  person_not_driver: "A person shown hitting, but not called a driver",
  vru_as_actor: "The pedestrian or cyclist shown as acting",
  driver: "Driver shown hitting",
  accident_term: "Uses the word “accident”",
  quoted: "Quote",
  unclear: "Unclear",
};

// The explanation on a card and inside an opened sentence. `phrase` is the marked words.
export function explanation(tag: Tag, phrase: string): string {
  const q = `“${phrase}”`;
  switch (tag) {
    case "no_agent":
      return "We didn't find a word in this sentence for who or what did the hitting. This tool can miss some.";
    case "driver_as_vehicle":
    case "other_agent":
      return `This sentence shows ${q} doing the hitting.`;
    case "person_not_driver":
      return `${q} is shown hitting. The sentence doesn't call this person a driver.`;
    case "vru_as_actor":
      // the rules found no phrase to point at
      if (!phrase) return "This sentence shows the pedestrian or cyclist as the one acting.";
      return `${q} is the pedestrian or cyclist, shown as the one acting.`;
    case "driver":
      return `${q} is shown hitting.`;
    case "accident_term":
      return "This sentence uses the word “accident”. The Road Collision Reporting Guidelines suggest “crash” or “collision” instead.";
    case "quoted":
      return "Inside quotation marks. These are a source's words, so the sentence is not counted.";
    case "unclear":
      return "We couldn't tell who or what this sentence shows hitting, so it is not counted.";
  }
}

// --- main line --------------------------------------------------------------------------

const TAIL = "a driver doing the hitting.";

// `n` counted crash sentences, the headline included; `shown` of them show a driver hitting.
export function mainLine(n: number, shown: number): string {
  if (n === 1) return `The 1 crash sentence ${shown ? "shows" : "doesn't show"} ${TAIL}`;
  if (n === 2) {
    if (shown === 0) return `Neither of the 2 crash sentences shows ${TAIL}`;
    if (shown === 2) return `Both crash sentences show ${TAIL}`;
    return `1 of 2 crash sentences shows ${TAIL}`;
  }
  if (shown === 0) return `None of the ${n} crash sentences shows ${TAIL}`;
  if (shown === n) return `All ${n} crash sentences show ${TAIL}`;
  return `${shown} of ${n} crash sentences ${shown === 1 ? "shows" : "show"} ${TAIL}`;
}

// The main line when nothing can be counted: `m` crash sentences, all quotes or unclear.
// They are then listed under it, each with its tag.
export function uncountedLine(m: number): string {
  return m === 1 ? "We found 1 crash sentence, but couldn't count it." : `We found ${m} crash sentences, but couldn't count them.`;
}

// The collapsed line under the list: the quotes and the unclear sentences.
export const notCounted = (m: number) => `${m} not counted`;

// --- sentence list ----------------------------------------------------------------------

export const LIST = {
  label: "Crash sentences",
  headline: "Headline",
  // A rewrite is a suggestion based on the Road Collision Reporting Guidelines, not a
  // measured result, and is labelled as one wherever it shows.
  suggested: "Suggested wording:",
};

// Shown in place of a rewritten sentence when a sentence names no one and nothing as
// hitting. A rewrite would have to put someone there ("A driver struck…"), and the sentence
// never said so. `text` is the sentence: the advice names who was hit in its words where
// it can.
export function sayWho(text: string): string {
  const cyclist = /\bcyclists?\b/i.exec(text)?.[0].toLowerCase();
  const pedestrian = /\bpedestrians?\b/i.exec(text)?.[0].toLowerCase();
  const who = cyclist && pedestrian ? "person" : (cyclist ?? pedestrian ?? "person");
  return `Say who or what hit the ${who}, if it's known.`;
}

// --- toolbar ----------------------------------------------------------------------------

// The counted sentences, headline and article text together, as the reader sees them.
export function counts(summary: Summary): { n: number; shown: number } {
  const n = summary.body.n + summary.headline.n;
  return { n, shown: n - summary.body.k - summary.headline.k };
}

// "{shown}/{n}", or nothing when that is longer than four characters: a bare number could
// be read as a score. Nothing in the no-number cases.
export function badgeText(summary: Summary): string {
  const { n, shown } = counts(summary);
  if (!n) return "";
  const full = `${shown}/${n}`;
  return full.length <= 4 ? full : "";
}

export const DEFAULT_TITLE = "Label crash sentences";

export function badgeTitle(summary: Summary): string {
  const { n, shown } = counts(summary);
  return n ? mainLine(n, shown) : DEFAULT_TITLE;
}

// --- About page: figures ----------------------------------------------------------------

const pct = (x: number) => Math.round(100 * x);

// The share of Toronto crash sentences that showed a driver hitting, from the study's
// table. `rate` is the table's share that did not; null when the table lacks the row.
export function torontoLine(reference: Partial<Record<Pattern, number>> | undefined): string | null {
  const strict = reference?.driver_not_agent;
  const people = reference?.driver_not_agent_people;
  if (strict === undefined || people === undefined) return null;
  const t = pct(1 - strict);
  const tp = pct(1 - people);
  return `In first reports of Toronto crashes by CityNews, CTV and Global (2023–2026), ${t}% of crash sentences in article text showed a driver doing the hitting. Counting any person shown hitting as a driver, it's ${tp}%. This isn't a target, and it isn't an average for other places.`;
}

// The rows of analysis/tables/score_reference.csv the Toronto line uses: article text
// outside quotation marks, as nlp/score.py load_reference reads it.
export function referenceFromCsv(csv: string): Partial<Record<Pattern, number>> {
  const [header, ...lines] = csv.trim().split("\n").map((l) => l.split(","));
  const col = (name: string) => header.indexOf(name);
  const out: Partial<Record<Pattern, number>> = {};
  for (const l of lines) {
    if (l[col("part")] === "body" && l[col("text_source")] === "non_quoted") out[l[col("measure")] as Pattern] = Number(l[col("rate")]);
  }
  return out;
}

export const TORONTO_SCOPE =
  "This comparison covers article text only. The count in the tool's window also includes the headline, so the two are not the same measure.";

export const POOLED =
  "Police and newsroom wording are counted together. This project's study of Toronto crash news reports them separately.";

export const LIMITS = [
  "Car makes and models land in “Something other than a person shown hitting”.",
  "Riders of e-scooters and bikes written as “a man” or “a woman” land in “A person shown hitting, but not called a driver”.",
  "This tool reads English only.",
  "The rules were tuned on Toronto news.",
  "It reads the first 200,000 characters of a page.",
];

export const CODEBOOK = {
  text: "Codebook (opens GitHub)",
  url: (version: string) => `https://github.com/Shen-42/media-bias/blob/v${version}/codebook.md`,
};

// The measured accuracy figures (extension/src/accuracy.json, written by
// tests/test_extension_accuracy.py from the committed check).
export type Group = Row | "driver";
export const GROUPS: Group[] = [
  "no_agent",
  "driver_as_vehicle",
  "other_agent",
  "person_not_driver",
  "vru_as_actor",
  "driver",
];
export interface GroupAccuracy {
  n: number;
  false: number;
  lo?: number;
  hi?: number;
  all_checked: boolean;
}
export interface Weighted {
  pct: number;
  lo: number;
  hi: number;
}
// The headlines' own sample: `n` tags on `headlines` headlines, `false` of them false.
export interface HeadlineAccuracy {
  headlines: number;
  n: number;
  false: number;
  lo: number;
  hi: number;
}
export type Accuracy =
  | { pending: true }
  | {
      pending?: false;
      total: number;
      // how many of the checked sentences are from a story about a Toronto crash
      toronto: number;
      groups: Record<Group, GroupAccuracy>;
      weighted: Weighted;
      weighted_with_misses: Weighted;
      headline?: HeadlineAccuracy;
    };

// Where the checked sentences come from. The study's crash stories are from three
// outlets and from every city they cover, so most of the sentences are not about Toronto.
export const ACCURACY_SOURCE = (total: number, toronto: number) =>
  `${total} sentences from crash stories by CityNews, CTV and Global, ${toronto} of them about Toronto`;

// A tag whose statement was false in more than ROW_WARN of the checked sentences says so
// inside an opened sentence that carries it, and so does a tag checked on fewer than
// ROW_MIN_FOR_RATE sentences. Above ROW_UNCLEAR a tag may not be shown at all: its
// sentences have to be treated as unclear and not counted (the release check enforces
// both; D-131).
export const ROW_WARN = 0.2;
export const ROW_UNCLEAR = 0.4;
export const ROW_MIN_FOR_RATE = 30;

export function falseShare(group: Group, a: Accuracy): number | null {
  if (a.pending) return null;
  const g = a.groups[group];
  return g?.n ? g.false / g.n : null;
}

export function tagWarning(row: Row, a: Accuracy): string | null {
  const share = falseShare(row, a);
  if (share === null || a.pending) return null;
  // with fewer than ROW_MIN_FOR_RATE checked sentences a rate would claim too much, and
  // the tag says how few were checked even when it did well on them
  const n = a.groups[row].n;
  if (share <= ROW_WARN) return n < ROW_MIN_FOR_RATE ? `We could check only ${n} sentences for this tag.` : null;
  if (n < ROW_MIN_FOR_RATE) return `We often get this tag wrong. We could check only ${n} sentences.`;
  return `We get this tag wrong about ${Math.round(10 * share)} in 10 times.`;
}

export const ACCURACY_PENDING = "Accuracy figures are not measured yet.";

function groupLine(group: Group, g: GroupAccuracy): string {
  if (!g.n) return `${TAGS[group]}: no sentences to check.`;
  const share = `${pct(g.false / g.n)}%, 95% interval ${pct(g.lo ?? 0)}–${pct(g.hi ?? 0)}%`;
  const all = g.all_checked ? ` All ${g.n} available sentences were checked.` : "";
  if (group === "no_agent") {
    return `${TAGS[group]}: in ${g.false} of ${g.n}, the sentence did show one (${share}).${all}`;
  }
  return `${TAGS[group]}: ${g.false} of ${g.n} false (${share}).${all}`;
}

export const groupLines = (a: Accuracy): string[] => (a.pending ? [] : GROUPS.map((g) => groupLine(g, a.groups[g])));

// The headline figure, kept apart from the article-text figures: its own random sample.
export function headlineLine(h: HeadlineAccuracy): string {
  return `Headlines, checked separately: of ${h.n} tags on ${h.headlines} headlines drawn at random, ${h.false} ${h.false === 1 ? "was" : "were"} false (${pct(h.false / h.n)}%, 95% interval ${pct(h.lo)}–${pct(h.hi)}%). A headline where the tool missed a driver or vehicle counts as false here.`;
}

// --- messages with no result ------------------------------------------------------------

const LANGUAGES: Record<string, string> = {
  fr: "French",
  es: "Spanish",
  de: "German",
  zh: "Chinese",
  it: "Italian",
  pt: "Portuguese",
  pa: "Punjabi",
  ar: "Arabic",
  hi: "Hindi",
  ko: "Korean",
  ja: "Japanese",
};

export const MSG = {
  none: "No crash involving someone walking or cycling found on this page.",
  carOnly: "This looks like a crash story, but we didn't find a sentence about someone walking or cycling being hit.",
  restricted: "Chrome doesn't let extensions read this page.",
  pdf: "This is a PDF. This tool reads web pages only.",
  noText: "We couldn't find article text on this page.",
  changed: "The page changed before we finished. Click the icon again on the page you want.",
  notOnPage: "We couldn't find this sentence on the page.",
  language: (code: string) =>
    `${LANGUAGES[code] ? `This page is in ${LANGUAGES[code]}.` : "This page isn't in English."} This tool reads English only.`,
  notMarked: (c: number, s: number) => `${c} of ${s} sentences couldn't be marked on the page.`,
  tryAgain: "Try again",
};

export const FAILED: Record<Step, string> = {
  "reading the page": "We couldn't read this page.",
  "loading the labeler": "This tool couldn't start.",
  labeling: "Something went wrong while labeling this page.",
};

export const TECHNICAL = "Technical details";

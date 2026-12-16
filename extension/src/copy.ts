// Every reader-facing string of the popup, the cards and the toolbar
// (docs/designs/extension-newcomer.md, "Exact popup text"). Each function takes numbers or
// words and returns the exact text; copy.test.ts holds the design's tables row by row.
//
// Voice: "we" for what happened on this page, "this tool" for what the tool is or cannot do.
// No Toronto figure is typed here: the Toronto line takes its numbers from the study's
// table (analysis/tables/score_reference.csv), through `summary.reference`.
import type { Pattern, Step, Summary } from "./labeler";

export const NAME = "Crash Framing Labels";
export const HELP = "How this works";
export const INTRO =
  "This tool looks at news about crashes involving someone walking or cycling. It counts how many sentences show a driver doing the hitting, and shows how the others are worded. It gives no score. It runs in your browser, and the page text is never sent anywhere.";
export const GOT_IT = "Got it";
export const WORKING = "Reading this page… Keep this window open.";

// --- tags -------------------------------------------------------------------------------

export type Row = "no_agent" | "driver_as_vehicle" | "other_agent" | "person_not_driver" | "vru_as_actor";
export type Tag = Row | "driver" | "accident_term" | "quoted" | "unclear";

export const TAGS: Record<Tag, string> = {
  no_agent: "We didn't find anyone shown hitting",
  driver_as_vehicle: "A vehicle shown hitting",
  other_agent: "Something other than a person shown hitting",
  person_not_driver: "A person shown hitting, but not called a driver",
  vru_as_actor: "The pedestrian or cyclist shown as acting",
  driver: "A driver shown hitting",
  accident_term: "Uses the word “accident”",
  quoted: "Inside quotation marks: not counted",
  unclear: "Unclear",
};

// The explanation on a card and under "What this means". `phrase` is the marked words.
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

export const markedWords = (phrase: string) => `Marked words: “${phrase}”`;

// --- main line --------------------------------------------------------------------------

const TAIL = "a driver doing the hitting.";

// `n` counted crash sentences in the article text; `shown` of them show a driver hitting.
export function mainLine(n: number, shown: number): string {
  if (n === 1) {
    return `There is 1 crash sentence in the article text. It ${shown ? "shows" : "doesn't show"} ${TAIL}`;
  }
  const where = "crash sentences in the article text";
  if (n === 2) {
    if (shown === 0) return `Neither of the 2 ${where} shows ${TAIL}`;
    if (shown === 2) return `Both ${where} show ${TAIL}`;
    return `1 of 2 ${where} shows ${TAIL}`;
  }
  if (shown === 0) return `None of the ${n} ${where} shows ${TAIL}`;
  if (shown === n) return `All ${n} ${where} show ${TAIL}`;
  return `${shown} of ${n} ${where} ${shown === 1 ? "shows" : "show"} ${TAIL}`;
}

// The main line when nothing in the article text can be counted. `m` crash sentences were
// found there, all quoted or unclear.
export function uncountedLine(m: number): string {
  if (m === 0) return "We didn't find a crash sentence in the article text.";
  if (m === 1) return "We found 1 crash sentence in the article text, but couldn't count it.";
  return `We found ${m} crash sentences in the article text, but couldn't count them.`;
}

// Why they could not be counted: quotes first.
export function uncountedReasons(quoted: number, unclear: number): string[] {
  if (quoted + unclear === 1) return [quoted ? "It is a quote." : "It is unclear."];
  const out: string[] = [];
  if (quoted) out.push(quoted === 1 ? "1 is a quote." : `${quoted} are quotes.`);
  if (unclear) out.push(unclear === 1 ? "1 is unclear." : `${unclear} are unclear.`);
  return out;
}

export const CAN_MISS = "This tool can miss a driver that a sentence mentions.";

export type HeadlineState = "shown" | "not_shown" | "unclear" | "quoted" | "none";
export function headlineLine(state: HeadlineState): string | null {
  switch (state) {
    case "shown":
      return "Headline: shows a driver doing the hitting.";
    case "not_shown":
      return "Headline: doesn't show a driver doing the hitting.";
    case "unclear":
      return "Headline: unclear, not counted.";
    case "quoted":
      return "Headline: a quote, not counted.";
    case "none":
      return null;
  }
}

export function unclearLine(u: number): string | null {
  if (!u) return null;
  return u === 1 ? "1 sentence unclear, not counted." : `${u} sentences unclear, not counted.`;
}

export function quotedLine(q: number): string | null {
  if (!q) return null;
  return q === 1
    ? "1 sentence inside quotation marks, not counted."
    : `${q} sentences inside quotation marks, not counted.`;
}

export const WHY = {
  studies: "In two experiments, rewriting a crash story changed how much readers blamed the driver and the pedestrian.",
  link: "What the studies found",
  fault: "This doesn't show who was at fault.",
};

// --- rows -------------------------------------------------------------------------------

export function rowsHeading(n: number, shown: number): string | null {
  const other = n - shown;
  if (other <= 0) return null;
  if (shown > 0) return other === 1 ? "How the other sentence is worded" : `How the other ${other} are worded`;
  return n === 1 ? "How it is worded" : `How the ${n} sentences are worded`;
}

export const SHARED_ROWS = "A sentence can be in more than one row.";

export function accidentLine(a: number): string | null {
  if (!a) return null;
  return a === 1 ? "1 sentence uses the word “accident”." : `${a} sentences use the word “accident”.`;
}

// --- sentence list ----------------------------------------------------------------------

export const LIST = {
  // The count matches the main line: how many of the listed sentences it counts.
  heading: (count: number, counted: number) =>
    counted === count
      ? `The sentences (${count})`
      : `The sentences (${count}): ${counted} counted, ${count - counted} not counted`,
  headline: "Headline",
  show: "Show in article",
  means: "What this means",
  clearer: "A clearer way to write it",
  suggestion: "A suggestion based on the Road Collision Reporting Guidelines. It is not a measured result.",
  clear: "Clear highlights",
  pointer: "Marked words in the article open with a click or tap. Everything they show is also in this list.",
};

export const CARD = { help: HELP, close: "Close" };

// --- toolbar ----------------------------------------------------------------------------

// The counted sentences of the article text, as the reader sees them.
export function counts(summary: Summary): { n: number; shown: number } {
  const { n, k } = summary.body;
  return { n, shown: n - k };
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

// --- researcher details -----------------------------------------------------------------

const pct = (x: number) => Math.round(100 * x);

export const RESEARCHER = "Researcher details";
// The popup never says "the study" without saying which one.
export const STUDY = "this project's study of Toronto crash news";

export function studyDirection(part: Summary["body"]): string {
  const base = `${part.k} of ${part.n} sentences do not show a driver doing the hitting`;
  if (!part.rate) return `${base}. Too few sentences for a rate.`;
  const { value, lo, hi } = part.rate;
  return `${base}: ${pct(value)}% (95% interval ${pct(lo)}–${pct(hi)}%). This is the direction ${STUDY} reports.`;
}

// The share of Toronto crash sentences that showed a driver hitting, from the study's
// table. `rate` is the table's share that did not; undefined when the table lacks the row.
export function torontoLine(reference: Summary["reference"]): string | null {
  const rate = (name: Pattern) => reference.body?.[name];
  const strict = rate("driver_not_agent");
  const people = rate("driver_not_agent_people");
  if (strict === undefined || people === undefined) return null;
  const t = pct(1 - strict);
  const tp = pct(1 - people);
  return `For comparison, in first reports of Toronto crashes by CityNews, CTV and Global (2023–2026), ${t}% of crash sentences in article text showed a driver doing the hitting. Counting any person shown hitting as a driver, it's ${tp}%. This isn't a target, and it isn't an average for other places.`;
}

export const POOLED = `Police and newsroom wording are counted together here. ${STUDY[0].toUpperCase()}${STUDY.slice(1)} reports them separately.`;

export const LIMITS = [
  "Car makes and models land in “Something other than a person”.",
  "Riders of e-scooters and bikes written as “a man” or “a woman” land in the person row.",
  "This tool reads English only.",
  "The rules were tuned on Toronto news.",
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
    };

// Where the checked sentences come from. The study's crash stories are from three
// outlets and from every city they cover, so most of the sentences are not about Toronto.
export const ACCURACY_SOURCE = (total: number, toronto: number) =>
  `${total} sentences from crash stories by CityNews, CTV and Global, ${toronto} of them about Toronto`;

// A row whose statement was false in more than ROW_WARN of the checked sentences says so
// on the row, and so does a row checked on fewer than ROW_MIN_FOR_RATE sentences. Above ROW_UNCLEAR a row may not be shown at all: its sentences have to be
// treated as unclear and not counted (the release check enforces both; D-131).
export const ROW_WARN = 0.2;
export const ROW_UNCLEAR = 0.4;
export const ROW_MIN_FOR_RATE = 30;

export function falseShare(group: Group, a: Accuracy): number | null {
  if (a.pending) return null;
  const g = a.groups[group];
  return g?.n ? g.false / g.n : null;
}

export function rowWarning(row: Row, a: Accuracy): string | null {
  const share = falseShare(row, a);
  if (share === null || a.pending) return null;
  // with fewer than ROW_MIN_FOR_RATE checked sentences a rate would claim too much, and
  // the row says how few were checked even when it did well on them
  const n = a.groups[row].n;
  if (share <= ROW_WARN) return n < ROW_MIN_FOR_RATE ? `We could check only ${n} sentences for this row.` : null;
  if (n < ROW_MIN_FOR_RATE) return `We often get this row wrong. We could check only ${n} sentences.`;
  return `We get this row wrong about ${Math.round(10 * share)} in 10 times.`;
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

export function accuracyLines(a: Accuracy): { intro: string; groups: string[]; weighted: string; misses: string } | null {
  if (a.pending) return null;
  const w = a.weighted;
  const v = a.weighted_with_misses;
  return {
    intro: `How often the tool was wrong, in ${ACCURACY_SOURCE(a.total, a.toronto)}, judged by an LLM annotator, not a human:`,
    groups: GROUPS.map((g) => groupLine(g, a.groups[g])),
    weighted: `Across all statements, weighted by how common each is: ${w.pct}% false (${w.lo}–${w.hi}%).`,
    misses: `Counting a miss in “${TAGS.no_agent}” as false: ${v.pct}% (${v.lo}–${v.hi}%). The gap between these two figures comes from the wording of that row. The parser is no more accurate.`,
  };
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

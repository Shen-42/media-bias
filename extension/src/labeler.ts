import type { PageText } from "./pageText";

// One crash sentence as returned by nlp/score.py.
export interface Suggestion {
  point: string;
  note: string;
  rewrite?: string | null;
}

// A phrase a tag rests on. `hitter` is the phrase shown hitting and carries its text.
export type SpanName = "no_agent" | "hitter" | "vru_as_actor" | "accident_term" | "unclear";

export interface ScoredSentence {
  part: "headline" | "body";
  text: string;
  // position in the cleaned article text (0 for the headline), in Python characters: an
  // emoji is one. Not for slicing here; the spans are in JavaScript's units.
  start: number;
  end: number;
  why: string;
  quoted: boolean;
  labels: Record<string, [value: string, evidence: string]>;
  // the flags nlp/score.py patterns() computes, `unclear` included
  patterns: Record<string, boolean>;
  suggestions: Suggestion[];
  spans?: { pattern: SpanName; start: number; end: number; text?: string }[];
}

// Sentence counts from nlp/score.py summarize (docs/scoring.md, D-106). No score.
export type Pattern =
  | "driver_not_agent"
  | "driver_not_agent_people"
  | "no_agent"
  | "driver_as_vehicle"
  | "other_agent"
  | "person_not_driver"
  | "vru_as_actor"
  | "accident_term";

export interface PartSummary {
  // counted sentences, and those among them that do not show a driver hitting
  n: number;
  k: number;
  counts: Record<Pattern, number>;
  rate: { value: number; lo: number; hi: number } | null;
  unclear: number;
  quoted: number;
}

export interface Summary {
  quoted: number;
  body: PartSummary;
  headline: PartSummary;
  counted: string[];
  reference: Partial<Record<"body" | "headline", Partial<Record<Pattern, number>>>>;
}

// A page with a crash that involves someone walking or cycling (nlp/score.py score_page).
export interface Report {
  page: "report";
  sentences: ScoredSentence[];
  summary: Summary;
}

// `car_only`: a crash story with no such sentence found. `none`: anything else.
export type Labeled = Report | { page: "none" | "car_only"; sentences: []; summary: null };

export type ToWorker = { id: number; page: PageText };
// A failure as the worker reports it: the step and the error's class name, nothing else.
// The error's message never leaves the worker, because it can hold page text.
export type Step = "reading the page" | "loading the labeler" | "labeling";
export type FromWorker =
  | { type: "ready" }
  | { type: "failed"; name: string }
  | { type: "result"; id: number; labeled?: Labeled; error?: { step: Step; name: string } };

// The error's class name, and only if it looks like one ("TypeError", "PythonError").
export function errorName(e: unknown): string {
  const name = e instanceof Error ? e.name : "";
  return /^[A-Za-z]{1,40}$/.test(name) ? name : "Error";
}

export class UnsupportedLanguage extends Error {
  constructor(readonly lang: string) {
    super("unsupported language");
  }
}

export class LabelerError extends Error {
  constructor(
    readonly step: Step,
    readonly errorName: string,
  ) {
    super(step);
  }
}

export interface Labeler {
  score(page: PageText): Promise<Labeled>;
  // lets go of the labeler, which stays loaded for the next popup
  stop(): void;
}

type PortLike = Pick<MessagePort, "postMessage"> & {
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null;
  close?: () => void;
};

// A page is sent only once the labeler is ready. If the popup closes before that, the
// page's text never reaches the labeler.
export function createLabeler(port: PortLike): Labeler {
  const pending = new Map<number, { page: PageText; resolve: (l: Labeled) => void; reject: (e: Error) => void }>();
  let ready = false;
  let failed: string | null = null;
  let next = 0;
  const send = (id: number, page: PageText) => port.postMessage({ id, page } satisfies ToWorker);
  port.onmessage = (e) => {
    const m = e.data;
    if (m.type === "ready") {
      ready = true;
      for (const [id, p] of pending) send(id, p.page);
    } else if (m.type === "failed") {
      failed = m.name;
      for (const p of pending.values()) p.reject(new LabelerError("loading the labeler", m.name));
      pending.clear();
    } else {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (m.error !== undefined) p?.reject(new LabelerError(m.error.step, m.error.name));
      else if (m.labeled) p?.resolve(m.labeled);
      else p?.reject(new LabelerError("labeling", "Error"));
    }
  };
  return {
    score(page) {
      // The rules and the small parser are English; the study's French rules need a
      // transformer parser that is too large for the extension (D-105).
      if (page.lang !== "en") return Promise.reject(new UnsupportedLanguage(page.lang));
      if (failed !== null) return Promise.reject(new LabelerError("loading the labeler", failed));
      const id = next++;
      return new Promise((resolve, reject) => {
        pending.set(id, { page, resolve, reject });
        if (ready) send(id, page);
      });
    },
    stop: () => port.close?.(),
  };
}

// Every popup and the keep-alive page share one worker: the first call starts it.
export function connectLabeler(): MessagePort {
  return new SharedWorker(new URL("./labeler.worker.ts", import.meta.url), { type: "module" }).port;
}

export function startLabeler(): Labeler {
  // Rejects when the keep-alive page is already open. Without that page the labeler still
  // works, but it unloads when the popup closes.
  chrome.offscreen
    .createDocument({
      url: "src/keepalive/index.html",
      reasons: [chrome.offscreen.Reason.WORKERS],
      justification: "Keeps the labeler loaded between pages, so each page does not wait for it to load again.",
    })
    .catch(() => {});
  const labeler = createLabeler(connectLabeler());
  // Closing the popup while it waits closes the keep-alive page too, which ends the labeler.
  // A labeler that is stuck would otherwise stay stuck for every later popup.
  let waiting = 0;
  addEventListener("pagehide", () => {
    if (waiting) chrome.offscreen.closeDocument().catch(() => {});
  });
  return {
    ...labeler,
    score: (page) => {
      waiting++;
      return labeler.score(page).finally(() => waiting--);
    },
  };
}

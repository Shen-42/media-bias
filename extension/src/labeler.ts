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
  // position in the cleaned article text (0 for the headline)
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
  // ends the worker; "Try again" starts a new one
  stop(): void;
}

type WorkerLike = Pick<Worker, "postMessage"> & {
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null;
  terminate?: () => void;
};

// Starts the worker at once so the model loads while the user reads the popup.
export function createLabeler(worker: WorkerLike): Labeler {
  const pending = new Map<number, { resolve: (l: Labeled) => void; reject: (e: Error) => void }>();
  let failed: string | null = null;
  let next = 0;
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.type === "failed") {
      failed = m.name;
      for (const p of pending.values()) p.reject(new LabelerError("loading the labeler", m.name));
      pending.clear();
    } else if (m.type === "result") {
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
        pending.set(id, { resolve, reject });
        worker.postMessage({ id, page } satisfies ToWorker);
      });
    },
    stop: () => worker.terminate?.(),
  };
}

export function startLabeler(): Labeler {
  return createLabeler(new Worker(new URL("./labeler.worker.ts", import.meta.url), { type: "module" }));
}

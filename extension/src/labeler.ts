import type { PageText } from "./pageText";

// One crash sentence as returned by nlp/score.py.
export interface Suggestion {
  point: string;
  note: string;
  rewrite?: string | null;
}

export interface ScoredSentence {
  part: "headline" | "body";
  text: string;
  why: string;
  quoted: boolean;
  labels: Record<string, [value: string, evidence: string]>;
  suggestions: Suggestion[];
  spans?: { pattern: Pattern; start: number; end: number }[];
}

// Sentence counts from nlp/score.py summarize (docs/scoring.md, D-106). No score.
export type Pattern = "driver_not_agent" | "no_agent" | "driver_as_vehicle" | "vru_as_actor" | "accident_term";

export interface PartSummary {
  n: number;
  k: number;
  counts: Record<Pattern, number>;
  rate: { value: number; lo: number; hi: number } | null;
}

export interface Summary {
  quoted: number;
  body: PartSummary;
  headline: PartSummary;
  reference: Partial<Record<"body" | "headline", Partial<Record<Pattern, number>>>>;
}

export interface Labeled {
  sentences: ScoredSentence[];
  summary: Summary;
}

export type ToWorker = { id: number; page: PageText };
export type FromWorker =
  | { type: "ready" }
  | { type: "failed"; error: string }
  | { type: "result"; id: number; labeled?: Labeled; error?: string };

export class UnsupportedLanguage extends Error {}

export interface Labeler {
  score(page: PageText): Promise<Labeled>;
}

type WorkerLike = Pick<Worker, "postMessage"> & { onmessage: ((e: MessageEvent<FromWorker>) => void) | null };

// Starts the worker at once so the model loads while the user reads the popup.
export function createLabeler(worker: WorkerLike): Labeler {
  const pending = new Map<number, { resolve: (l: Labeled) => void; reject: (e: Error) => void }>();
  let failed: string | null = null;
  let next = 0;
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.type === "failed") {
      failed = m.error;
      for (const p of pending.values()) p.reject(new Error(`the labeler did not start (${m.error})`));
      pending.clear();
    } else if (m.type === "result") {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (m.error !== undefined) p?.reject(new Error(m.error));
      else if (m.labeled) p?.resolve(m.labeled);
      else p?.reject(new Error("the labeler returned no result"));
    }
  };
  return {
    score(page) {
      // The rules and the small parser are English; the study's French rules need a
      // transformer parser that is too large for the extension (D-105).
      if (page.lang !== "en") {
        return Promise.reject(new UnsupportedLanguage(`pages in "${page.lang}" are not supported; English only`));
      }
      if (failed) return Promise.reject(new Error(`the labeler did not start (${failed})`));
      const id = next++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        worker.postMessage({ id, page } satisfies ToWorker);
      });
    },
  };
}

export function startLabeler(): Labeler {
  return createLabeler(new Worker(new URL("./labeler.worker.ts", import.meta.url), { type: "module" }));
}

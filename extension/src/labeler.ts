import type { PageText } from "./pageText";

// One crash sentence as returned by nlp/score.py.
export interface Suggestion {
  point: string;
  note: string;
  rewrite?: string;
}

export interface ScoredSentence {
  part: "headline" | "body";
  text: string;
  why: string;
  quoted: boolean;
  labels: Record<string, [value: string, evidence: string]>;
  suggestions: Suggestion[];
}

export type ToWorker = { id: number; page: PageText };
export type FromWorker =
  | { type: "ready" }
  | { type: "failed"; error: string }
  | { type: "result"; id: number; sentences?: ScoredSentence[]; error?: string };

export class UnsupportedLanguage extends Error {}

export interface Labeler {
  score(page: PageText): Promise<ScoredSentence[]>;
}

type WorkerLike = Pick<Worker, "postMessage"> & { onmessage: ((e: MessageEvent<FromWorker>) => void) | null };

// Starts the worker at once so the model loads while the user reads the popup.
export function createLabeler(worker: WorkerLike): Labeler {
  const pending = new Map<number, { resolve: (s: ScoredSentence[]) => void; reject: (e: Error) => void }>();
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
      else p?.resolve(m.sentences ?? []);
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

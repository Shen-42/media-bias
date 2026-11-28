import type { PageText } from "./pageText";

// One crash sentence as returned by app/score_server.py (nlp/score.py).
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

export class ServerError extends Error {}

export async function score(
  page: PageText,
  url: string = __SCORE_URL__,
  timeoutMs = 90_000,
): Promise<ScoredSentence[]> {
  let r: Response;
  try {
    r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(page),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new ServerError(`could not reach the scoring server (${(e as Error).message})`);
  }
  if (!r.ok) throw new ServerError(`scoring server returned ${r.status}`);
  return (await r.json()).sentences;
}

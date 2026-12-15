import type { Pattern, ScoredSentence, Summary } from "./labeler";

// Plain-language names for the counted patterns (codebook §4.9, D-106), the rule label
// whose evidence explains each, and the anchor of that rule on the bundled rules page.
export const PATTERNS: Record<Exclude<Pattern, "driver_not_agent">, { name: string; label: string }> = {
  no_agent: { name: "No one named as acting", label: "voice" },
  driver_as_vehicle: { name: "Vehicle named, not the driver", label: "driver_reference" },
  vru_as_actor: { name: "Pedestrian or cyclist presented as the actor", label: "vru_as_actor" },
  accident_term: { name: 'Uses "accident"', label: "accident_term" },
};

export type Shown = keyof typeof PATTERNS;

// The rows under the headline count. Every pattern nlp/score.py counts (COUNTED) must have
// a row here; releaseCheck.test.ts fails when one does not.
export const ROW_PATTERNS: Shown[] = ["no_agent", "driver_as_vehicle", "vru_as_actor"];

// The rows that claim a sentence with these pattern flags.
export function rowsFor(flags: Record<string, boolean>): Shown[] {
  return ROW_PATTERNS.filter((p) => flags[p]);
}

// One highlighted phrase as sent to the page: where it is and what its card says.
export interface Mark {
  pattern: Shown | "quoted";
  start: number;
  end: number;
  title: string;
  evidence: string;
  anchor: string;
}

export interface PageSentence {
  index: number;
  part: "headline" | "body";
  text: string;
  marks: Mark[];
}

export function marksFor(s: ScoredSentence): Mark[] {
  if (s.quoted) {
    return [
      {
        pattern: "quoted",
        start: 0,
        end: s.text.length,
        title: "Quoted: not counted",
        evidence: "Inside quotation marks or attributed speech, so it is the source's wording, scored separately.",
        anchor: "driver_not_agent",
      },
    ];
  }
  return (s.spans ?? []).map((sp) => {
    const p = PATTERNS[sp.pattern as Shown];
    return {
      pattern: sp.pattern as Shown,
      start: sp.start,
      end: sp.end,
      title: p.name,
      evidence: s.labels[p.label]?.[1] ?? "",
      anchor: p.label,
    };
  });
}

export function pageSentences(sentences: ScoredSentence[]): PageSentence[] {
  return sentences.map((s, index) => ({ index, part: s.part, text: s.text, marks: marksFor(s) }));
}

// Badge: the body count, four characters at most (Action API guidance). No colour by value.
export function badgeText(summary: Summary): string {
  const { k, n } = summary.body;
  if (!n) return "";
  const full = `${k}/${n}`;
  return full.length <= 4 ? full : String(k);
}

export function badgeTitle(summary: Summary): string {
  const { k, n } = summary.body;
  if (!n) return "No crash sentences found in the article body.";
  const s = n === 1 ? "crash sentence does" : "crash sentences do";
  return `${k} of ${n} ${s} not present a driver as the one who acted. Click for details.`;
}

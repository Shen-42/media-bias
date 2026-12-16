import { TAGS, type Tag, explanation } from "./copy";
import type { ScoredSentence, SpanName } from "./labeler";
import { rowsFor } from "./patterns";

// One marked phrase as sent to the page: where it is, its tag and what its card says.
export interface Mark {
  tag: Tag;
  start: number;
  end: number;
  title: string;
  body: string;
  // the sentence's suggested wordings (nlp/rewrite.py); none for most sentences
  clearer: string[];
}

export interface PageSentence {
  index: number;
  part: "headline" | "body";
  text: string;
  marks: Mark[];
}

// The tags of one sentence. A quoted or unclear sentence gets only its own tag, plus the
// "accident" tag: it is in no row's count. "A driver shown hitting" goes only to a
// sentence that is not in the counted group (docs/designs/extension-newcomer.md, 2b).
export function tagsFor(s: ScoredSentence): Tag[] {
  const p = s.patterns;
  const own: Tag[] = s.quoted ? ["quoted"] : p.unclear ? ["unclear"] : p.driver_not_agent ? rowsFor(p) : ["driver"];
  return p.accident_term ? [...own, "accident_term"] : own;
}

// The span each tag's words come from.
const SPAN: Record<Exclude<Tag, "quoted">, SpanName> = {
  no_agent: "no_agent",
  driver_as_vehicle: "hitter",
  other_agent: "hitter",
  person_not_driver: "hitter",
  driver: "hitter",
  vru_as_actor: "vru_as_actor",
  accident_term: "accident_term",
  unclear: "unclear",
};

export interface Tagged {
  tag: Tag;
  title: string;
  // the marked words; "" when the rules gave no phrase, and for a quoted sentence
  phrase: string;
  body: string;
  span: { start: number; end: number } | null;
}

// Each tag with its marked words and explanation: what a card and the list both show.
export function tagged(s: ScoredSentence): Tagged[] {
  return tagsFor(s).map((tag) => {
    const span =
      tag === "quoted" ? { start: 0, end: s.text.length } : ((s.spans ?? []).find((sp) => sp.pattern === SPAN[tag]) ?? null);
    const phrase = tag === "quoted" || !span ? "" : s.text.slice(span.start, span.end);
    return { tag, title: TAGS[tag], phrase, body: explanation(tag, phrase), span: span && { start: span.start, end: span.end } };
  });
}

// The rewritten sentences a suggestion offers. A suggestion with a note and no rewrite
// shows nothing.
export function clearer(s: ScoredSentence): string[] {
  return s.suggestions.flatMap((g) => (g.rewrite ? [g.rewrite] : []));
}

export function marksFor(s: ScoredSentence): Mark[] {
  return tagged(s).flatMap((t) =>
    t.span ? [{ tag: t.tag, start: t.span.start, end: t.span.end, title: t.title, body: t.body, clearer: clearer(s) }] : [],
  );
}

export function pageSentences(sentences: ScoredSentence[]): PageSentence[] {
  return sentences.map((s, index) => ({ index, part: s.part, text: s.text, marks: marksFor(s) }));
}

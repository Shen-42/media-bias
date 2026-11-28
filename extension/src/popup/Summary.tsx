import type { PartSummary, Pattern, Summary as S } from "../labeler";

// Sentence counts, not a score (docs/scoring.md, D-106). Every line shows its Toronto
// reference rate so a reader can see whether the article is typical.
const LINES: [Pattern, string][] = [
  ["no_agent", "name no one as acting (passive, intransitive or noun phrase)"],
  ["driver_as_vehicle", "name the vehicle, not the driver"],
  ["vru_as_actor", "present the pedestrian or cyclist as the actor"],
];

const pct = (x: number) => `${Math.round(x * 100)}%`;

type PartName = "body" | "headline";

function ref(s: S, part: PartName, p: Pattern) {
  const r = s.reference[part]?.[p];
  return r === undefined ? null : <span className="muted"> (Toronto initial reports: {pct(r)})</span>;
}

function Part({ label, name, s }: { label: string; name: PartName; s: S }) {
  const part: PartSummary = s[name];
  if (!part.n) return null;
  return (
    <div className="summary-part">
      <div>
        <strong>
          {label}: {part.k} of {part.n}
        </strong>{" "}
        crash {part.n === 1 ? "sentence does" : "sentences do"} not present a driver as the one who acted
        {ref(s, name, "driver_not_agent")}
      </div>
      <div className="muted">
        {part.rate
          ? `${pct(part.rate.value)}, 95% interval ${pct(part.rate.lo)}–${pct(part.rate.hi)}`
          : "Too few crash sentences for a rate."}
      </div>
      <ul>
        {LINES.map(([p, text]) => (
          <li key={p}>
            {part.counts[p]} {text}
            {ref(s, name, p)}
          </li>
        ))}
        <li>
          {part.counts.accident_term} use "accident" (counted separately){ref(s, name, "accident_term")}
        </li>
      </ul>
    </div>
  );
}

export function Summary({ summary }: { summary: S }) {
  if (!summary.body.n && !summary.headline.n) return null;
  return (
    <section className="summary">
      <Part label="Body" name="body" s={summary} />
      <Part label="Headline" name="headline" s={summary} />
      <p className="muted">
        Counts exclude {summary.quoted} quoted {summary.quoted === 1 ? "sentence" : "sentences"}. Newsroom and police
        release wording are counted together. A sentence can match more than one pattern.
      </p>
    </section>
  );
}

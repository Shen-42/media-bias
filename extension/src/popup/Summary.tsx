import type { Summary as S } from "../labeler";
import { PATTERNS, type Shown } from "../patterns";

// Sentence counts, not a score (docs/scoring.md, D-106). Each count shows its Toronto
// reference rate so a reader can see whether the article is typical.
type PartName = "body" | "headline";
const GROUP: Shown[] = ["no_agent", "driver_as_vehicle", "vru_as_actor"];

const pct = (x: number | undefined) => (x === undefined ? "–" : `${Math.round(x * 100)}%`);

export function Summary({ summary: s }: { summary: S }) {
  const { body, headline } = s;
  const ref = (part: PartName, p: keyof S["body"]["counts"]) => s.reference[part]?.[p];
  if (!body.n && !headline.n) return <p className="muted pad">No crash-describing sentences found on this page.</p>;
  return (
    <section className="summary" aria-label="Counts">
      {body.n > 0 && (
        <>
          <p className="big">
            <strong>
              {body.k} of {body.n}
            </strong>{" "}
            body crash {body.n === 1 ? "sentence does" : "sentences do"} not present a driver as the one who acted
          </p>
          <p className="muted">
            {body.rate
              ? `${pct(body.rate.value)} (95% interval ${pct(body.rate.lo)}–${pct(body.rate.hi)})`
              : "Too few sentences for a rate"}{" "}
            · Toronto initial reports: {pct(ref("body", "driver_not_agent"))}
          </p>
          <table>
            <caption className="sr-only">Body sentences by pattern, with Toronto reference rates</caption>
            <thead>
              <tr>
                <th scope="col">Sentences</th>
                <th scope="col">Pattern</th>
                <th scope="col">Toronto</th>
              </tr>
            </thead>
            <tbody>
              {[...GROUP, "accident_term" as Shown].map((p) => (
                <tr key={p} className={body.counts[p] ? undefined : "zero"}>
                  <td>{body.counts[p]}</td>
                  <th scope="row">
                    {PATTERNS[p].name}
                    {p === "accident_term" && (
                      <>
                        {" "}
                        <span className="muted">(counted separately)</span>
                      </>
                    )}
                  </th>
                  <td>{pct(ref("body", p))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {headline.n > 0 && (
        <p>
          <strong>Headline:</strong> {headline.k} of {headline.n}
          {headline.k > 0 && ` (${GROUP.filter((p) => headline.counts[p]).map((p) => PATTERNS[p].name.toLowerCase()).join("; ")})`}{" "}
          <span className="muted">· Toronto: {pct(ref("headline", "driver_not_agent"))}</span>
        </p>
      )}
      <p className="muted small">
        {s.quoted} quoted {s.quoted === 1 ? "sentence" : "sentences"} not counted. Newsroom and police release wording
        are counted together. A sentence can match more than one pattern.
      </p>
    </section>
  );
}

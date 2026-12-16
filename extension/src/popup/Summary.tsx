import accuracyFile from "../accuracy.json";
import * as copy from "../copy";
import type { ScoredSentence, Summary as S } from "../labeler";
import { ROW_PATTERNS } from "../patterns";

const accuracy = accuracyFile as copy.Accuracy;

// The first headline crash sentence decides the "Headline:" line (2c).
export function headlineState(sentences: ScoredSentence[]): copy.HeadlineState {
  const h = sentences.find((s) => s.part === "headline");
  if (!h) return "none";
  if (h.quoted) return "quoted";
  if (h.patterns.unclear) return "unclear";
  return h.patterns.driver_not_agent ? "not_shown" : "shown";
}

// The rows shown under the main line: the patterns with at least one sentence.
export function shownRows(summary: S): typeof ROW_PATTERNS {
  return copy.counts(summary).n ? ROW_PATTERNS.filter((p) => summary.body.counts[p] > 0) : [];
}

// Counts, not a score. The reader sees how many sentences show a driver hitting; the study
// counts the other direction, which "Researcher details" gives.
export function Summary(props: { summary: S; sentences: ScoredSentence[]; onStudies: () => void }) {
  const { body } = props.summary;
  const { n, shown } = copy.counts(props.summary);
  const headline = copy.headlineLine(headlineState(props.sentences));
  const heading = n ? copy.rowsHeading(n, shown) : null;
  const rows = shownRows(props.summary);
  const shared = rows.reduce((sum, p) => sum + body.counts[p], 0) > body.k;
  const accident = n ? copy.accidentLine(body.counts.accident_term) : null;
  return (
    <section className="summary" aria-label="Result">
      {n > 0 ? (
        <>
          <p className="big">{copy.mainLine(n, shown)}</p>
          <p className="muted">{copy.CAN_MISS}</p>
          {headline && <p>{headline}</p>}
          {[copy.unclearLine(body.unclear), copy.quotedLine(body.quoted)].map((l) => l && <p key={l}>{l}</p>)}
        </>
      ) : (
        <>
          <p className="big">{copy.uncountedLine(body.unclear + body.quoted)}</p>
          {copy.uncountedReasons(body.quoted, body.unclear).map((l) => (
            <p key={l}>{l}</p>
          ))}
          <p className="muted">{copy.CAN_MISS}</p>
          {headline && <p>{headline}</p>}
        </>
      )}
      <div className="why">
        <p>
          {copy.WHY.studies}{" "}
          <button type="button" className="link" onClick={props.onStudies}>
            {copy.WHY.link}
          </button>
        </p>
        <p>{copy.WHY.fault}</p>
      </div>
      {heading && (
        <>
          <h2 id="rows-h">{heading}</h2>
          <ul className="rows" aria-labelledby="rows-h">
            {rows.map((p) => (
              <li key={p}>
                <span className="count">{body.counts[p]}</span>{" "}
                <span>
                  {copy.TAGS[p]}
                  {copy.rowWarning(p, accuracy) && <span className="muted small warn"> {copy.rowWarning(p, accuracy)}</span>}
                </span>
              </li>
            ))}
          </ul>
          {shared && <p className="muted small">{copy.SHARED_ROWS}</p>}
        </>
      )}
      {accident && <p>{accident}</p>}
    </section>
  );
}

import { useState } from "react";
import { type PageText, pageText } from "../pageText";
import type { Labeled, Labeler, ScoredSentence } from "../labeler";
import { Summary } from "./Summary";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; labeled: Labeled };

async function readActiveTab(): Promise<PageText> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error("no active tab");
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageText });
  return result as PageText;
}

export function App({ labeler, readPage = readActiveTab }: { labeler: Labeler; readPage?: () => Promise<PageText> }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function label() {
    setState({ kind: "loading" });
    try {
      setState({ kind: "done", labeled: await labeler.score(await readPage()) });
    } catch (e) {
      setState({ kind: "error", message: `Could not label the page: ${(e as Error).message}.` });
    }
  }

  return (
    <>
      <h1>Crash framing labels</h1>
      <p className="note">
        Per-sentence labels from the project's rule-based labeler, with the evidence for each (hover a label), and
        counts of each pattern. No article score. English pages only. The labeler runs inside your browser: page text is never sent anywhere. The
        first label takes a few seconds while the language model loads.
      </p>
      <button type="button" onClick={label} disabled={state.kind === "loading"}>
        Label this page
      </button>
      <div id="out">
        {state.kind === "loading" && <p className="muted">Labeling… (the first time takes a few seconds)</p>}
        {state.kind === "error" && <p className="muted">{state.message}</p>}
        {state.kind === "done" && (
          <>
            <Summary summary={state.labeled.summary} />
            <Sentences sentences={state.labeled.sentences} />
          </>
        )}
      </div>
    </>
  );
}

function Sentences({ sentences }: { sentences: ScoredSentence[] }) {
  if (!sentences.length) return <p className="muted">No crash-describing sentences found.</p>;
  return sentences.map((s, i) => (
    <div className="sent" key={i}>
      <div className="text">
        {s.part === "headline" ? "Headline: " : ""}
        {s.text}
      </div>
      <div className="tags">
        {s.quoted && <span title="Inside quotation marks: scored as source framing">quoted</span>}
        {Object.entries(s.labels).map(([name, [value, evidence]]) => (
          <span key={name} title={evidence}>
            {name}: {value}
          </span>
        ))}
      </div>
      {s.suggestions.map((g, j) => (
        <div className="sugg" key={j}>
          <div>
            Suggestion (Road Collision Reporting Guidelines), not a measured result. {g.point}: {g.note}
          </div>
          {g.rewrite && <div>Suggested: {g.rewrite}</div>}
        </div>
      ))}
    </div>
  ));
}

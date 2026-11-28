import { useState } from "react";
import { type PageText, pageText } from "../pageText";
import { type ScoredSentence, ServerError, score } from "../score";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; sentences: ScoredSentence[] };

async function readActiveTab(): Promise<PageText> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error("no active tab");
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageText });
  return result as PageText;
}

export function App({ readPage = readActiveTab }: { readPage?: () => Promise<PageText> }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function label() {
    setState({ kind: "loading" });
    try {
      setState({ kind: "done", sentences: await score(await readPage()) });
    } catch (e) {
      const hint =
        e instanceof ServerError ? " The server may be starting up after a quiet period; try again in a minute." : "";
      setState({ kind: "error", message: `Could not label the page: ${(e as Error).message}.${hint}` });
    }
  }

  return (
    <>
      <h1>Crash framing labels</h1>
      <p className="note">
        Per-sentence labels from the project's rule-based labeler, with the evidence for each (hover a label). No
        article score. Clicking the button sends this page's headline and text to the project's scoring server, which
        scores it in memory and keeps nothing.
      </p>
      <button type="button" onClick={label} disabled={state.kind === "loading"}>
        Label this page
      </button>
      <div id="out">
        {state.kind === "loading" && <p className="muted">Labeling…</p>}
        {state.kind === "error" && <p className="muted">{state.message}</p>}
        {state.kind === "done" && <Sentences sentences={state.sentences} />}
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

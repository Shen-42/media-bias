import { useEffect, useState } from "react";
import { type Browser, type Tab, chromeBrowser } from "../browser";
import type { Labeled, Labeler, ScoredSentence } from "../labeler";
import { marksFor, pageSentences } from "../patterns";
import { Summary } from "./Summary";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; tab: Tab; labeled: Labeled; highlights: boolean; located?: { found: number; total: number } };

export function App({ labeler, browser = chromeBrowser }: { labeler: Labeler; browser?: Browser }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [intro, setIntro] = useState(false);

  useEffect(() => {
    let live = true;
    browser.firstRun().then((f) => live && setIntro(f));
    (async () => {
      try {
        const tab = await browser.activeTab();
        const saved = await browser.load(tab);
        if (saved) {
          if (live) setState({ kind: "done", tab, labeled: saved.labeled, highlights: saved.highlights });
          return;
        }
        const labeled = await labeler.score(await browser.readPage(tab));
        await browser.save(tab, { url: tab.url, labeled, highlights: true });
        await browser.setBadge(tab, labeled);
        if (live) setState({ kind: "done", tab, labeled, highlights: true });
        // Highlights are best effort: the labels stand even if the page cannot be marked.
        const located = await browser.highlight(tab, pageSentences(labeled.sentences)).catch(() => undefined);
        if (live && located) setState({ kind: "done", tab, labeled, highlights: true, located });
      } catch (e) {
        if (live) setState({ kind: "error", message: `Could not label this page: ${(e as Error).message}.` });
      }
    })();
    return () => {
      live = false;
    };
  }, [labeler, browser]);

  async function clear() {
    if (state.kind !== "done") return;
    await browser.clearHighlights(state.tab);
    await browser.save(state.tab, { url: state.tab.url, labeled: state.labeled, highlights: false });
    setState({ ...state, highlights: false, located: undefined });
  }

  async function show(index: number) {
    if (state.kind !== "done") return;
    if (!state.highlights) {
      const located = await browser.highlight(state.tab, pageSentences(state.labeled.sentences));
      await browser.save(state.tab, { url: state.tab.url, labeled: state.labeled, highlights: true });
      setState({ ...state, highlights: true, located });
    }
    await browser.scrollTo(state.tab, index);
  }

  return (
    <div className="app">
      <header>
        <h1>Crash framing labels</h1>
        <button type="button" className="icon" onClick={() => browser.openRules()} aria-label="How this works">
          ?
        </button>
      </header>
      {intro && (
        <div className="intro">
          <p>
            Labels how crash sentences on this page are worded, with the rule behind each label. Counts, not a score or
            grade. Runs in your browser; page text is never sent anywhere.
          </p>
          <button
            type="button"
            onClick={() => {
              setIntro(false);
              browser.dismissFirstRun();
            }}
          >
            Got it
          </button>
        </div>
      )}
      <div className="status" aria-live="polite">
        {state.kind === "loading" && (
          <p className="muted">Labeling… The first time takes a few seconds while the language model loads.</p>
        )}
        {state.kind === "error" && <p className="muted">{state.message}</p>}
        {state.kind === "done" && <Summary summary={state.labeled.summary} />}
      </div>
      {state.kind === "done" && (
        <Sentences
          sentences={state.labeled.sentences}
          highlights={state.highlights}
          located={state.located}
          onShow={show}
          onClear={clear}
          onRule={(a) => browser.openRules(a)}
        />
      )}
      <footer className="muted">
        Runs in your browser; page text is never sent anywhere.{" "}
        <button type="button" className="link" onClick={() => browser.openRules("accuracy")}>
          Labeler accuracy
        </button>
      </footer>
    </div>
  );
}

function Sentences(props: {
  sentences: ScoredSentence[];
  highlights: boolean;
  located?: { found: number; total: number };
  onShow: (i: number) => void;
  onClear: () => void;
  onRule: (anchor: string) => void;
}) {
  const { sentences, highlights, located } = props;
  if (!sentences.length) return <p className="muted pad">No crash-describing sentences found on this page.</p>;
  const missing = located ? located.total - located.found : 0;
  return (
    <section className="sentences" aria-labelledby="sentences-h">
      <div className="bar">
        <h2 id="sentences-h">Sentences ({sentences.length})</h2>
        {highlights && (
          <button type="button" onClick={props.onClear}>
            Clear highlights
          </button>
        )}
      </div>
      {missing > 0 && (
        <p className="muted">
          {missing} of {located?.total} sentences could not be found in the page to highlight.
        </p>
      )}
      <ol>
        {sentences.map((s, i) => (
          <SentenceRow key={i} s={s} onShow={() => props.onShow(i)} onRule={props.onRule} />
        ))}
      </ol>
    </section>
  );
}

function SentenceRow({ s, onShow, onRule }: { s: ScoredSentence; onShow: () => void; onRule: (a: string) => void }) {
  const marks = marksFor(s);
  return (
    <li className={s.quoted ? "quoted" : undefined}>
      <div className="row">
        <p className="text">
          {s.part === "headline" && <span className="part">Headline</span>}
          {s.text}
        </p>
        <button type="button" onClick={onShow} aria-label={`Show sentence ${s.text.slice(0, 40)} in the page`}>
          Show
        </button>
      </div>
      <p className="chips">
        {marks.length ? (
          marks.map((m, j) => (
            <span key={j} className={`chip ${m.pattern}`}>
              {m.title}
            </span>
          ))
        ) : (
          <span className="chip none">No counted pattern</span>
        )}
      </p>
      <details>
        <summary>Rule evidence{s.suggestions.length ? " and suggestion" : ""}</summary>
        <dl>
          {Object.entries(s.labels).map(([name, [value, evidence]]) => (
            <div key={name}>
              <dt>
                <button type="button" className="link" onClick={() => onRule(name)}>
                  {name}
                </button>
                : {value}
              </dt>
              <dd>{evidence}</dd>
            </div>
          ))}
        </dl>
        {s.suggestions.map((g, j) => (
          <div className="sugg" key={j}>
            <p className="sugg-h">Suggestion (Road Collision Reporting Guidelines), not a measured result</p>
            <p>
              {g.point}: {g.note}
            </p>
            {g.rewrite && <p>Suggested: {g.rewrite}</p>}
          </div>
        ))}
      </details>
    </li>
  );
}

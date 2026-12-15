import { useEffect, useState } from "react";
import { type Browser, type Tab, chromeBrowser } from "../browser";
import { type Labeler, LabelerStartError, type Report, type ScoredSentence } from "../labeler";
import { PageError, type PageText, pageOf } from "../pageText";
import { marksFor, pageSentences } from "../patterns";
import { Summary } from "./Summary";

type State =
  | { kind: "loading" }
  | { kind: "message"; message: string }
  | {
      kind: "done";
      tab: Tab;
      labeled: Report;
      highlights: boolean;
      located?: { found: number; total: number };
      // the sentence "Show" could not find on the page
      missing?: number;
    };

// Messages with no result (docs/designs/extension-newcomer.md, "Exact popup text"). None of
// them shows text from an error: an error can hold the page's address or its words.
const MSG = {
  none: "No crash involving someone walking or cycling found on this page.",
  carOnly: "This looks like a crash story, but we didn't find a sentence about someone walking or cycling being hit.",
  restricted: "Chrome doesn't let extensions read this page.",
  pdf: "This is a PDF. This tool reads web pages only.",
  noText: "We couldn't find article text on this page.",
  changed: "The page changed before we finished. Click the icon again on the page you want.",
  reading: "We couldn't read this page.",
  loading: "This tool couldn't start.",
  labeling: "Something went wrong while labeling this page.",
  notOnPage: "We couldn't find this sentence on the page.",
};

const LANGUAGES: Record<string, string> = {
  fr: "French",
  es: "Spanish",
  de: "German",
  zh: "Chinese",
  it: "Italian",
  pt: "Portuguese",
  pa: "Punjabi",
  ar: "Arabic",
  hi: "Hindi",
  ko: "Korean",
  ja: "Japanese",
};

const MIN_TEXT = 200;

// A page this tool cannot work on, in the design's order: PDF, language, no text.
function unreadable(page: PageText): string | null {
  if (page.kind === "pdf") return MSG.pdf;
  if (page.lang !== "en") {
    const name = LANGUAGES[page.lang];
    return `${name ? `This page is in ${name}.` : "This page isn't in English."} This tool reads English only.`;
  }
  return page.text.length < MIN_TEXT ? MSG.noText : null;
}

export function App({ labeler, browser = chromeBrowser }: { labeler: Labeler; browser?: Browser }) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [intro, setIntro] = useState(false);

  useEffect(() => {
    let live = true;
    browser.firstRun().then((f) => live && setIntro(f));
    (async () => {
      const say = (message: string) => live && setState({ kind: "message", message });
      let step: "reading" | "labeling" = "reading";
      try {
        const tab = await browser.activeTab();
        const saved = await browser.load(tab);
        if (saved) {
          if (live) setState({ kind: "done", tab, labeled: saved.labeled, highlights: saved.highlights });
          return;
        }
        const page = await browser.readPage(tab);
        const cannot = unreadable(page);
        if (cannot) {
          await browser.clearBadge(tab);
          return say(cannot);
        }
        step = "labeling";
        const labeled = await labeler.score(page);
        // The tab may have moved on while the labeler worked: nothing is saved, set or marked.
        if (!(await samePage(tab))) return say(MSG.changed);
        if (labeled.page !== "report") {
          await browser.clearBadge(tab);
          return say(labeled.page === "car_only" ? MSG.carOnly : MSG.none);
        }
        await browser.save(tab, { url: tab.url, labeled, highlights: true });
        await browser.setBadge(tab, labeled);
        if (live) setState({ kind: "done", tab, labeled, highlights: true });
        // Highlights are best effort: the labels stand even if the page cannot be marked.
        const located = await browser.highlight(tab, pageSentences(labeled.sentences)).catch(() => undefined);
        if (live && located) setState({ kind: "done", tab, labeled, highlights: true, located });
      } catch (e) {
        if (e instanceof PageError && e.kind !== "failed") say(e.kind === "pdf" ? MSG.pdf : MSG.restricted);
        else if (e instanceof LabelerStartError) say(MSG.loading);
        else say(step === "reading" ? MSG.reading : MSG.labeling);
      }
    })();
    return () => {
      live = false;
    };
  }, [labeler, browser]);

  // True while the tab still shows the page that was read ("#" and after ignored).
  async function samePage(tab: Tab): Promise<boolean> {
    const now = await browser.currentUrl(tab);
    return now !== null && pageOf(now) === pageOf(tab.url);
  }

  async function clear() {
    if (state.kind !== "done") return;
    if (!(await samePage(state.tab))) return setState({ kind: "message", message: MSG.changed });
    await browser.clearHighlights(state.tab);
    await browser.save(state.tab, { url: state.tab.url, labeled: state.labeled, highlights: false });
    setState({ ...state, highlights: false, located: undefined, missing: undefined });
  }

  async function show(index: number) {
    if (state.kind !== "done") return;
    if (!(await samePage(state.tab))) return setState({ kind: "message", message: MSG.changed });
    let next = { ...state, missing: undefined as number | undefined };
    try {
      if (!state.highlights) {
        const located = await browser.highlight(state.tab, pageSentences(state.labeled.sentences));
        await browser.save(state.tab, { url: state.tab.url, labeled: state.labeled, highlights: true });
        next = { ...next, highlights: true, located };
      }
      if (!(await browser.scrollTo(state.tab, index))) next.missing = index;
    } catch {
      next.missing = index;
    }
    setState(next);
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
        {state.kind === "message" && <p className="muted">{state.message}</p>}
        {state.kind === "done" && <Summary summary={state.labeled.summary} />}
      </div>
      {state.kind === "done" && (
        <Sentences
          sentences={state.labeled.sentences}
          highlights={state.highlights}
          located={state.located}
          missing={state.missing}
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
  missing?: number;
  onShow: (i: number) => void;
  onClear: () => void;
  onRule: (anchor: string) => void;
}) {
  const { sentences, highlights, located } = props;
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
          <SentenceRow key={i} s={s} missing={props.missing === i} onShow={() => props.onShow(i)} onRule={props.onRule} />
        ))}
      </ol>
    </section>
  );
}

function SentenceRow(props: { s: ScoredSentence; missing: boolean; onShow: () => void; onRule: (a: string) => void }) {
  const { s, onShow, onRule } = props;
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
      {props.missing && (
        <p className="muted" role="status">
          {MSG.notOnPage}
        </p>
      )}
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

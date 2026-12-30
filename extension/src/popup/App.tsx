import { useEffect, useRef, useState } from "react";
import accuracyFile from "../accuracy.json";
import { type Browser, type Tab, chromeBrowser } from "../browser";
import * as copy from "../copy";
import { chromeVersion, errorDetails } from "../errorDetails";
import { type Labeler, LabelerError, type Report, type ScoredSentence, type Step } from "../labeler";
import { listCss } from "../markStyles";
import { type Tagged, advice, clearer, pageSentences, tagged } from "../marks";
import { PageError, type PageText, pageOf } from "../pageText";
import { ROW_PATTERNS } from "../patterns";

type State =
  | { kind: "loading" }
  | { kind: "message"; message: string }
  // a failure the reader can retry: the step and the error's class name, never its text
  | { kind: "failed"; step: Step; name: string }
  | {
      kind: "done";
      tab: Tab;
      labeled: Report;
      highlights: boolean;
      // sentences that could not be marked on the page
      unmarked: number;
      // the sentence the page could not scroll to
      missing?: number;
    };

const MIN_TEXT = 200;
const accuracy = accuracyFile as copy.Accuracy;

// A page this tool cannot work on, in the design's order: PDF, language, no text.
function unreadable(page: PageText): string | null {
  if (page.kind === "pdf") return copy.MSG.pdf;
  if (page.lang !== "en") return copy.MSG.language(page.lang);
  return page.text.length < MIN_TEXT ? copy.MSG.noText : null;
}

export function App(props: { startLabeler: () => Labeler; browser?: Browser }) {
  const { startLabeler, browser = chromeBrowser } = props;
  const [state, setState] = useState<State>({ kind: "loading" });
  // "Try again" raises this: a new worker, a new read of the page and a new labeling
  const [attempt, setAttempt] = useState(0);
  const labeler = useRef<Labeler | null>(null);

  useEffect(() => {
    let live = true;
    // started at once so the model loads while the page is read
    const mine = startLabeler();
    labeler.current = mine;
    (async () => {
      const say = (message: string) => live && setState({ kind: "message", message });
      let step: Step = "reading the page";
      try {
        const tab = await browser.activeTab();
        const saved = await browser.load(tab);
        if (saved) {
          if (!(await samePage(tab))) return say(copy.MSG.changed);
          if (live) setState({ kind: "done", tab, labeled: saved.labeled, highlights: saved.highlights, unmarked: 0 });
          if (!saved.highlights) return;
          // The page may have redrawn its text since, or the popup closed before it was marked.
          const total = saved.labeled.sentences.length;
          const located = await browser
            .highlight(tab, pageSentences(saved.labeled.sentences), true)
            .catch(() => ({ found: 0, total }));
          if (live) setState((now) => (now.kind === "done" ? { ...now, unmarked: located.total - located.found } : now));
          return;
        }
        const page = await browser.readPage(tab);
        const cannot = unreadable(page);
        if (cannot) {
          await browser.clearBadge(tab);
          return say(cannot);
        }
        step = "labeling";
        const labeled = await mine.score(page);
        // The tab may have moved on while the labeler worked: nothing is saved, set or marked.
        if (!(await samePage(tab))) return say(copy.MSG.changed);
        if (labeled.page !== "report") {
          await browser.clearBadge(tab);
          return say(labeled.page === "car_only" ? copy.MSG.carOnly : copy.MSG.none);
        }
        await browser.save(tab, { url: tab.url, labeled, highlights: true });
        await browser.setBadge(tab, labeled);
        if (live) setState({ kind: "done", tab, labeled, highlights: true, unmarked: 0 });
        // Marks are best effort: the result stands even if the page cannot be marked.
        const total = labeled.sentences.length;
        const located = await browser.highlight(tab, pageSentences(labeled.sentences)).catch(() => ({ found: 0, total }));
        if (live) setState({ kind: "done", tab, labeled, highlights: true, unmarked: located.total - located.found });
      } catch (e) {
        if (!live) return;
        if (e instanceof PageError && e.kind !== "failed") say(e.kind === "pdf" ? copy.MSG.pdf : copy.MSG.restricted);
        else if (e instanceof LabelerError) setState({ kind: "failed", step: e.step, name: e.errorName });
        else setState({ kind: "failed", step, name: e instanceof PageError ? "PageError" : "Error" });
      }
    })();
    return () => {
      live = false;
      mine.stop();
    };
  }, [startLabeler, browser, attempt]);

  // True while the tab still shows the page that was read ("#" and after ignored).
  async function samePage(tab: Tab): Promise<boolean> {
    const now = await browser.currentUrl(tab);
    return now !== null && pageOf(now) === pageOf(tab.url);
  }

  function tryAgain() {
    setState({ kind: "loading" });
    setAttempt((a) => a + 1);
  }

  async function setHighlights(on: boolean) {
    if (state.kind !== "done") return;
    if (!(await samePage(state.tab))) return setState({ kind: "message", message: copy.MSG.changed });
    if (!on) {
      await browser.clearHighlights(state.tab);
      await browser.save(state.tab, { url: state.tab.url, labeled: state.labeled, highlights: false });
      return setState({ ...state, highlights: false, unmarked: 0, missing: undefined });
    }
    const total = state.labeled.sentences.length;
    const located = await browser.highlight(state.tab, pageSentences(state.labeled.sentences)).catch(() => ({ found: 0, total }));
    await browser.save(state.tab, { url: state.tab.url, labeled: state.labeled, highlights: true });
    setState({ ...state, highlights: true, unmarked: located.total - located.found, missing: undefined });
  }

  // Scrolls the article to a sentence. The page finds a sentence by its marks, so this
  // puts the highlights back when they are off.
  async function show(index: number) {
    if (state.kind !== "done") return;
    if (!(await samePage(state.tab))) return setState({ kind: "message", message: copy.MSG.changed });
    let next = { ...state, missing: undefined as number | undefined };
    try {
      if (!state.highlights) {
        const located = await browser.highlight(state.tab, pageSentences(state.labeled.sentences));
        await browser.save(state.tab, { url: state.tab.url, labeled: state.labeled, highlights: true });
        next = { ...next, highlights: true, unmarked: located.total - located.found };
      }
      if (!(await browser.scrollTo(state.tab, index))) next.missing = index;
    } catch {
      next.missing = index;
    }
    setState(next);
  }

  return (
    <div className="app">
      <style>{listCss()}</style>
      <header>
        <h1>{copy.NAME}</h1>
        {state.kind === "done" && (
          <button type="button" className="switch" role="switch" aria-checked={state.highlights} onClick={() => setHighlights(!state.highlights)}>
            {copy.HIGHLIGHTS}
            <span className="track" />
          </button>
        )}
        <button type="button" onClick={() => browser.openHelp()}>
          {copy.ABOUT}
        </button>
      </header>
      <div className="status" aria-live="polite">
        {state.kind === "loading" && <p className="muted">{copy.WORKING}</p>}
        {state.kind === "message" && <p>{state.message}</p>}
        {state.kind === "failed" && (
          <>
            <p>{copy.FAILED[state.step]}</p>
            <p>
              <button type="button" onClick={tryAgain}>
                {copy.MSG.tryAgain}
              </button>
            </p>
            <details>
              <summary>{copy.TECHNICAL}</summary>
              <ul className="plain">
                {errorDetails(state.name, state.step, browser.version(), chromeVersion()).map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </details>
          </>
        )}
        {state.kind === "done" && <p className="big">{mainLine(state.labeled)}</p>}
      </div>
      {state.kind === "done" && (
        <Sentences sentences={state.labeled.sentences} unmarked={state.unmarked} missing={state.missing} onShow={show} />
      )}
    </div>
  );
}

const uncounted = (s: ScoredSentence) => s.quoted || s.patterns.unclear;

// One count, the headline included. With nothing to count, it says how many were found.
function mainLine(labeled: Report): string {
  const { n, shown } = copy.counts(labeled.summary);
  return n ? copy.mainLine(n, shown) : copy.uncountedLine(labeled.sentences.length);
}

// The counted sentences, then one collapsed line for the quotes and the unclear ones.
// When nothing is counted, those are the list. One sentence is open at a time, and the
// first one starts open.
function Sentences(props: { sentences: ScoredSentence[]; unmarked: number; missing?: number; onShow: (i: number) => void }) {
  const { sentences, unmarked } = props;
  const all = sentences.map((s, i) => ({ s, i }));
  const counted = all.filter(({ s }) => !uncounted(s));
  const rest = all.filter(({ s }) => uncounted(s));
  const main = counted.length ? counted : rest;
  const [open, setOpen] = useState<number | null>(main[0]?.i ?? null);
  const [restOpen, setRestOpen] = useState(false);

  const row = ({ s, i }: { s: ScoredSentence; i: number }) => (
    <SentenceRow
      key={i}
      id={`s${i}`}
      s={s}
      open={open === i}
      missing={props.missing === i}
      onToggle={() => {
        setOpen(open === i ? null : i);
        if (open !== i) props.onShow(i);
      }}
    />
  );
  return (
    <section className="list" aria-label={copy.LIST.label}>
      {unmarked > 0 && <p role="status">{copy.MSG.notMarked(unmarked, sentences.length)}</p>}
      <ol>{main.map(row)}</ol>
      {counted.length > 0 && rest.length > 0 && (
        <div className="uncounted">
          <button type="button" className="row" aria-expanded={restOpen} aria-controls="uncounted" onClick={() => setRestOpen(!restOpen)}>
            <span>{copy.notCounted(rest.length)}</span>
            <Chevron open={restOpen} />
          </button>
          {restOpen && <ol id="uncounted">{rest.map(row)}</ol>}
        </div>
      )}
    </section>
  );
}

const Chevron = ({ open }: { open: boolean }) => (
  <span className="chev" aria-hidden="true">
    {open ? "▾" : "▸"}
  </span>
);

// The sentence's text in pieces, each with the tags whose marked words cover it.
function pieces(text: string, tags: Tagged[]): { text: string; tags: string[] }[] {
  const spans = tags.flatMap((t) => (t.span ? [{ ...t.span, tag: t.tag }] : []));
  const cuts = [...new Set([0, text.length, ...spans.flatMap((s) => [s.start, s.end])])].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((from, i) => ({
    text: text.slice(from, cuts[i + 1]),
    tags: spans.filter((s) => s.start <= from && cuts[i + 1] <= s.end).map((s) => s.tag),
  }));
}

// One control per sentence: the whole row is a button that scrolls the article to the
// sentence and opens its explanation, its tags' accuracy warnings and the suggested wording.
function SentenceRow(props: { id: string; s: ScoredSentence; open: boolean; missing: boolean; onToggle: () => void }) {
  const { id, s, open } = props;
  const tags = tagged(s);
  return (
    <li>
      <button type="button" className="row" aria-expanded={open} aria-controls={id} onClick={props.onToggle}>
        {s.part === "headline" && <span className="part">{copy.LIST.headline}</span>}
        <span className="text">
          {pieces(s.text, tags).map((p, i) =>
            p.tags.length ? (
              <mark key={i} className={p.tags.map((t) => `cfl-${t}`).join(" ")}>
                {p.text}
              </mark>
            ) : (
              p.text
            ),
          )}
        </span>
        <span className="foot">
          <span className="tags">
            {tags.map((t) => (
              <span key={t.tag} className="tag">
                {t.title}
              </span>
            ))}
          </span>
          <Chevron open={open} />
        </span>
      </button>
      {props.missing && <p role="status">{copy.MSG.notOnPage}</p>}
      {open && (
        <div className="detail" id={id}>
          {tags.map((t) => {
            const warning = ROW_PATTERNS.includes(t.tag as copy.Row) ? copy.tagWarning(t.tag as copy.Row, accuracy) : null;
            return (
              <p key={t.tag}>
                {t.body}
                {warning && <span className="warn"> {warning}</span>}
              </p>
            );
          })}
          {advice(s) && <p className="sugg">{advice(s)}</p>}
          {clearer(s).map((text) => (
            <p className="sugg" key={text}>
              <b>{copy.LIST.suggested}</b> {text}
            </p>
          ))}
        </div>
      )}
    </li>
  );
}

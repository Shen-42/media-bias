import { useEffect, useRef, useState } from "react";
import accuracyFile from "../accuracy.json";
import { type Browser, type Tab, chromeBrowser } from "../browser";
import * as copy from "../copy";
import { chromeVersion, errorDetails } from "../errorDetails";
import { type Labeler, LabelerError, type Report, type ScoredSentence, type Step } from "../labeler";
import { listCss } from "../markStyles";
import { type Tagged, pageSentences, tagged } from "../marks";
import { PageError, type PageText, pageOf } from "../pageText";
import { ROW_PATTERNS } from "../patterns";
import { Summary, shownRows } from "./Summary";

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
      // the sentence "Show in article" could not find on the page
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
  const [intro, setIntro] = useState(false);
  // "Try again" raises this: a new worker, a new read of the page and a new labeling
  const [attempt, setAttempt] = useState(0);
  const labeler = useRef<Labeler | null>(null);

  useEffect(() => {
    let live = true;
    if (attempt === 0) browser.firstRun().then((f) => live && setIntro(f));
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
          if (live) setState({ kind: "done", tab, labeled: saved.labeled, highlights: saved.highlights, unmarked: 0 });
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

  async function clear() {
    if (state.kind !== "done") return;
    if (!(await samePage(state.tab))) return setState({ kind: "message", message: copy.MSG.changed });
    await browser.clearHighlights(state.tab);
    await browser.save(state.tab, { url: state.tab.url, labeled: state.labeled, highlights: false });
    setState({ ...state, highlights: false, unmarked: 0, missing: undefined });
  }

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

  // With every row showing, the counts would leave the list a small box of its own: the
  // popup then scrolls as one page (popup.css).
  const onePage = state.kind === "done" && shownRows(state.labeled.summary).length === ROW_PATTERNS.length;

  return (
    <div className={onePage ? "app one-page" : "app"}>
      <style>{listCss()}</style>
      <header>
        <h1>{copy.NAME}</h1>
        <button type="button" onClick={() => browser.openHelp()}>
          {copy.HELP}
        </button>
      </header>
      {intro && (
        <div className="intro">
          <p>{copy.INTRO}</p>
          <button
            type="button"
            onClick={() => {
              setIntro(false);
              browser.dismissFirstRun();
            }}
          >
            {copy.GOT_IT}
          </button>
        </div>
      )}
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
        {state.kind === "done" && (
          <Summary summary={state.labeled.summary} sentences={state.labeled.sentences} onStudies={() => browser.openHelp("studies")} />
        )}
      </div>
      {state.kind === "done" && (
        <div className="scroll">
          <Sentences
            sentences={state.labeled.sentences}
            counted={copy.counts(state.labeled.summary).n}
            highlights={state.highlights}
            unmarked={state.unmarked}
            missing={state.missing}
            onShow={show}
            onClear={clear}
          />
          <Researcher labeled={state.labeled} version={browser.version()} />
        </div>
      )}
    </div>
  );
}

function Sentences(props: {
  sentences: ScoredSentence[];
  counted: number;
  highlights: boolean;
  unmarked: number;
  missing?: number;
  onShow: (i: number) => void;
  onClear: () => void;
}) {
  const { sentences, highlights, unmarked } = props;
  return (
    <section className="sentences" aria-labelledby="sentences-h">
      <div className="bar">
        <h2 id="sentences-h">{copy.LIST.heading(sentences.length, props.counted)}</h2>
        {highlights && (
          <button type="button" onClick={props.onClear}>
            {copy.LIST.clear}
          </button>
        )}
      </div>
      {highlights && <p className="muted small">{copy.LIST.pointer}</p>}
      {unmarked > 0 && <p role="status">{copy.MSG.notMarked(unmarked, sentences.length)}</p>}
      <ol>
        {sentences.map((s, i) => (
          <SentenceRow key={i} s={s} missing={props.missing === i} onShow={() => props.onShow(i)} />
        ))}
      </ol>
    </section>
  );
}

// The sentence's text in pieces, each with the tags whose marked words cover it.
function pieces(text: string, tags: Tagged[]): { text: string; tags: string[] }[] {
  const spans = tags.flatMap((t) => (t.span ? [{ ...t.span, tag: t.tag }] : []));
  const cuts = [...new Set([0, text.length, ...spans.flatMap((s) => [s.start, s.end])])].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((from, i) => ({
    text: text.slice(from, cuts[i + 1]),
    tags: spans.filter((s) => s.start <= from && cuts[i + 1] <= s.end).map((s) => s.tag),
  }));
}

function SentenceRow(props: { s: ScoredSentence; missing: boolean; onShow: () => void }) {
  const { s, onShow } = props;
  const tags = tagged(s);
  return (
    <li>
      <p className="text">
        {s.part === "headline" && <span className="part">{copy.LIST.headline}</span>}
        {pieces(s.text, tags).map((p, i) =>
          p.tags.length ? (
            <mark key={i} className={p.tags.map((t) => `cfl-${t}`).join(" ")}>
              {p.text}
            </mark>
          ) : (
            p.text
          ),
        )}
      </p>
      <ul className="tags" aria-label="Tags">
        {tags.map((t) => (
          <li key={t.tag} className="tag">
            {t.title}
          </li>
        ))}
      </ul>
      <button type="button" onClick={onShow}>
        {copy.LIST.show}
      </button>
      {props.missing && <p role="status">{copy.MSG.notOnPage}</p>}
      <details>
        <summary>{copy.LIST.means}</summary>
        {tags.map((t) => (
          <div className="means" key={t.tag}>
            <p className="tag-h">{t.title}</p>
            {t.tag !== "quoted" && t.phrase && <p>{copy.markedWords(t.phrase)}</p>}
            <p>{t.body}</p>
          </div>
        ))}
      </details>
      {s.suggestions.length > 0 && (
        <details>
          <summary>{copy.LIST.clearer}</summary>
          <p className="muted">{copy.LIST.suggestion}</p>
          {s.suggestions.map((g, j) => (
            <div className="sugg" key={j}>
              <p>
                {g.point}: {g.note}
              </p>
              {g.rewrite && <p>{g.rewrite}</p>}
            </div>
          ))}
        </details>
      )}
    </li>
  );
}

function Researcher({ labeled, version }: { labeled: Report; version: string }) {
  const { summary, sentences } = labeled;
  const toronto = copy.torontoLine(summary.reference);
  const acc = copy.accuracyLines(accuracy);
  return (
    <details className="researcher">
      <summary>{copy.RESEARCHER}</summary>
      {summary.body.n > 0 && (
        <>
          <p>{copy.studyDirection(summary.body)}</p>
          {toronto && <p>{toronto}</p>}
        </>
      )}
      <p>{copy.POOLED}</p>
      {acc ? (
        <>
          <p>{acc.intro}</p>
          <ul>
            {acc.groups.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <p>{acc.weighted}</p>
          <p>{acc.misses}</p>
        </>
      ) : (
        <p>{copy.ACCURACY_PENDING}</p>
      )}
      <ul>
        {copy.LIMITS.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <ol className="codes">
        {sentences.map((s, i) => (
          <li key={i}>
            <p className="muted">{s.text}</p>
            <dl>
              {Object.entries(s.labels).map(([name, [value, evidence]]) => (
                <div key={name}>
                  <dt>
                    {name}: {value}
                  </dt>
                  <dd>{evidence}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ol>
      <p>
        <a href={copy.CODEBOOK.url(version)} target="_blank" rel="noreferrer">
          {copy.CODEBOOK.text}
        </a>
      </p>
    </details>
  );
}

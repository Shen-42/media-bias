// Runs the project's rule labeler (nlp/score.py) in Pyodide with spaCy's small English
// model (D-105). Everything loads from the extension's own files; nothing is fetched from
// the network and page text never leaves the browser.
import type { loadPyodide as LoadPyodide } from "pyodide";
import type { PageText } from "./pageText";
import { type FromWorker, type ToWorker, errorName } from "./labeler";

const base = new URL("/", self.location.href).href;

const PY_INIT = `
import json, sys
sys.path.insert(0, "/app")
import spacy
from nlp.score import score_page

NLP = spacy.load("en_core_web_sm")

def score(title, text):
    # same limits as the old scoring server: 500 characters of headline, 200,000 of text
    # English only: the popup checks the page's language before it calls this
    return json.dumps(score_page(NLP, NLP, title[:500], text[:200_000]))
`;

async function start() {
  const { loadPyodide } = (await import(/* @vite-ignore */ `${base}pyodide/pyodide.mjs`)) as {
    loadPyodide: typeof LoadPyodide;
  };
  const py = await loadPyodide({
    indexURL: `${base}pyodide/`,
    lockFileURL: `${base}pyodide/pyodide-lock.json`,
  });
  await py.loadPackage(["spacy", "en-core-web-sm"], { messageCallback: () => {} });
  const files: string[] = await (await fetch(`${base}py/files.json`)).json();
  for (const f of files) {
    py.FS.mkdirTree(`/app/${f.split("/").slice(0, -1).join("/")}`);
    py.FS.writeFile(`/app/${f}`, new Uint8Array(await (await fetch(`${base}py/${f}`)).arrayBuffer()));
  }
  await py.runPythonAsync(PY_INIT);
  const score = py.globals.get("score");
  return (page: PageText): string => score(page.title, page.text);
}

// A failure leaves the worker as a step and an error class name only: the message can hold
// page text (a Python traceback quotes the sentence it failed on).
const ready = start();
ready.then(
  () => postMessage({ type: "ready" } satisfies FromWorker),
  (e) => postMessage({ type: "failed", name: errorName(e) } satisfies FromWorker),
);

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const { id, page } = e.data;
  let score: Awaited<typeof ready>;
  try {
    score = await ready;
  } catch (err) {
    postMessage({ type: "result", id, error: { step: "loading the labeler", name: errorName(err) } } satisfies FromWorker);
    return;
  }
  try {
    postMessage({ type: "result", id, labeled: JSON.parse(score(page)) } satisfies FromWorker);
  } catch (err) {
    postMessage({ type: "result", id, error: { step: "labeling", name: errorName(err) } } satisfies FromWorker);
  }
};

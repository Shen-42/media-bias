import { expect, it } from "vitest";
import { type FromWorker, LabelerError, type ToWorker, UnsupportedLanguage, createLabeler, errorName } from "./labeler";

function fakeWorker() {
  const sent: ToWorker[] = [];
  const w = {
    onmessage: null as ((e: MessageEvent<FromWorker>) => void) | null,
    postMessage: (m: ToWorker) => sent.push(m),
    reply: (m: FromWorker) => w.onmessage?.({ data: m } as MessageEvent<FromWorker>),
    sent,
  };
  return w;
}

const page = { title: "Cyclist struck", text: "A cyclist was struck.", lang: "en", kind: "html" as const };

it("sends the page to the worker and resolves with its sentences and summary", async () => {
  const w = fakeWorker();
  const p = createLabeler(w).score(page);
  w.reply({ type: "ready" });
  expect(w.sent).toEqual([{ id: 0, page }]);
  const labeled = { sentences: [{ text: "x" }], summary: { quoted: 0 } } as never;
  w.reply({ type: "result", id: 0, labeled });
  expect(await p).toEqual(labeled);
});

it("keeps the page's text to itself until the labeler is ready", () => {
  const w = fakeWorker();
  const labeler = createLabeler(w);
  labeler.score(page);
  expect(w.sent).toEqual([]);
  w.reply({ type: "ready" });
  labeler.score(page);
  expect(w.sent.map((m) => m.id)).toEqual([0, 1]);
});

it("rejects with the step and the error's class name, and nothing else", async () => {
  const w = fakeWorker();
  const p = createLabeler(w).score(page);
  w.reply({ type: "result", id: 0, error: { step: "labeling", name: "PythonError" } });
  const e = await p.catch((x) => x);
  expect(e).toBeInstanceOf(LabelerError);
  expect([e.step, e.errorName]).toEqual(["labeling", "PythonError"]);
});

it("rejects pending and later requests when the labeler fails to start", async () => {
  const w = fakeWorker();
  const labeler = createLabeler(w);
  const p = labeler.score(page);
  w.reply({ type: "failed", name: "CompileError" });
  const e = await p.catch((x) => x);
  expect([e.step, e.errorName]).toEqual(["loading the labeler", "CompileError"]);
  await expect(labeler.score(page)).rejects.toBeInstanceOf(LabelerError);
});

it("reports each page when it is sent, and again when it has a result or an error", async () => {
  const w = fakeWorker();
  const log: string[] = [];
  const labeler = createLabeler(w, () => {
    log.push("sent");
    return () => log.push("answered");
  });
  const first = labeler.score(page);
  expect(log).toEqual([]);
  w.reply({ type: "ready" });
  expect(log).toEqual(["sent"]);
  w.reply({ type: "result", id: 0, labeled: { page: "none", sentences: [], summary: null } });
  await first;
  expect(log).toEqual(["sent", "answered"]);
  const second = labeler.score(page);
  w.reply({ type: "result", id: 1, error: { step: "labeling", name: "PythonError" } });
  await second.catch(() => {});
  expect(log).toEqual(["sent", "answered", "sent", "answered"]);
});

it("keeps an error's class name and never its message", () => {
  expect(errorName(new TypeError("https://news.example/story A cyclist was struck"))).toBe("TypeError");
  const odd = new Error("x");
  odd.name = "https://news.example/story";
  expect(errorName(odd)).toBe("Error");
  expect(errorName("A cyclist was struck")).toBe("Error");
});

it("closes its port when stopped", () => {
  const w = { ...fakeWorker(), close: () => void (closed = true) };
  let closed = false;
  createLabeler(w).stop();
  expect(closed).toBe(true);
});

it("refuses non-English pages without calling the worker", async () => {
  const w = fakeWorker();
  const e = await createLabeler(w).score({ ...page, lang: "fr" }).catch((x) => x);
  expect(e).toBeInstanceOf(UnsupportedLanguage);
  expect(e.lang).toBe("fr");
  expect(w.sent).toEqual([]);
});

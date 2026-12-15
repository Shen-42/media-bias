import { expect, it } from "vitest";
import { type FromWorker, LabelerStartError, type ToWorker, UnsupportedLanguage, createLabeler } from "./labeler";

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
  expect(w.sent).toEqual([{ id: 0, page }]);
  const labeled = { sentences: [{ text: "x" }], summary: { quoted: 0 } } as never;
  w.reply({ type: "result", id: 0, labeled });
  expect(await p).toEqual(labeled);
});

it("rejects with the worker's error", async () => {
  const w = fakeWorker();
  const p = createLabeler(w).score(page);
  w.reply({ type: "result", id: 0, error: "boom" });
  await expect(p).rejects.toThrow("boom");
});

it("rejects pending and later requests when the labeler fails to start", async () => {
  const w = fakeWorker();
  const labeler = createLabeler(w);
  const p = labeler.score(page);
  w.reply({ type: "failed", error: "no wasm" });
  await expect(p).rejects.toThrow(/did not start \(no wasm\)/);
  await expect(labeler.score(page)).rejects.toThrow(/did not start/);
  await expect(labeler.score(page)).rejects.toBeInstanceOf(LabelerStartError);
});

it("refuses non-English pages without calling the worker", async () => {
  const w = fakeWorker();
  await expect(createLabeler(w).score({ ...page, lang: "fr" })).rejects.toThrow(UnsupportedLanguage);
  expect(w.sent).toEqual([]);
});

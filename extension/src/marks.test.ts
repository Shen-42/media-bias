import { expect, it } from "vitest";
import { TAGS, explanation } from "./copy";
import type { Report, ScoredSentence } from "./labeler";
import { clearer, marksFor, pageSentences, tagged, tagsFor } from "./marks";
import fixture from "./popup/fixture.json";

// fixture.json is the labeler's own output (tests/test_score_summary.py)
const { sentences } = fixture as unknown as Report;
const by = (start: string) => sentences.find((s) => s.text.startsWith(start))!;
const words = (s: ScoredSentence) => marksFor(s).map((m) => [m.tag, s.text.slice(m.start, m.end)]);

it.each([
  ["A driver struck", [["driver", "A driver"]]],
  ["A cyclist was struck near", [["no_agent", "was struck"]]],
  ["A cyclist was struck by a white", [["driver_as_vehicle", "a white pickup truck"]]],
  ["It struck", [["other_agent", "It"]]],
  ["A man struck", [["person_not_driver", "A man"]]],
  ["A cyclist collided", [["vru_as_actor", "A cyclist"]]],
  ["A cyclist was killed in an accident", [["no_agent", "accident"], ["accident_term", "accident"]]],
  ["Something hit", [["unclear", "hit"]]],
  ["Cyclist struck by streetcar", [["driver_as_vehicle", "streetcar"]]],
])("marks the words each tag rests on: %s", (start, expected) => {
  expect(words(by(start))).toEqual(expected);
});

it("gives a quoted sentence only its own tag, on the whole sentence", () => {
  const s = by("“A cyclist was hit,”");
  expect(tagsFor(s)).toEqual(["quoted"]);
  const [m] = marksFor(s);
  expect([m.start, m.end]).toEqual([0, s.text.length]);
});

it("gives an unclear sentence no row tag", () => {
  expect(tagsFor(by("Something hit"))).toEqual(["unclear"]);
});

it("keeps the accident tag on a quoted or unclear sentence", () => {
  const s = by("Something hit");
  const withAccident = { ...s, patterns: { ...s.patterns, accident_term: true } };
  expect(tagsFor(withAccident)).toEqual(["unclear", "accident_term"]);
  expect(tagsFor({ ...withAccident, quoted: true })).toEqual(["quoted", "accident_term"]);
});

it("tags a driver only when the sentence is not among those that show none", () => {
  const s = by("A driver struck");
  expect(tagsFor(s)).toEqual(["driver"]);
  // a driver hitter in a sentence that also shows the cyclist acting is counted, so no driver tag
  const both = { ...s, patterns: { ...s.patterns, driver_not_agent: true, vru_as_actor: true } };
  expect(tagsFor(both)).toEqual(["vru_as_actor"]);
});

it("gives each mark its tag's text and the explanation with the marked words", () => {
  const [m] = marksFor(by("A man struck"));
  expect(m.title).toBe(TAGS.person_not_driver);
  expect(m.body).toBe(explanation("person_not_driver", "A man"));
});

it("gives a mark its sentence's rewritten wordings, and nothing for a note without one", () => {
  expect(marksFor(by("A cyclist was struck by a white"))[0].clearer).toEqual(["The driver of a white pickup truck on Bloor struck a cyclist."]);
  // one suggestion with a note only, one with a rewrite
  expect(clearer(by("A cyclist was killed in an accident"))).toEqual(["A cyclist was killed in a crash with a truck on Bloor."]);
  expect(clearer(by("Cyclist struck by streetcar"))).toEqual([]);
  expect(clearer(by("A driver struck"))).toEqual([]);
});

it("still explains a tag whose words the rules could not point at", () => {
  const s = { ...by("A man struck"), spans: [] };
  expect(marksFor(s)).toEqual([]);
  expect(tagged(s).map((t) => [t.tag, t.phrase])).toEqual([["person_not_driver", ""]]);
});

it("sends every sentence to the page with its place in the list", () => {
  const sent = pageSentences(sentences);
  expect(sent.map((s) => s.index)).toEqual(sentences.map((_, i) => i));
  expect(sent[0].part).toBe("headline");
});

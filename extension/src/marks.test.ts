import { expect, it } from "vitest";
import { TAGS, explanation } from "./copy";
import type { Report, ScoredSentence } from "./labeler";
import { advice, clearer, marksFor, pageSentences, tagged, tagsFor } from "./marks";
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
  expect(marksFor(by("A cyclist was struck by a white"))[0].clearer).toEqual(["The driver of a white pickup truck struck a cyclist on Bloor."]);
  expect(clearer(by("Cyclist struck by streetcar"))).toEqual([]);
  expect(clearer(by("A driver struck"))).toEqual([]);
});

it("shows a wording once when two suggestions give the same one", () => {
  // what nlp/rewrite.py returns for "The accident happened when a truck struck a cyclist."
  const rewrite = "The crash happened when the driver of a truck struck a cyclist.";
  const [first] = by("A cyclist was struck by a white").suggestions;
  const s = { ...by("A cyclist was struck by a white"), suggestions: [{ ...first, rewrite }, { ...first, rewrite }] };
  expect(clearer(s)).toEqual([rewrite]);
});

// The study's rewrite of "A cyclist was struck near Spadina Avenue" is "A driver struck a
// cyclist…". The sentence never mentions a driver, so the tool would be adding a fact.
it("shows advice and no rewritten sentence when a sentence names no one and nothing as hitting", () => {
  const s = by("A cyclist was struck near");
  expect(s.suggestions[0].rewrite).toMatch(/^A driver struck/); // what the study's code offers
  expect(clearer(s)).toEqual([]);
  expect(advice(s)).toBe("Say who or what hit the cyclist, if it's known.");
  expect(marksFor(s)[0]).toMatchObject({ clearer: [], advice: "Say who or what hit the cyclist, if it's known." });
  // also when the only rewrite changes the word "accident": no rewritten sentence at all
  const accident = by("A cyclist was killed in an accident");
  expect(clearer(accident)).toEqual([]);
  expect(advice(accident)).toBe("Say who or what hit the cyclist, if it's known.");
});

it("words the advice for who was hit: cyclist, pedestrian, or person", () => {
  const s = by("A cyclist was struck near");
  const said = (text: string) => advice({ ...s, text });
  expect(said("A pedestrian was struck near Spadina Avenue.")).toBe("Say who or what hit the pedestrian, if it's known.");
  expect(said("Two pedestrians were struck near Spadina Avenue.")).toBe("Say who or what hit the pedestrians, if it's known.");
  expect(said("Two cyclists were struck near Spadina Avenue.")).toBe("Say who or what hit the cyclists, if it's known.");
  expect(said("A man was struck while crossing Spadina Avenue.")).toBe("Say who or what hit the person, if it's known.");
  expect(said("A cyclist and a pedestrian were struck.")).toBe("Say who or what hit the person, if it's known.");
});

it("gives no advice where the sentence names who or what did the hitting", () => {
  for (const start of ["A cyclist was struck by a white", "A driver struck", "It struck", "A man struck", "A cyclist collided", "Something hit", "“A cyclist was hit,”"]) {
    expect(advice(by(start)), start).toBeNull();
  }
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

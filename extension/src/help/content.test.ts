import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, expect, it } from "vitest";
import { HELP_URL } from "../browser";
import { type Accuracy, TAGS } from "../copy";
import { SUMMARY, render, sections } from "./content";
import { PAPERS } from "./studies";

const pending: Accuracy = { pending: true };
const g = (f: number, n: number) => ({ n, false: f, lo: 0.01, hi: 0.2, all_checked: false });
const measured: Accuracy = {
  total: 321,
  toronto: 70,
  groups: {
    no_agent: g(6, 60),
    driver_as_vehicle: g(3, 60),
    other_agent: g(2, 60),
    person_not_driver: g(1, 60),
    vru_as_actor: g(3, 60),
    driver: g(3, 60),
  },
  weighted: { pct: 4, lo: 2, hi: 7 },
  weighted_with_misses: { pct: 9, lo: 6, hi: 13 },
  headline: { headlines: 60, n: 61, false: 3, lo: 0.017, hi: 0.135 },
};
const reference = { driver_not_agent: 0.9, driver_not_agent_people: 0.8 };
const show = (a: Accuracy, ref: typeof reference | object = reference) => render(root(), a, ref, "9.9.9");

beforeEach(() => {
  document.body.innerHTML = '<main id="root"></main>';
});
const root = () => document.getElementById("root")!;

it("is titled About, as the popup's button is", () => {
  show(pending);
  expect(root().querySelector("h1")?.textContent).toBe("About");
  expect(readFileSync(join(__dirname, "index.html"), "utf8")).toContain("<title>About: Crash Framing Labels</title>");
});

it("opens with a three-sentence summary that says what it counts, that it is not about fault and that it can be wrong", () => {
  show(measured);
  const first = root().querySelector("h1")!.nextElementSibling!;
  expect(first.tagName).toBe("P");
  expect(first.textContent).toBe(SUMMARY);
  expect(SUMMARY.match(/[^.]+\./g)).toHaveLength(3);
  expect(SUMMARY).toContain("It counts wording and doesn't say who was at fault. It can make mistakes.");
  // readable without opening a section
  expect(first.closest("details")).toBeNull();
});

it("keeps the rest in collapsed sections, in order", () => {
  show(measured);
  const all = [...root().querySelectorAll("details")];
  expect(all.every((d) => !d.open)).toBe(true);
  expect([...root().children].slice(2).every((c) => c.tagName === "DETAILS")).toBe(true);
  expect(all.map((d) => [d.id, d.querySelector("summary > h2")?.textContent])).toEqual([
    ["counts", "What it does"],
    ["pointer", "Highlights need a mouse or touch"],
    ["not-told", "What it doesn't tell you"],
    ["studies", "What the experiments found"],
    ["toronto", "How Toronto news compares"],
    ["accuracy", "How often the tool is wrong"],
    ["limits", "Limits"],
    ["privacy", "Privacy"],
    ["codebook", "The rules"],
  ]);
  // headings in order: one h1, then h2 only
  expect(root().querySelectorAll("h1, h3, h4")).toHaveLength(1);
});

it("uses the popup's tags", () => {
  show(measured);
  const text = document.getElementById("counts")!.textContent!;
  // the "accident" tag is described in words: its own text holds quotation marks
  for (const [name, tag] of Object.entries(TAGS)) if (name !== "accident_term") expect(text).toContain(tag);
  expect(text).toContain("The tool also tags sentences that use the word “accident”.");
  expect(text).toContain("the headline included");
});

it("gives the Toronto comparison from the table it is handed, and says it covers article text only", () => {
  show(measured);
  const text = document.getElementById("toronto")!.textContent!;
  expect(text).toContain("10% of crash sentences in article text showed a driver doing the hitting.");
  expect(text).toContain("it's 20%.");
  expect(text).toContain("This comparison covers article text only.");
  // no table, no section
  document.body.innerHTML = '<main id="root"></main>';
  show(measured, {});
  expect(document.getElementById("toronto")).toBeNull();
});

it("links only to the two papers and the codebook of this version", () => {
  show(measured);
  expect([...root().querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
    ...PAPERS,
    "https://github.com/Shen-42/media-bias/blob/v9.9.9/codebook.md",
  ]);
  expect(root().querySelector("#codebook a")!.textContent).toBe("Codebook (opens GitHub)");
  expect(root().querySelectorAll("script, img, iframe, link")).toHaveLength(0);
});

it("is the page the build bundles", () => {
  expect(readFileSync(join(__dirname, "..", "..", "vite.config.ts"), "utf8")).toContain(`"${HELP_URL}"`);
});

it("says the accuracy figures are not measured while the file is a placeholder", () => {
  show(pending);
  const text = document.getElementById("accuracy")!.textContent;
  expect(text).toContain("Accuracy figures are not measured yet.");
  expect(text).not.toContain("we checked");
});

it("labels the measured figures article text only, and gives the headline figure separately", () => {
  show(measured);
  const section = document.getElementById("accuracy")!;
  expect(section.textContent).toContain("Article text only: we checked 321 sentences from crash stories by CityNews, CTV and Global, 70 of them about Toronto. An LLM annotator, not a human, judged each one.");
  expect(section.querySelectorAll("li")).toHaveLength(6);
  expect(section.textContent).toContain(
    "Across all statements in article text: 4% were false (2–7%). Counting every miss in “We didn't find anyone shown hitting” as false: 9% (6–13%).",
  );
  const last = section.querySelector("p:last-of-type")!.textContent!;
  expect(last).toMatch(/^Headlines, checked separately: of 61 tags on 60 headlines drawn at random, 3 were false \(5%, 95% interval 2–14%\)\./);
});

it("has the limits and privacy that left the popup", () => {
  show(measured);
  expect(document.getElementById("limits")!.textContent).toContain("This tool reads English only.");
  expect(document.getElementById("limits")!.textContent).toContain("Police and newsroom wording are counted together.");
  expect(document.getElementById("privacy")!.textContent).toContain("The page's text is never sent anywhere.");
  expect(document.getElementById("studies")!.textContent).toContain("Two experiments");
});

it("never says victim-blaming, hides or bias, and gives no score", () => {
  const text = sections(measured, reference, "9.9.9")
    .flatMap((s) => [s.title, ...s.blocks.flat().map((b) => (typeof b === "string" ? b : b.text))])
    .join("\n");
  expect(text).not.toMatch(/\b(victim-blaming|hides|bias|biased)\b/i);
  expect(text).toContain("It gives no score or grade.");
});

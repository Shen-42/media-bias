// Builds the extension's rules page content (public/rules/content.json) from the repo's
// codebook and the parser accuracy report, so the page always matches the labeler it ships
// with. Bundled, not linked, so the extension makes no network requests (PRIVACY.md).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const EXT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = join(EXT, "..");
const OUT = join(EXT, "public", "rules", "content.json");

// codebook sections shown, by label name (the anchor ids the popup and cards link to)
const LABELS = ["crash_sentence", "voice", "driver_reference", "focus", "vru_as_actor", "accident_term", "driver_not_agent"];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (s) =>
  esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

// Enough Markdown for the codebook: paragraphs, bullet lists, pipe tables, bold, code.
export function markdown(md) {
  const out = [];
  const lines = md.split("\n");
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
    } else if (line.startsWith("|")) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith("|")) rows.push(lines[i++]);
      const cells = (r) => r.slice(1, -1).split("|").map((c) => inline(c.trim()));
      const [head, , ...body] = rows;
      out.push(
        `<table><thead><tr>${cells(head).map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>` +
          body.map((r) => `<tr>${cells(r).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("") +
          "</tbody></table>",
      );
    } else if (line.startsWith("- ")) {
      const items = [];
      while (i < lines.length && lines[i].startsWith("- ")) items.push(`<li>${inline(lines[i++].slice(2))}</li>`);
      out.push(`<ul>${items.join("")}</ul>`);
    } else {
      const para = [];
      while (i < lines.length && lines[i].trim() && !lines[i].startsWith("|") && !lines[i].startsWith("- ")) {
        para.push(lines[i++]);
      }
      out.push(`<p>${inline(para.join(" "))}</p>`);
    }
  }
  return out.join("\n");
}

export function codebookSections(codebook) {
  const parts = codebook.split(/^### /m).slice(1);
  const sections = [];
  for (const part of parts) {
    const [heading, ...rest] = part.split("\n");
    const id = heading.match(/`([a-z_]+)`/)?.[1];
    if (!LABELS.includes(id)) continue;
    // stop at the next level-2 heading (## ...) if one follows inside this chunk
    const body = rest.join("\n").split(/^## /m)[0];
    sections.push({ id, title: heading.replace(/`/g, "").trim(), html: markdown(body) });
  }
  return sections.sort((a, b) => LABELS.indexOf(a.id) - LABELS.indexOf(b.id));
}

function accuracy(csv) {
  const [head, ...rows] = csv.trim().split("\n").map((r) => r.split(","));
  const col = (name) => head.indexOf(name);
  const keep = rows.filter((r) => r[col("split")] === "test" && r[col("parser")] === "extension");
  const fmt = (r) => `${r[col("label")]} ${r[col("metric")]}`;
  const table =
    "<table><thead><tr><th>Label</th><th>Value</th><th>Sentences</th></tr></thead><tbody>" +
    keep
      .filter((r) => ["precision", "recall", "accuracy"].includes(r[col("metric")]))
      .map((r) => `<tr><td>${esc(fmt(r))}</td><td>${Number(r[col("value")]).toFixed(2)}</td><td>${r[col("n")]}</td></tr>`)
      .join("") +
    "</tbody></table>";
  return {
    id: "accuracy",
    title: "Labeler accuracy",
    html:
      "<p>The extension parses with spaCy's small English model. These are its scores on the random rows of the " +
      "project's crash test set (<code>eval/reports/extension_parser.csv</code>). <code>is_crash</code> is whether a " +
      "sentence is found as a crash sentence; the other rows are label accuracy on sentences both the annotator and " +
      "the labeler call crash sentences.</p>" +
      table +
      "<p><strong>The test labels came from an LLM annotator</strong> (a Claude subagent given only the codebook and " +
      "the sentences), not a human. These figures measure agreement with that reading of the codebook, not with " +
      "expert human judgment, and two LLM readings may share blind spots.</p>",
  };
}

const intro = {
  id: "about",
  title: "What the extension shows",
  html: markdown(
    [
      "The extension finds the sentences on a page that describe a crash involving a pedestrian or cyclist, and labels how each is worded with the project's rules. Every label comes with the rule evidence that produced it.",
      "",
      "The popup counts crash sentences that do not present a driver as the one who acted: sentences that name no one as acting, name the vehicle instead of the driver, or present the pedestrian or cyclist as the actor. \"Accident\" is counted separately. Body and headline are counted separately, and quoted sentences are not counted because they are the source's words.",
      "",
      "There is no score or grade. Published studies report each of these patterns separately, and none gives a weight for combining them. Each count is shown next to the rate in Toronto initial crash reports, so you can see whether an article is typical.",
      "",
      "A rate and its 95% interval are shown only when there are at least three sentences. With fewer, the interval would cover most of the scale.",
      "",
      "The extension cannot tell wording copied from a police news release from the newsroom's own words, so it counts them together. The project's published tables report them separately.",
    ].join("\n"),
  ),
};

const sections = [
  intro,
  ...codebookSections(readFileSync(join(REPO, "codebook.md"), "utf8")),
  accuracy(readFileSync(join(REPO, "eval", "reports", "extension_parser.csv"), "utf8")),
];
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(sections));
console.log(`rules page: ${sections.length} sections`);

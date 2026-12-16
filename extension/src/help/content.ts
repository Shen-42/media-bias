import { ACCURACY_PENDING, ACCURACY_SOURCE, type Accuracy, HELP, TAGS, accuracyLines } from "../copy";
import { STUDIES } from "./studies";

// The help page's text (docs/designs/extension-newcomer.md, Appendix A). Reader-facing
// copy, written apart from the codebook. A block is a paragraph or a list; a list item can
// end with a link to a paper.
export type Item = string | { text: string; link: string };
export type Block = string | Item[];
export interface Section {
  id?: string;
  title: string;
  blocks: Block[];
}

function accuracy(a: Accuracy): Block[] {
  const lines = accuracyLines(a);
  if (!lines) return [ACCURACY_PENDING];
  const w = a.pending ? null : a.weighted;
  const v = a.pending ? null : a.weighted_with_misses;
  return [
    `We checked ${a.pending ? "" : ACCURACY_SOURCE(a.total, a.toronto)}. An LLM annotator, not a human, judged each one.`,
    lines.groups,
    `Across all statements: ${w?.pct}% were false (${w?.lo}–${w?.hi}%). Counting every miss in “${TAGS.no_agent}” as false: ${v?.pct}% (${v?.lo}–${v?.hi}%).`,
  ];
}

export function sections(a: Accuracy): Section[] {
  return [
    {
      title: HELP,
      blocks: [
        "This tool reads the news article you are on and looks at the sentences that describe a crash involving someone walking or cycling. It reports how those sentences are worded. It gives no score or grade.",
      ],
    },
    {
      id: "counts",
      title: "What it counts",
      blocks: [
        "A crash sentence can show who or what did the hitting, or leave it out. The tool sorts each crash sentence in the article text into one or more of these. Sentences inside quotation marks, and sentences it can't sort, are left out.",
        [
          `${TAGS.driver}: “A driver struck a cyclist.”`,
          `${TAGS.driver_as_vehicle}: “A cyclist was struck by a pickup truck.”`,
          `${TAGS.other_agent}: “It struck the cyclist.”`,
          `${TAGS.person_not_driver}: “A man struck the cyclist with his car.”`,
          `${TAGS.vru_as_actor}: “A cyclist collided with a car.”`,
          `${TAGS.no_agent}: “A cyclist was struck on Bloor Street.”`,
        ],
        "The first line of the result says how many crash sentences show a driver doing the hitting. The headline is reported on its own line. The tool also notes sentences that use the word “accident”.",
        "These examples are made up.",
      ],
    },
    {
      id: "pointer",
      title: "Highlights need a mouse or touch",
      blocks: [
        "The tool marks words in the article. Clicking or tapping marked words opens a short explanation. Marked words can't be reached with the keyboard or announced by a screen reader. Everything they show is also in the sentence list in the tool's window, which works with both.",
      ],
    },
    {
      id: "not-told",
      title: "What it doesn't tell you",
      blocks: [
        [
          "Who was at fault. Wording is not evidence about the crash.",
          "Whether the reporter or the outlet meant anything by the wording. Many crash reports repeat a police release.",
          "Whether this article changed what you think.",
        ],
      ],
    },
    { id: "studies", title: "What the studies found", blocks: STUDIES },
    {
      id: "accuracy",
      title: "How often the tool is wrong",
      blocks: [
        "The tool uses a small language model so that it fits in your browser. It makes mistakes. One known mistake is missing a driver or vehicle that the sentence does name.",
        ...accuracy(a),
        "Other limits: the tool reads English only. Its rules were tuned on Toronto news. It reads the first 200,000 characters of a page. A car named by its make (“a Honda Civic”) is counted as “something other than a person”.",
      ],
    },
    {
      id: "privacy",
      title: "Privacy",
      blocks: [
        "The tool runs in your browser. It reads the page only when you click its button. The page's text is never sent anywhere. The result is kept in memory until you leave the page or close the tab. Labeling stops if you close the tool's window.",
      ],
    },
  ];
}

// Builds the page with DOM calls only: no HTML is parsed from a string.
export function render(root: HTMLElement, a: Accuracy): void {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "") => {
    const e = document.createElement(tag);
    e.textContent = text;
    return e;
  };
  sections(a).forEach((s, i) => {
    const section = el("section");
    if (s.id) section.id = s.id;
    section.append(el(i === 0 ? "h1" : "h2", s.title));
    for (const block of s.blocks) {
      if (typeof block === "string") {
        section.append(el("p", block));
        continue;
      }
      const list = el("ul");
      for (const item of block) {
        const li = el("li", typeof item === "string" ? item : `${item.text} `);
        if (typeof item !== "string") {
          const link = el("a", item.link);
          link.href = item.link;
          link.rel = "noreferrer";
          li.append(link);
        }
        list.append(li);
      }
      section.append(list);
    }
    root.append(section);
  });
}

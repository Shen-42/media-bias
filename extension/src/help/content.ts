import {
  ABOUT,
  ACCURACY_PENDING,
  ACCURACY_SOURCE,
  type Accuracy,
  CODEBOOK,
  LIMITS,
  POOLED,
  TAGS,
  TORONTO_SCOPE,
  groupLines,
  headlineLine,
  torontoLine,
} from "../copy";
import type { Pattern } from "../labeler";
import { STUDIES } from "./studies";

// The About page's text. Reader-facing copy, written apart from the codebook. A block is a
// paragraph or a list; a list item can end with a link.
export type Item = string | { text: string; link: string };
export type Block = string | Item[];
export interface Section {
  id: string;
  title: string;
  blocks: Block[];
}

// What the tool is, and its two main limits, readable without opening a section.
export const SUMMARY =
  "This tool counts how many crash sentences in a news story show a driver doing the hitting. It counts wording and doesn't say who was at fault. It can make mistakes.";

function accuracy(a: Accuracy): Block[] {
  if (a.pending) return [ACCURACY_PENDING];
  const w = a.weighted;
  const v = a.weighted_with_misses;
  return [
    `Article text only: we checked ${ACCURACY_SOURCE(a.total, a.toronto)}. An LLM annotator, not a human, judged each one.`,
    groupLines(a),
    `Across all statements in article text: ${w.pct}% were false (${w.lo}–${w.hi}%). Counting every miss in “${TAGS.no_agent}” as false: ${v.pct}% (${v.lo}–${v.hi}%).`,
    ...(a.headline ? [headlineLine(a.headline)] : []),
  ];
}

export function sections(a: Accuracy, reference: Partial<Record<Pattern, number>>, version: string): Section[] {
  const toronto = torontoLine(reference);
  return [
    {
      id: "counts",
      title: "What it does",
      blocks: [
        "The tool reads the news article you are on when you click its button, and looks at the sentences that describe a crash involving someone walking or cycling. It reports how those sentences are worded. It gives no score or grade.",
        "A crash sentence can show who or what did the hitting, or leave it out. The tool gives each crash sentence, the headline included, one or more of these tags:",
        [
          `${TAGS.driver}: “A driver struck a cyclist.”`,
          `${TAGS.driver_as_vehicle}: “A cyclist was struck by a pickup truck.”`,
          `${TAGS.other_agent}: “It struck the cyclist.”`,
          `${TAGS.person_not_driver}: “A man struck the cyclist with his car.”`,
          `${TAGS.vru_as_actor}: “A cyclist collided with a car.”`,
          `${TAGS.no_agent}: “A cyclist was struck on Bloor Street.”`,
        ],
        `The first line of the result says how many crash sentences show a driver doing the hitting. Sentences inside quotation marks (“${TAGS.quoted}”) and sentences the tool can't sort (“${TAGS.unclear}”) are not counted. The tool also tags sentences that use the word “accident”.`,
        "A suggested wording, where one is shown, is based on the Road Collision Reporting Guidelines. It is a suggestion, not a measured result.",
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
    { id: "studies", title: "What the experiments found", blocks: STUDIES },
    ...(toronto ? [{ id: "toronto", title: "How Toronto news compares", blocks: [toronto, TORONTO_SCOPE] }] : []),
    {
      id: "accuracy",
      title: "How often the tool is wrong",
      blocks: [
        "The tool uses a small language model so that it fits in your browser. It makes mistakes. One known mistake is missing a driver or vehicle that the sentence does name.",
        ...accuracy(a),
      ],
    },
    { id: "limits", title: "Limits", blocks: [[...LIMITS, POOLED]] },
    {
      id: "privacy",
      title: "Privacy",
      blocks: [
        "The tool runs in your browser. It reads the page only when you click its button. The page's text is never sent anywhere. The result is kept in memory until you leave the page or close the tab. If you close the tool's window during labeling, labeling stops and the tool unloads. Otherwise it stays loaded for 10 minutes after you last use it, so the next page is faster.",
      ],
    },
    {
      id: "codebook",
      title: "The rules",
      blocks: ["The rules the tool applies are written in the project's codebook.", [{ text: CODEBOOK.text, link: CODEBOOK.url(version) }]],
    },
  ];
}

// Builds the page with DOM calls only: no HTML is parsed from a string. The summary is
// always visible; every section is a closed <details> whose <summary> holds its heading.
export function render(root: HTMLElement, a: Accuracy, reference: Partial<Record<Pattern, number>>, version: string): void {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "") => {
    const e = document.createElement(tag);
    e.textContent = text;
    return e;
  };
  root.append(el("h1", ABOUT), el("p", SUMMARY));
  for (const s of sections(a, reference, version)) {
    const section = el("details");
    section.id = s.id;
    const summary = el("summary");
    summary.append(el("h2", s.title));
    section.append(summary);
    for (const block of s.blocks) {
      if (typeof block === "string") {
        section.append(el("p", block));
        continue;
      }
      const list = el("ul");
      for (const item of block) {
        // a link with its own words is the item; a paper's address follows its sentence
        const li = el("li", typeof item === "string" ? item : item.text.startsWith("Codebook") ? "" : `${item.text} `);
        if (typeof item !== "string") {
          const link = el("a", li.textContent ? item.link : item.text);
          link.href = item.link;
          link.rel = "noreferrer";
          li.append(link);
        }
        list.append(li);
      }
      section.append(list);
    }
    root.append(section);
  }
}

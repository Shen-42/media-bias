import type { Tag } from "./copy";

// One style per tag (docs/designs/extension-newcomer.md, 2e), used for the marks in the
// article and for the same words in the popup's list. Tags differ in the line's style and
// thickness, not only in colour. Each colour is [light mode, dark mode]. The tints are
// faint, so the text on them keeps a contrast of at least 4.5:1 (markStyles.test.ts).
// No colour changes with a count, and none runs from red to green.
interface Style {
  line: string; // text-decoration line and style
  thick: string;
  color: [string, string];
  tint: [string, string] | null;
}

const AMBER: [string, string] = ["#b45309", "#f59e0b"];
const BLUE: [string, string] = ["#1558b0", "#8ab4f8"];
const GREY: [string, string] = ["#5f6368", "#a8adb3"];
const AMBER_TINT: [string, string] = ["rgba(217,119,6,.18)", "rgba(245,158,11,.22)"];
const BLUE_TINT: [string, string] = ["rgba(21,88,176,.14)", "rgba(138,180,248,.2)"];
const GREY_TINT: [string, string] = ["rgba(95,99,104,.14)", "rgba(168,173,179,.2)"];

export const STYLES: Record<Tag, Style> = {
  no_agent: { line: "underline solid", thick: "2px", color: AMBER, tint: AMBER_TINT },
  driver_as_vehicle: { line: "underline dashed", thick: "2px", color: AMBER, tint: AMBER_TINT },
  other_agent: { line: "underline dotted", thick: "3px", color: AMBER, tint: AMBER_TINT },
  person_not_driver: { line: "underline wavy", thick: "1.5px", color: AMBER, tint: AMBER_TINT },
  vru_as_actor: { line: "underline double", thick: "1.5px", color: AMBER, tint: AMBER_TINT },
  driver: { line: "underline overline solid", thick: "1px", color: BLUE, tint: BLUE_TINT },
  accident_term: { line: "underline dashed", thick: "4px", color: AMBER, tint: AMBER_TINT },
  quoted: { line: "underline solid", thick: "1px", color: GREY, tint: null },
  unclear: { line: "underline dotted", thick: "1.5px", color: GREY, tint: GREY_TINT },
};

const TAG_NAMES = Object.keys(STYLES) as Tag[];

function rules(selector: (tag: Tag) => string, mode: 0 | 1): string {
  return TAG_NAMES.map((tag) => {
    const s = STYLES[tag];
    const tint = s.tint ? `background-color: ${s.tint[mode]}; ` : "";
    return `${selector(tag)} { ${tint}text-decoration: ${s.line} ${s.color[mode]} ${s.thick}; }`;
  }).join("\n");
}

// For the article: the CSS Custom Highlight API. The colours follow the page's own
// background, not the system theme: a dark site is dark for every reader. The highlighter
// names a mark `cfl-<tag>` on a light background and `cfl-dark-<tag>` on a dark one.
// `cfl-flash` marks a sentence for a moment after the popup scrolls to it.
export function highlightCss(): string {
  return [
    rules((tag) => `::highlight(cfl-${tag})`, 0),
    "::highlight(cfl-flash) { background-color: rgba(217,119,6,.4); }",
    rules((tag) => `::highlight(cfl-dark-${tag})`, 1),
    "::highlight(cfl-dark-flash) { background-color: rgba(245,158,11,.4); }",
  ].join("\n");
}

// For the popup's list: the same styles on <mark> elements. The popup is the extension's
// own page and follows the system theme, as popup.css does.
export function listCss(): string {
  const selector = (tag: Tag) => `mark.cfl-${tag}`;
  return `${rules(selector, 0)}\n@media (prefers-color-scheme: dark) {\n${rules(selector, 1)}\n}`;
}

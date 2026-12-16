import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { TAGS, type Tag } from "./copy";
import { STYLES, highlightCss, listCss } from "./markStyles";

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as RGB;
function rgba(c: string): { rgb: RGB; a: number } {
  if (c.startsWith("#")) return { rgb: hex(c), a: 1 };
  const [r, g, b, a] = c.match(/[\d.]+/g)!.map(Number);
  return { rgb: [r, g, b], a };
}
const over = (c: string, bg: RGB): RGB => {
  const { rgb, a } = rgba(c);
  return rgb.map((v, i) => a * v + (1 - a) * bg[i]) as RGB;
};
const lum = (c: RGB) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: RGB, b: RGB) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// The popup's own colours, read from its stylesheet: [light, dark].
const css = readFileSync(join(__dirname, "popup", "popup.css"), "utf8");
const vars = (name: string) => [...css.matchAll(new RegExp(`--${name}: (#[0-9a-f]{3,6})`, "g"))].map((m) => hex(full(m[1])));
const full = (h: string) => (h.length === 4 ? `#${[...h.slice(1)].map((c) => c + c).join("")}` : h);
const TAG_NAMES = Object.keys(STYLES) as Tag[];

it("has a style for every tag, and no two tags share a line style and thickness", () => {
  expect(TAG_NAMES.sort()).toEqual((Object.keys(TAGS) as Tag[]).sort());
  const lines = TAG_NAMES.map((t) => `${STYLES[t].line} ${STYLES[t].thick}`);
  expect(new Set(lines).size).toBe(lines.length);
});

it.each([
  ["light", 0],
  ["dark", 1],
] as const)("keeps 4.5:1 for text on every tint and for every line colour: %s", (_mode, i) => {
  const bg = vars("bg")[i];
  const fg = vars("fg")[i];
  const muted = vars("muted")[i];
  expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(muted, bg)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(vars("focus")[i], bg)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(fg, vars("tag")[i])).toBeGreaterThanOrEqual(4.5);
  expect(contrast(fg, vars("warn")[i])).toBeGreaterThanOrEqual(4.5);
  expect(contrast(fg, vars("btn")[i])).toBeGreaterThanOrEqual(4.5);
  expect(contrast(muted, vars("tag")[i])).toBeGreaterThanOrEqual(4.5);
  for (const tag of TAG_NAMES) {
    const s = STYLES[tag];
    const tint = s.tint ? over(s.tint[i], bg) : bg;
    expect(contrast(fg, tint), `${tag} text on tint`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(over(s.color[i], bg), bg), `${tag} line`).toBeGreaterThanOrEqual(4.5);
  }
});

it("writes one rule per tag for a light and for a dark page, and both modes for the list", () => {
  for (const tag of TAG_NAMES) {
    expect(highlightCss().split(`::highlight(cfl-${tag}) {`).length).toBe(2);
    expect(highlightCss().split(`::highlight(cfl-dark-${tag}) {`).length).toBe(2);
    expect(listCss().split(`mark.cfl-${tag} {`).length).toBe(3);
  }
  // ::highlight() does not accept outline
  expect(highlightCss()).not.toMatch(/outline/);
});

it("does not ask the system theme which colours go on the page", () => {
  // the page's own background decides (highlighter.ts); the popup follows the system theme
  expect(highlightCss()).not.toContain("prefers-color-scheme");
  expect(listCss()).toContain("prefers-color-scheme: dark");
});

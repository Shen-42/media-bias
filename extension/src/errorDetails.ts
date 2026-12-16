import { NAME } from "./copy";
import type { Step } from "./labeler";

// The four lines of "Technical details". They are built from the step, the error's class
// name and two version numbers, so no page address and no page text can be in them.
export function errorDetails(name: string, step: Step, version: string, chromeVersion: string): string[] {
  return [
    `Error: ${name}`,
    `Step: ${step}`,
    `${NAME} ${version}, Chrome ${chromeVersion}`,
    "This includes no page address and no page text.",
  ];
}

interface UAData {
  brands?: { brand: string; version: string }[];
}

// Chrome's major version from navigator.userAgentData, or the user-agent string.
export function chromeVersion(nav: { userAgent: string; userAgentData?: UAData } = navigator): string {
  const brand = nav.userAgentData?.brands?.find((b) => /^(Google Chrome|Chromium)$/.test(b.brand));
  if (brand) return brand.version;
  return /Chrom(?:e|ium)\/([\d.]+)/.exec(nav.userAgent)?.[1] ?? "unknown";
}

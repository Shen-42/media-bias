import { expect, it } from "vitest";
import { chromeVersion, errorDetails } from "./errorDetails";

it("gives exactly the four lines", () => {
  expect(errorDetails("PythonError", "labeling", "0.4.0", "131")).toEqual([
    "Error: PythonError",
    "Step: labeling",
    "Crash Framing Labels 0.4.0, Chrome 131",
    "This includes no page address and no page text.",
  ]);
});

it("reads Chrome's version from userAgentData, then from the user-agent string", () => {
  expect(chromeVersion({ userAgent: "", userAgentData: { brands: [{ brand: "Chromium", version: "131" }] } })).toBe("131");
  expect(chromeVersion({ userAgent: "Mozilla/5.0 Chrome/113.0.5672.63 Safari/537.36" })).toBe("113.0.5672.63");
  expect(chromeVersion({ userAgent: "something else" })).toBe("unknown");
});

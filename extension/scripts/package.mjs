// Zips dist/ into media-bias-extension-vX.Y.Z.zip (version from package.json).
// Leaves out Vite's build manifest, which Chrome does not need.
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import pkg from "../package.json" with { type: "json" };
import { check } from "./check-manifest.mjs";

// no path makes a zip without this check
const problems = check("dist");
if (problems.length) {
  for (const p of problems) console.error(`check-manifest: ${p}`);
  process.exit(1);
}

const zip = `media-bias-extension-v${pkg.version}.zip`;
if (existsSync(zip)) rmSync(zip);
execFileSync("zip", ["-qrX", `../${zip}`, ".", "-x", ".vite/*", "*.DS_Store"], { cwd: "dist", stdio: "inherit" });
console.log(zip);

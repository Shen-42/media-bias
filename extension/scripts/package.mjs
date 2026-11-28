// Zips dist/ into media-bias-extension-vX.Y.Z.zip (version from package.json).
// Leaves out Vite's build manifest, which Chrome does not need.
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import pkg from "../package.json" with { type: "json" };

const zip = `media-bias-extension-v${pkg.version}.zip`;
if (existsSync(zip)) rmSync(zip);
execFileSync("zip", ["-qrX", `../${zip}`, ".", "-x", ".vite/*", "*.DS_Store"], { cwd: "dist", stdio: "inherit" });
console.log(zip);

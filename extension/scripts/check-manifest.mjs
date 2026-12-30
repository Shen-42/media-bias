// Checks a built extension folder before it is zipped, so a wrong build is not released.
// Fails if the manifest asks for more than the release may, or if the folder holds the
// test hooks of an E2E build.
//   node scripts/check-manifest.mjs dist
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PERMISSIONS = ["activeTab", "offscreen", "scripting", "storage"];
const MIN_CHROME = "113";
const MARKER = "cfl-e2e-hook";

export function check(dir) {
  const problems = [];
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  if ("host_permissions" in manifest) problems.push("manifest has host_permissions");
  if ("optional_host_permissions" in manifest) problems.push("manifest has optional_host_permissions");
  const got = [...(manifest.permissions ?? [])].sort().join(", ");
  if (got !== PERMISSIONS.join(", ")) problems.push(`permissions are [${got}], expected [${PERMISSIONS.join(", ")}]`);
  if (manifest.minimum_chrome_version !== MIN_CHROME) {
    problems.push(`minimum_chrome_version is ${manifest.minimum_chrome_version}, expected ${MIN_CHROME}`);
  }
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    if (readFileSync(file).includes(MARKER)) problems.push(`${file} contains the test hook marker`);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) throw new Error("usage: check-manifest.mjs <folder>");
  const problems = check(dir);
  for (const p of problems) console.error(`check-manifest: ${p}`);
  if (problems.length) process.exit(1);
  console.log(`check-manifest: ${dir} ok`);
}

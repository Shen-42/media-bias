// Assembles the offline Python runtime into public/ before a build (D-105):
//   public/pyodide/  Pyodide core (from the pinned npm package), every wheel in
//                    pyodide/packages.json, and a pyodide-lock.json listing only them
//   public/py/       the repo's rule labeler files listed in pyodide/py-files.txt
// Downloaded wheels are checked against their pinned sha256 and cached in pyodide/.cache.
// The seven spaCy wasm wheels come from pyodide/build-wheels.sh.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const EXT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = resolve(EXT, "..");
const CORE = join(EXT, "node_modules", "pyodide");
const OUT = join(EXT, "public", "pyodide");
const CACHE = join(EXT, "pyodide", ".cache");
const WHEELS = join(EXT, "pyodide", "wheels");

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

async function wheel(pkg) {
  if (pkg.url === null) {
    const path = join(WHEELS, pkg.file_name);
    if (!existsSync(path)) throw new Error(`${pkg.file_name} missing: run npm run wheels`);
    return readFileSync(path);
  }
  const cached = join(CACHE, pkg.file_name);
  if (existsSync(cached) && sha256(readFileSync(cached)) === pkg.sha256) return readFileSync(cached);
  const r = await fetch(pkg.url);
  if (!r.ok) throw new Error(`${pkg.url}: HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (sha256(buf) !== pkg.sha256) throw new Error(`${pkg.file_name}: sha256 does not match the pin`);
  writeFileSync(cached, buf);
  return buf;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
mkdirSync(CACHE, { recursive: true });

for (const f of ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip"]) {
  copyFileSync(join(CORE, f), join(OUT, f));
}

const coreLock = JSON.parse(readFileSync(join(CORE, "pyodide-lock.json"), "utf8"));
const packages = JSON.parse(readFileSync(join(EXT, "pyodide", "packages.json"), "utf8"));
const lock = { info: coreLock.info, packages: {} };
for (const [key, pkg] of Object.entries(packages)) {
  const buf = await wheel(pkg);
  writeFileSync(join(OUT, pkg.file_name), buf);
  const { url, ...entry } = pkg;
  lock.packages[key] = { ...entry, sha256: sha256(buf), unvendored_tests: false, tool: {} };
}
writeFileSync(join(OUT, "pyodide-lock.json"), JSON.stringify(lock));

const pyOut = join(EXT, "public", "py");
rmSync(pyOut, { recursive: true, force: true });
const files = readFileSync(join(EXT, "pyodide", "py-files.txt"), "utf8")
  .split("\n")
  .filter((l) => l.trim() && !l.startsWith("#"));
for (const f of files) {
  mkdirSync(dirname(join(pyOut, f)), { recursive: true });
  copyFileSync(join(REPO, f), join(pyOut, f));
}
writeFileSync(join(pyOut, "files.json"), JSON.stringify(files));
console.log(`prepared ${Object.keys(lock.packages).length} wheels and ${files.length} labeler files`);

"""Zip the code the workbench needs into dist/tdm_bundle.zip.

    python -m tdm.build [--out dist/tdm_bundle.zip]

Whole package directories are taken from git's file list, so nothing under data/, no SQLite
file and no cache can get in, and there is no hand-kept list to fall out of date.
"""

import argparse
import subprocess
import sys
import zipfile
from pathlib import Path

from common import config

TOP = "tdm_bundle"
PACKAGES = ("common", "collect", "nlp", "tdm")  # every tracked file
# The .py files directly inside. `analysis.compare` imports `eval.sample` through `nlp.v15`.
PY_ONLY = ("analysis", "eval")
EXTRA = ("config/config.toml",)


def _git(*args: str) -> str:
    return subprocess.run(
        ["git", *args], cwd=config.ROOT, check=True, capture_output=True, text=True
    ).stdout


def files() -> list[str]:
    """Repo-relative paths in the bundle: tracked files, and new files git does not ignore."""
    listed = _git(
        "ls-files", "--cached", "--others", "--exclude-standard", "--", *PACKAGES, *PY_ONLY, *EXTRA
    )
    keep = []
    for f in sorted(set(listed.splitlines())):
        top, _, rest = f.partition("/")
        if top in PY_ONLY and ("/" in rest or not rest.endswith(".py")):
            continue
        if (config.ROOT / f).is_file():  # a tracked file may be deleted in the working tree
            keep.append(f)
    return keep


def commit() -> str:
    head = _git("rev-parse", "--short=12", "HEAD").strip()
    dirty = _git("status", "--porcelain", "--", *PACKAGES, *PY_ONLY, *EXTRA).strip()
    return head + ("-dirty" if dirty else "")


def build(out: Path) -> Path:
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for f in files():
            z.write(config.ROOT / f, f"{TOP}/{f}")
        z.writestr(f"{TOP}/BUNDLE_COMMIT", commit() + "\n")
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(config.ROOT / "dist" / "tdm_bundle.zip"))
    args = ap.parse_args(argv)
    out = build(Path(args.out).resolve())
    print(f"{out}: {len(files())} files, {out.stat().st_size / 1e6:.2f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())

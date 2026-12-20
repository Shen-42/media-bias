"""Check that this machine can run the bundle. Reads no ProQuest document.

    python -m tdm.preflight [--no-smoke]

Prints the Python version and each required package and model with the version found, then
labels the bundled synthetic documents and compares a few labels with the expected ones.
Exits 1 if anything is missing, off its pin, or labelled differently.

This file imports only the standard library at load time and keeps to Python 3.9 syntax, so
that it can report an old Python instead of failing on it.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import sys
import tempfile
from importlib import metadata
from pathlib import Path

PYTHON = (3, 11)  # common/config.py imports tomllib
# name -> required version prefix ("" = any version). Models are pinned in config/config.toml.
PACKAGES = {
    "spacy": "3.8.",
    "spacy-curated-transformers": "",
    "torch": "",
    "datasketch": "",
    "pandas": "",
    "numpy": "",
}
MODELS = {"en_core_web_trf": "3.8.0", "en_core_web_sm": "3.8.0"}
FIXTURES = Path(__file__).resolve().parent / "fixtures"


def requirements() -> list:
    """(name, version found or None, whether it meets the pin) for Python, packages, models."""
    found = ".".join(map(str, sys.version_info[:3]))
    rows = [("python", found, sys.version_info[:2] >= PYTHON)]
    for name, pin in list(PACKAGES.items()) + list(MODELS.items()):
        try:
            version = metadata.version(name)
        except metadata.PackageNotFoundError:
            rows.append((name, None, False))
            continue
        exact = name in MODELS
        rows.append((name, version, version == pin if exact else version.startswith(pin)))
    return rows


def differences(work, expected: dict) -> list:
    """Expected labels that the work database does not hold, as readable lines."""
    con = sqlite3.connect(work)
    out = []
    for sentence_id, labels in sorted(expected.items()):
        for label, want in sorted(labels.items()):
            row = con.execute(
                "SELECT value FROM labels WHERE sentence_id = ? AND label = ? AND source = 'rule'",
                (sentence_id, label),
            ).fetchone()
            got = row[0] if row else None
            if got != want:
                out.append(f"{sentence_id} {label}: expected {want}, got {got}")
    con.close()
    return out


def smoke() -> list:
    """Label the bundled fixtures in a temp directory and compare with expected.json."""
    from tdm import run  # needs the packages checked above

    expected = json.loads((FIXTURES / "expected.json").read_text())
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp) / "work.sqlite"
        if run.main([str(FIXTURES), "--work", str(work)]) != 0:
            return ["tdm.run failed on the bundled fixtures"]
        return differences(work, expected)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-smoke", action="store_true", help="skip the run on the fixtures")
    args = ap.parse_args(argv)
    rows = requirements()
    for name, version, ok in rows:
        print(f"{'ok ' if ok else 'NO '} {name} {version or 'missing'}")
    if not all(ok for _, _, ok in rows):
        print("requirements not met; the fixtures were not run")
        return 1
    if args.no_smoke:
        return 0
    diffs = smoke()
    for line in diffs:
        print("NO  " + line)
    print("fixture labels differ" if diffs else "ok  fixture labels match")
    return 1 if diffs else 0


if __name__ == "__main__":
    sys.exit(main())

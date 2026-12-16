"""The extension ships only the repo files in extension/pyodide/py-files.txt (D-105).

Copies exactly those files to a temp dir and imports nlp.score there in an isolated
interpreter, so a new import in the labeler that is not listed fails here, not in the
browser.
"""

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Turn off the repo's editable install inside the subprocess; otherwise it fills in any
# module missing from the temp dir with the repo's copy.
NO_EDITABLE = (
    "import sys; sys.meta_path[:] = [f for f in sys.meta_path if 'editable' not in repr(f)];"
    "sys.path[:] = [p for p in sys.path if 'editable' not in p]; sys.path_importer_cache.clear();"
)


def test_listed_files_are_enough_to_import_the_scorer(tmp_path):
    lines = (ROOT / "extension" / "pyodide" / "py-files.txt").read_text().splitlines()
    files = [ln.strip() for ln in lines if ln.strip() and not ln.startswith("#")]
    for f in files:
        (tmp_path / f).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(ROOT / f, tmp_path / f)
    code = NO_EDITABLE + (
        "sys.path.insert(0, sys.argv[1]); import nlp.score, common.config, collect.crash;"
        "assert collect.crash.__file__.startswith(sys.argv[1]);"
        "assert nlp.score.__file__.startswith(sys.argv[1]);"
        "assert common.config.load()['models']['spacy']['fast'] == 'en_core_web_sm';"
        "assert nlp.score.load_reference()['body']['driver_not_agent'] > 0"
    )
    r = subprocess.run(
        [sys.executable, "-I", "-c", code, str(tmp_path)], capture_output=True, text=True
    )
    assert r.returncode == 0, r.stderr


def test_a_missing_file_is_caught(tmp_path):
    # negative case: without nlp/rules.py the import must fail
    for f in ["nlp/__init__.py", "nlp/score.py"]:
        (tmp_path / f).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(ROOT / f, tmp_path / f)
    code = NO_EDITABLE + "sys.path.insert(0, sys.argv[1]); import nlp.score"
    r = subprocess.run(
        [sys.executable, "-I", "-c", code, str(tmp_path)], capture_output=True, text=True
    )
    assert r.returncode != 0


# Files the extension's bundled text is generated from besides those in py-files.txt:
# extension/src/accuracy.json comes from the committed accuracy check.
EXTRA_BUILD_INPUTS = ["eval/reports/extension_rows.csv"]


def test_build_workflow_runs_when_a_build_input_changes():
    lines = (ROOT / "extension" / "pyodide" / "py-files.txt").read_text().splitlines()
    files = [ln.strip() for ln in lines if ln.strip() and not ln.startswith("#")]
    workflow = (ROOT / ".github" / "workflows" / "extension-build.yml").read_text()
    missing = [f for f in files + EXTRA_BUILD_INPUTS if f'- "{f}"' not in workflow]
    assert not missing, f"add to the paths of extension-build.yml: {missing}"

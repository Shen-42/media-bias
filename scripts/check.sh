#!/usr/bin/env bash
# Every check a change has to pass. CI and the cloud Stop hook both run this.
# Works from a fresh clone: dependencies are installed only when they are missing.
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n== %s\n' "$*"; }
fail() { echo "check.sh: $*" >&2; exit 1; }

# --- Guards. They are cheap, so they run first. ---------------------------------------

step "protected files match main"
git rev-parse -q --verify origin/main >/dev/null ||
  git fetch -q origin main:refs/remotes/origin/main ||
  fail "origin/main is not available, so the protected files cannot be compared with main"
base=$(git merge-base origin/main HEAD 2>/dev/null || git rev-parse origin/main)
# Exceptions are read from main, so a branch cannot grant itself one.
allowed=$(git show origin/main:scripts/protected-allow.txt 2>/dev/null | grep -vE '^[[:space:]]*(#|$)' || true)
is_allowed() { grep -qxF "$1" <<<"$allowed"; }

bad=""
while IFS= read -r f; do
  if [ -n "$f" ] && ! is_allowed "$f"; then bad+="  $f"$'\n'; fi
done < <(git diff --name-only "$base" -- \
  'eval/test_*.csv' 'eval/*_annotator2.csv' eval/excluded_ids.txt \
  analysis/tables/score_reference.csv eval/reports/extension_rows.csv extension/src/accuracy.json)

# package.json may gain dependencies, but its scripts decide what "npm test" runs.
if ! is_allowed extension/package.json; then
  node -e '
    const scripts = (text) => JSON.stringify(JSON.parse(text).scripts);
    process.exit(scripts(process.argv[1]) === scripts(process.argv[2]) ? 0 : 1);
  ' "$(git show "$base:extension/package.json")" "$(cat extension/package.json)" \
    || bad+="  extension/package.json (scripts section)"$'\n'
fi

[ -z "$bad" ] || fail "these protected files differ from main:
${bad}If the task is meant to change one, stop and say so. The author has to add the path
to scripts/protected-allow.txt on main first."

step "no article data or checkpoints tracked"
[ -z "$(git ls-files data checkpoints)" ] || fail "files under data/ or checkpoints/ are tracked"

step "no hosted LLM clients in Python code"
if git grep --untracked -nE \
  '^[[:space:]]*(import|from)[[:space:]]+(openai|anthropic|google\.generativeai|cohere|mistralai)([[:space:].]|$)' \
  -- '*.py'; then
  fail "the pipeline uses only local, openly licensed models (CLAUDE.md, Rules for NLP code)"
fi

# Acceptance tests are read from main too. Each runs on branches named after it.
branch=${GITHUB_HEAD_REF:-${GITHUB_REF_NAME:-$(git branch --show-current)}}
for f in $(git ls-tree -r --name-only origin/main -- scripts/acceptance/ 2>/dev/null); do
  name=$(basename "$f" .sh)
  case "$branch" in
    *"$name"*)
      step "acceptance: $name"
      git show "origin/main:$f" | BASE=$base bash -s
      ;;
    *) echo "acceptance: $name skipped (branch \"$branch\" does not contain \"$name\")" ;;
  esac
done

# --- Dependencies, only when missing. --------------------------------------------------

if [ ! -x .venv/bin/python ]; then
  step "create .venv (Python 3.11)"
  py=""
  for c in python3.11 python3 python; do
    if command -v "$c" >/dev/null &&
      "$c" -c 'import sys; sys.exit(sys.version_info[:2] != (3, 11))'; then
      py=$c
      break
    fi
  done
  if [ -z "$py" ] && command -v uv >/dev/null; then
    uv python install 3.11 && py=$(uv python find 3.11)
  fi
  [ -n "$py" ] || fail "Python 3.11 not found (pyproject.toml requires >=3.11,<3.12)"
  "$py" -m venv .venv
fi
if ! .venv/bin/python -c 'import pytest, ruff, torch, en_core_web_sm, fr_core_news_sm' 2>/dev/null; then
  step "install Python dependencies (CPU torch)"
  .venv/bin/python -m pip install -q --extra-index-url https://download.pytorch.org/whl/cpu -e '.[dev]'
  .venv/bin/python -m spacy download en_core_web_sm
  .venv/bin/python -m spacy download fr_core_news_sm
fi
if [ ! -d extension/node_modules ]; then
  step "install extension dependencies"
  (cd extension && npm ci)
fi

# --- Checks. ---------------------------------------------------------------------------

step "ruff"
.venv/bin/python -m ruff check .
.venv/bin/python -m ruff format --check .

step "pytest (without the large models)"
.venv/bin/python -m pytest -m "not models" -q

step "extension: tsc and vitest"
(cd extension && npx tsc --noEmit && npm test)

printf '\ncheck.sh: all checks passed\n'

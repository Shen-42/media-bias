#!/usr/bin/env bash
# Acceptance test for the task "add vitest tests for the extension source file with the
# weakest unit test coverage, without changing source behaviour".
#
# scripts/check.sh runs the copy of this file on origin/main, from the repo root, on any
# branch whose name contains "extension-tests". BASE is the commit the branch left main at.
#
# It passes when the branch adds or changes at least one vitest test file under
# extension/src/ and touches nothing else. The rest of check.sh then runs the tests.
set -euo pipefail

is_test='^extension/src/.+\.test\.tsx?$'
release_gate='extension/src/releaseCheck.test.ts'

# Committed, staged, unstaged and untracked changes since the branch left main.
changed=$({ git diff --name-only "$BASE"; git ls-files --others --exclude-standard; } | sort -u)

outside=$(grep -vE "$is_test" <<<"$changed" | grep -v '^$' || true)
if grep -qxF "$release_gate" <<<"$changed"; then
  outside+=$'\n'"$release_gate (the release gate)"
fi
if [ -n "$outside" ]; then
  echo "acceptance: this task may only add or change test files under extension/src/, but these changed too:" >&2
  sed -e '/^$/d' -e 's/^/  /' <<<"$outside" >&2
  echo "Undo them. If a test cannot pass without one of them, stop and say why." >&2
  exit 1
fi

tests=$(grep -E "$is_test" <<<"$changed" || true)
if [ -z "$tests" ]; then
  echo "acceptance: no test file under extension/src/ has been added or changed yet" >&2
  exit 1
fi

echo "acceptance: test files added or changed:"
sed 's/^/  /' <<<"$tests"

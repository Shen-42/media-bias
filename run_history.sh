#!/usr/bin/env bash
# History corpus, 2019 to 2022, in data/history.sqlite (docs/designs/accident-decline.md).
#   nohup ./run_history.sh collect > data/logs/history_collect.log 2>&1 &
#   ./run_history.sh status     progress and what is left
#   ./run_history.sh label      after collect: sentences, rule labels, filters, wire groups
# collect resumes where it stopped. LIMIT=3 fetches three URLs per outlet as a smoke run.
set -euo pipefail
cd "$(dirname "$0")"
export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1  # pinned models are cached (D-59)
PY=${PY:-.venv/bin/python}
DB=data/history.sqlite
step() { echo "== $*"; caffeinate -i "$PY" -m "$@"; }
mkdir -p data/logs

case "${1:-}" in
  collect)
    lock=data/history.lock
    if ! mkdir "$lock" 2>/dev/null; then
      if kill -0 "$(cat "$lock/pid" 2>/dev/null)" 2>/dev/null; then
        echo "collect is already running (pid $(cat "$lock/pid"))"; exit 1
      fi
    fi
    echo $$ > "$lock/pid"
    trap 'rm -rf "$lock"' EXIT
    for outlet in global citynews; do
      step collect.history discover "$outlet" --db "$DB"
    done
    step collect.history skip-known --db "$DB"
    for outlet in global citynews; do
      step collect.fetch "$outlet" --db "$DB" --start 2019-01-01 --end 2022-12-31 \
        --retry-failed --stop-on-blocked 5 ${LIMIT:+--limit "$LIMIT"}
    done
    step collect.history status --db "$DB"
    ;;
  label)
    step nlp.sentences --db "$DB"   # sentences and rule labels
    step collect.crash --db "$DB"   # Toronto and crash scope, article type
    step collect.dedupe --db "$DB"  # wire groups
    step nlp.overlap --db "$DB"     # text_source: quoted or newsroom (no police releases)
    ;;
  status)
    step collect.history status --db "$DB"
    ;;
  *)
    echo "usage: $0 collect|label|status"; exit 2
    ;;
esac

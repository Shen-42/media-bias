#!/usr/bin/env bash
# History corpus, 2019 to 2022, in data/history.sqlite (docs/designs/accident-decline.md).
#   nohup ./run_history.sh collect > data/logs/history_collect.log 2>&1 &
#   ./run_history.sh status     progress and what is left
#   ./run_history.sh label      after collect: sentences, rule labels, filters, wire groups
#   ./run_history.sh slugs      after label: the accident-only slugs, in their own database
# collect and slugs resume where they stopped and share one lock, so each site sees one
# fetcher. LIMIT=3 fetches three URLs per outlet as a smoke run (slugs then skips its
# sitemap walk).
set -euo pipefail
cd "$(dirname "$0")"
export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1  # pinned models are cached (D-59)
PY=${PY:-.venv/bin/python}
DB=data/history.sqlite
SLUGS=data/history_slugs.sqlite
LOCK=${HISTORY_LOCK:-data/history.lock}
step() { echo "== $*"; caffeinate -is "$PY" -m "$@"; }
take_lock() {
  if ! mkdir "$LOCK" 2>/dev/null; then
    if kill -0 "$(cat "$LOCK/pid" 2>/dev/null)" 2>/dev/null; then
      echo "a crawl is already running (pid $(cat "$LOCK/pid"))"; exit 1
    fi
  fi
  echo $$ > "$LOCK/pid"
  trap 'rm -rf "$LOCK"' EXIT
}
label() {
  step nlp.sentences --db "$1"   # sentences and rule labels
  step collect.crash --db "$1"   # Toronto and crash scope, article type
  step collect.dedupe --db "$1"  # wire groups
  step nlp.overlap --db "$1"     # text_source: quoted or newsroom (no police releases)
}
mkdir -p data/logs

case "${1:-}" in
  collect)
    take_lock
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
    label "$DB"
    ;;
  slugs)
    take_lock
    step collect.history slugs-init --db "$SLUGS" --history "$DB"
    for outlet in global citynews; do
      step collect.fetch "$outlet" --db "$SLUGS" --topic accident_slug --start 2019-01-01 \
        --end 2022-12-31 --retry-failed --stop-on-blocked 5 ${LIMIT:+--limit "$LIMIT"}
    done
    label "$SLUGS"
    if [ -z "${LIMIT:-}" ]; then
      for outlet in global citynews; do
        step collect.history slugs-later "$outlet" --db "$SLUGS"
      done
    fi
    step collect.history slugs-status --db "$SLUGS"
    ;;
  status)
    step collect.history status --db "$DB"
    ;;
  *)
    echo "usage: $0 collect|label|status|slugs"; exit 2
    ;;
esac

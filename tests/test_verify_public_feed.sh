#!/usr/bin/env bash
# Exercise the real verifier offline. Git revisions, HTTP responses and elapsed waits are simulated.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
export GITHUB_REPOSITORY=gaughanadrienne-gif/bcl-site-assets GITHUB_REF=refs/heads/main
export GITHUB_EVENT_NAME=push GITHUB_RUN_ATTEMPT=1
export GITHUB_SHA=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa BCL_FEED_BEFORE=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
export newer=cccccccccccccccccccccccccccccccccccccccc
export BASH_ENV="$temp/fakes.sh"
cat > "$BASH_ENV" <<'FAKES'
sleep() { if [[ "$1" == 300 ]]; then touch "$RUNNER_TEMP/delayed"; fi; }
git() {
  local tip=$GITHUB_SHA
  case "$1" in
    rev-parse) printf '%s\n' "$BCL_FEED_BEFORE" ;;
    ls-remote)
      if [[ "$SCENARIO" == moved && -f "$RUNNER_TEMP/rechecked" ]] ||
         [[ "$SCENARIO" == superseded* && -f "$RUNNER_TEMP/delayed" ]]; then tip=$newer; fi
      printf '%s\trefs/heads/main\n' "$tip" ;;
    show)
      if [[ "$SCENARIO" == raw_403 || "$SCENARIO" == raw_fallback ]]; then return 1; fi
      case "${2%%:*}" in
        "$GITHUB_SHA") printf current ;;
        "$BCL_FEED_BEFORE") if [[ "$SCENARIO" == unchanged ]]; then printf current; else printf prior; fi ;;
        "$newer") printf newer ;;
        *) return 1 ;;
      esac ;;
    *) return 1 ;;
  esac
}
curl() {
  local url="${!#}" bytes=prior status=200 dest="${5:-}"
  if [[ "$url" == https://purge.jsdelivr.net/* ]]; then
    echo "$url" >> "$RUNNER_TEMP/purges"
    printf '{"status":"finished"}'
    return
  fi
  case "$url" in
    https://raw.githubusercontent.com/*)
      echo "$url" >> "$RUNNER_TEMP/raw-reads"
      bytes=current
      if [[ "$SCENARIO" == raw_403 ]]; then status=403; fi ;;
    https://cdn.jsdelivr.net/*)
      case "$SCENARIO" in
        healthy|raw_fallback) bytes=current ;;
        recover) if [[ -f "$RUNNER_TEMP/purges" ]]; then bytes=current; fi ;;
        propagated|recover_403) if [[ -f "$RUNNER_TEMP/delayed" ]]; then bytes=current; elif [[ "$SCENARIO" == recover_403 ]]; then status=403; fi ;;
        superseded) if [[ -f "$RUNNER_TEMP/delayed" ]]; then bytes=newer; fi ;;
        moved) if [[ -f "$RUNNER_TEMP/delayed" ]]; then touch "$RUNNER_TEMP/rechecked"; fi ;;
        cdn_403) status=403 ;;
        late_error) if [[ -f "$RUNNER_TEMP/delayed" ]]; then status=403; fi ;;
        unknown) bytes='unrelated bytes' ;;
      esac ;;
    *) echo "Unexpected URL: $url" >&2; return 1 ;;
  esac
  printf '%s' "$bytes" > "$dest"
  printf '%s' "$status"
}
FAKES

check() {
  local scenario=$1 expect_status=$2 expect_purges=$3 file=${4:-rentals.json} status=0 actual=0
  export SCENARIO="$scenario" RUNNER_TEMP="$temp/$scenario-$file-$GITHUB_EVENT_NAME-$GITHUB_RUN_ATTEMPT"
  mkdir -p "$RUNNER_TEMP"
  bash "$root/scripts/verify_public_feed.sh" "$file" > "$RUNNER_TEMP/result" 2>&1 || status=$?
  if [[ -f "$RUNNER_TEMP/purges" ]]; then
    actual=$(wc -l < "$RUNNER_TEMP/purges")
    grep -Fxq "https://purge.jsdelivr.net/gh/$GITHUB_REPOSITORY@main/data/$file" "$RUNNER_TEMP/purges"
  fi
  if [[ "$status" != "$expect_status" || "$actual" -ne "$expect_purges" ]]; then
    cat "$RUNNER_TEMP/result" >&2
    echo "$scenario: unexpected exit $status / purges $actual" >&2
    exit 1
  fi
  case "$scenario" in
    healthy) [[ ! -f "$RUNNER_TEMP/raw-reads" ]] ;;
    raw_403) grep -Fq "raw.githubusercontent.com/$GITHUB_REPOSITORY/$GITHUB_SHA/data/$file (HTTP 403)" "$RUNNER_TEMP/result" ;;
    cdn_403|recover_403) grep -Fq "cdn.jsdelivr.net/gh/$GITHUB_REPOSITORY@main/data/$file (HTTP 403)" "$RUNNER_TEMP/result" ;;
  esac
  echo "$scenario $file: exit $status, purges $actual"
}

for file in events.json rentals.json; do
  check healthy 0 0 "$file"
  check recover 0 1 "$file"
  check propagated 0 0 "$file"
  check superseded 0 0 "$file"
  check superseded_stale 1 0 "$file"
  check unchanged 1 0 "$file"
  check moved 1 0 "$file"
  check cdn_403 1 0 "$file"
  check late_error 1 0 "$file"
  check unknown 1 0 "$file"
  check persistently_stale 1 1 "$file"
  GITHUB_EVENT_NAME=workflow_dispatch check persistently_stale 1 0 "$file"
  GITHUB_EVENT_NAME=workflow_dispatch check propagated 0 0 "$file"
  GITHUB_EVENT_NAME=workflow_dispatch check recover_403 0 0 "$file"
  GITHUB_RUN_ATTEMPT=2 check persistently_stale 1 0 "$file"
done
check raw_403 1 0 events.json
check raw_fallback 0 0 events.json
check persistently_stale 1 0 articles-meta.json

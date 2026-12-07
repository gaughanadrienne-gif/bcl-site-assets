#!/usr/bin/env bash
set -euo pipefail

raw="https://raw.githubusercontent.com/${GITHUB_REPOSITORY}"
cdn="https://cdn.jsdelivr.net/gh/${GITHUB_REPOSITORY}@main"
expected="$RUNNER_TEMP/expected.json"
served="$RUNNER_TEMP/served.json"
candidate="$RUNNER_TEMP/candidate.json"
previous="$RUNNER_TEMP/previous.json"

read_http() {
  local url=$1 destination=$2 status
  if ! status=$(curl -sS --max-time 15 -o "$destination" -w '%{http_code}' "$url"); then
    echo "Read failed for $url (HTTP ${status:-000})." >&2
    return 1
  fi
  if [[ "$status" != 200 ]]; then
    echo "Read failed for $url (HTTP $status)." >&2
    return 1
  fi
}

read_blob() {
  local commit=$1 file=$2 destination=$3
  git show "$commit:data/$file" > "$destination" 2>/dev/null ||
    read_http "$raw/$commit/data/$file" "$destination"
}

main_tip() {
  git ls-remote "https://github.com/${GITHUB_REPOSITORY}.git" refs/heads/main | cut -f1
}

read_once() {
  local file=$1
  outcome=unavailable
  revision=$(main_tip) && [[ "$revision" =~ ^[0-9a-f]{40}$ ]] || {
    echo "Could not resolve refs/heads/main on github.com/$GITHUB_REPOSITORY." >&2
    return 1
  }
  read_blob "$revision" "$file" "$expected" || return 1
  read_http "$cdn/data/$file" "$served" || return 1
  if cmp -s "$expected" "$served"; then return 0; fi
  outcome=mismatch
  echo "Mismatch at $revision for $file (SHA-256 expected, served):"
  sha256sum "$expected" "$served"
  return 1
}

verify() {
  local attempt
  for attempt in 1 2 3 4 5; do
    if read_once "$1"; then return 0; fi
    if [[ "$attempt" != 5 ]]; then sleep 8; fi
  done
  return 1
}

prior_version_still_served() {
  [[ "$outcome" == mismatch ]] &&
    cmp -s "$served" "$previous" && cmp -s "$expected" "$candidate"
}

recheck_listing() {
  local file=$1 before=${BCL_FEED_BEFORE:-} current
  if [[ "$outcome" == unavailable ]]; then
    echo "A source or CDN read was unavailable. Retrying $file read-only in five minutes."
    sleep 300
    verify "$file"
    return $?
  fi
  [[ "${GITHUB_SHA:-}" =~ ^[0-9a-f]{40}$ ]] || return 1
  if [[ "${GITHUB_EVENT_NAME:-}" == workflow_dispatch ]]; then
    before=$(git rev-parse --verify "${GITHUB_SHA}^") || return 1
  fi
  [[ "$before" =~ ^[0-9a-f]{40}$ ]] || return 1
  read_blob "$GITHUB_SHA" "$file" "$candidate" || return 1
  read_blob "$before" "$file" "$previous" || return 1
  prior_version_still_served || return 1
  echo "Public $file matches the previous release. Waiting five minutes for propagation."
  sleep 300
  if read_once "$file"; then return 0; fi
  if ! prior_version_still_served; then
    echo "Delivery evidence changed. Rechecking current $file without a purge."
    verify "$file"
    return $?
  fi
  # The publisher owns the ordinary purge. Manual dispatches and reruns only read.
  [[ "$GITHUB_REPOSITORY" == gaughanadrienne-gif/bcl-site-assets &&
     "${GITHUB_EVENT_NAME:-}" == push && "${GITHUB_REF:-}" == refs/heads/main &&
     "${GITHUB_RUN_ATTEMPT:-}" == 1 ]] || return 1
  # An unrelated newer commit can retain the target blob. Recheck if main moved
  # while the CDN request was in flight, and never purge for an obsolete release.
  current=$(main_tip) || return 1
  if [[ "$current" != "$revision" ]]; then
    verify "$file"
    return $?
  fi
  echo "Recovering stale data/$file once for verified revision $revision."
  curl -fsS --max-time 20 "https://purge.jsdelivr.net/gh/${GITHUB_REPOSITORY}@main/data/$file" ||
    echo "Purge receipt unavailable. Checking actual public delivery."
  echo
  verify "$file"
}

for file in "$@"; do
  case "$file" in
    articles-meta.json|events.json|rentals.json) ;;
    *) echo "Unknown public feed: $file" >&2; exit 2 ;;
  esac
  if verify "$file"; then continue; fi
  if [[ "$file" != articles-meta.json ]] && recheck_listing "$file"; then continue; fi
  echo "::error::Public CDN bytes could not be verified for data/$file."
  exit 1
done

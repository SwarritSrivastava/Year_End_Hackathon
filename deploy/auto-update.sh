#!/usr/bin/env bash
set -euo pipefail

test_result() {
  local repo
  repo=$(git remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')
  curl -fsS --max-time 20 -H 'Accept: application/vnd.github+json' \
    "${GITHUB_API:-https://api.github.com}/repos/$repo/actions/workflows/test.yml/runs?branch=main&event=push&head_sha=$1&per_page=1" |
    python3 -c '
import json, sys
runs = json.load(sys.stdin)["workflow_runs"]
run = runs[0] if runs else {}
if run.get("status") != "completed":
    print("pending")
elif run.get("conclusion") == "success":
    print("passed")
else:
    print("failed")'
}

main() {
  cd "$(dirname "$0")/.."
  umask 077
  local state=${STATE_DIRECTORY:-/var/lib/manabi}
  local target now tried="" count=0 checked="" result="" next=0 previous="" backup
  mkdir -p "$state/backups"

  git fetch -q origin main
  target=$(git rev-parse FETCH_HEAD)
  [ "$target" != "$(cat .git/manabi-deployed 2>/dev/null || true)" ] || return 0

  if [ -f "$state/attempt" ]; then read -r tried count < "$state/attempt"; fi
  [ "$tried" = "$target" ] || count=0
  [ "$count" -lt 3 ] || return 0

  now=$(date +%s)
  if [ -f "$state/tests" ]; then read -r checked result next < "$state/tests"; fi
  if [ "$checked" = "$target" ]; then previous=$result; else result=""; next=0; fi
  if [ "$result" != passed ]; then
    [ "$now" -ge "$next" ] || return 0
    result=$(test_result "$target") || result=unavailable
    case "$result" in
      failed) next=$((now + 600)) ;;
      *) next=$((now + 90)) ;;
    esac
    echo "$target $result $next" > "$state/tests"
    [ "$result" = "$previous" ] || echo "Tests for ${target:0:7}: $result"
    [ "$result" = passed ] || return 0
  fi

  echo "$target $((count + 1))" > "$state/attempt"
  echo "Deploying ${target:0:7}, attempt $((count + 1)) of 3"
  backup="$state/backups/$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
  docker compose exec -T postgres pg_dump -U buddy buddy | gzip > "$backup.part"
  mv "$backup.part" "$backup"
  ls -1t "$state"/backups/*.sql.gz | tail -n +8 | xargs -r rm --

  umask 022
  git merge -q --ff-only "$target"
  set -a
  . "${SETTINGS_FILE:-/etc/manabi.env}"
  set +a
  export PATH=$PATH:/snap/bin HOME=${HOME:-/root}
  ./deploy/aws-setup.sh
  echo "Deployed ${target:0:7}"
}

main "$@"
exit

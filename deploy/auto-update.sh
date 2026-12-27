#!/usr/bin/env bash
set -euo pipefail

main() {
  cd "$(dirname "$0")/.."
  umask 077
  local state=${STATE_DIRECTORY:-/var/lib/manabi}
  local target tried="" count=0 backup
  mkdir -p "$state/backups"

  git fetch -q origin main
  target=$(git rev-parse FETCH_HEAD)
  [ "$target" != "$(cat .git/manabi-deployed 2>/dev/null || true)" ] || return 0

  if [ -f "$state/attempt" ]; then read -r tried count < "$state/attempt"; fi
  [ "$tried" = "$target" ] || count=0
  [ "$count" -lt 3 ] || return 0
  echo "$target $((count + 1))" > "$state/attempt"

  echo "Deploying ${target:0:7}, attempt $((count + 1)) of 3"
  backup="$state/backups/$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
  docker compose exec -T postgres pg_dump -U buddy buddy | gzip > "$backup.part"
  mv "$backup.part" "$backup"
  ls -1t "$state"/backups/*.sql.gz | tail -n +8 | xargs -r rm --

  umask 022
  "${UPDATE_COMMAND:-/usr/local/bin/manabi-update}"
  echo "Deployed ${target:0:7}"
}

main "$@"
exit

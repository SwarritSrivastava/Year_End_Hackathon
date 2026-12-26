#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

: "${DOMAIN:?}" "${ADMIN_EMAIL:?}" "${AWS_DEFAULT_REGION:?}"
PREFIX=${PARAMETER_PREFIX:-/manabi}

secret() {
  aws ssm get-parameter --with-decryption --name "$PREFIX/$1" --query Parameter.Value --output text
}

setting() {
  case "$2" in *"'"*) echo "$1 must not contain a single quote" >&2; exit 1 ;; esac
  sed -i "/^$1=/d" .env
  printf "%s='%s'\n" "$1" "$2" >> .env
}

umask 077
[ -f .env ] || cp .env.example .env
chmod 600 .env

key=$(secret SARVAM_API_KEY)
password=$(secret ADMIN_PASSWORD)
setting SARVAM_API_KEY "$key"
setting ADMIN_PASSWORD "$password"
setting DOMAIN "$DOMAIN"
setting ADMIN_EMAIL "$ADMIN_EMAIL"
setting SARVAM_DAILY_LIMIT "${SARVAM_DAILY_LIMIT:-200}"
setting COMPOSE_FILE docker-compose.yml:docker-compose.prod.yml

docker compose up -d --build --remove-orphans
docker image prune -f
docker compose ps

#!/usr/bin/env bash
# Start Manabi with Docker and wait until the app answers.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v docker >/dev/null 2>&1 || { echo "Docker is required: install Docker with Compose v2, then re-run."; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is required (docker compose version failed)."; exit 1; }

if [ ! -f .env ]; then
    cp .env.example .env
    echo "Created .env from .env.example — set SARVAM_API_KEY in it, then re-run if you want live AI answers."
fi
if ! grep -qE '^SARVAM_API_KEY=.+' .env; then
    echo "Note: SARVAM_API_KEY is empty. The app still starts and sample students work; live tutoring needs a key from https://dashboard.sarvam.ai"
fi

echo "Building and starting Manabi (first start takes a few minutes)…"
docker compose up -d --build

port="${FRONTEND_PORT:-3000}"
if grep -qE '^FRONTEND_PORT=.+' .env; then
    port="$(grep -E '^FRONTEND_PORT=' .env | tail -1 | cut -d= -f2)"
fi
echo "Waiting for http://localhost:${port}/api/health …"
for _ in $(seq 1 60); do
    if curl -fsS --max-time 3 "http://127.0.0.1:${port}/api/health" >/dev/null 2>&1; then
        echo
        echo "Manabi is up: http://localhost:${port}"
        echo "Fastest look: on the sign-in page, open a sample student (no account needed)."
        echo "Then check integrations in the app (Integrations page) or run: node scripts/doctor.mjs"
        exit 0
    fi
    sleep 2
done
echo "The app did not answer in time. Check: docker compose logs frontend backend"
exit 1

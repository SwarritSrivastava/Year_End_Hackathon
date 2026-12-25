#!/bin/sh
set -e

STATE_DIR=${STATE_DIR:-/app/state}
mkdir -p "$STATE_DIR"
for name in JWT_SECRET; do
  eval "value=\${$name:-}"
  if [ -z "$value" ]; then
    file="$STATE_DIR/$(echo "$name" | tr 'A-Z' 'a-z')"
    if [ ! -s "$file" ]; then
      node -e "process.stdout.write(require('crypto').randomBytes(48).toString('hex'))" > "$file"
    fi
    export "$name=$(cat "$file")"
  fi
done

echo "backend: waiting for the database..."
node -e "
const pg = require('pg');
const deadline = Date.now() + 90000;
(async function wait() {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  try { await c.connect(); await c.end(); process.exit(0); }
  catch (e) {
    if (Date.now() > deadline) { console.error('database not reachable:', e.message); process.exit(1); }
    setTimeout(wait, 1500);
  }
})();
"

echo "backend: running migrations..."
npx --no-install node-pg-migrate up

echo "backend: loading seed data..."
node scripts/seed.js

exec "$@"

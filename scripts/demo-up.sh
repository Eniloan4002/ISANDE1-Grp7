#!/usr/bin/env bash
# One command to get the final demo ready: Postgres (Docker), backend, seed data, frontend.
#   scripts/demo-up.sh            bring everything up; seed only if the database is empty
#   scripts/demo-up.sh --fresh    wipe the demo database, seed it from zero, and save a snapshot
#   scripts/demo-up.sh --restore  restore the saved pre-demo snapshot (run this before every rehearsal)
#   scripts/demo-up.sh --stop     shut the demo down (frontend, backend, database); data is kept
# Needs .env (DB_PASSWORD, JWT_SECRET, BOOTSTRAP_ADMIN_*) and DEMO_PASSWORD in the environment or in .env.demo-final.
# Local demo database only. All records are fictional.
set -euo pipefail
cd "$(dirname "$0")/.."
MODE="${1:-}"
SNAP="$HOME/ici-demo-snapshots"
LOGS="$PWD"
dc() { docker compose -p ici-demo "$@"; }
psql_admin() { dc exec -T database psql -U ici_local -d postgres "$@"; }
up() { [ "$(curl -s -o /dev/null -w '%{http_code}' -m 3 "$1" || true)" != "000" ]; }

[ -f .env ] || { echo "Missing .env (copy .env.example and fill it in)."; exit 1; }
set -a; . ./.env; [ -f .env.demo-final ] && . ./.env.demo-final; set +a
if [ "$MODE" != "--stop" ] && [ -z "${DEMO_PASSWORD:-}" ]; then read -rsp "Demo password for the bugo_* accounts (12+ characters): " DEMO_PASSWORD; echo; export DEMO_PASSWORD; fi
export JWT_TTL_MINUTES=60            # the default 15 minutes expires mid-demo
export BOOTSTRAP_ADMIN_ENABLED=true  # only creates the admin when it is missing; never resets one

if [ "$MODE" = "--stop" ]; then
  echo "Stopping the demo..."
  for port in 5173 8081; do pids=$(lsof -ti tcp:$port -sTCP:LISTEN 2>/dev/null || true); [ -n "$pids" ] && kill $pids || true; done
  dc stop database >/dev/null
  echo "Stopped: frontend, backend and database. Your data is kept. Start again with: scripts/demo-up.sh"
  exit 0
fi

echo "1/4 Database"
dc up -d --wait database >/dev/null

if [ "$MODE" = "--fresh" ] || [ "$MODE" = "--restore" ]; then
  pkill -f "ph.edu.ici.IciLocalApplication" 2>/dev/null || true; pkill -f "spring-boot:run" 2>/dev/null || true; sleep 2
  psql_admin -c "DROP DATABASE IF EXISTS ici_local WITH (FORCE)" -c "CREATE DATABASE ici_local OWNER ici_local" >/dev/null
  if [ "$MODE" = "--restore" ]; then
    [ -f "$SNAP/ici-demo-before-import.dump" ] || { echo "No snapshot at $SNAP. Run: scripts/demo-up.sh --fresh"; exit 1; }
    dc exec -T database pg_restore -U ici_local -d ici_local < "$SNAP/ici-demo-before-import.dump"
    cp "$SNAP/demo-final-seed.before-import.json" .demo-final-seed.json
    echo "  restored snapshot"
  else
    rm -f .demo-final-seed.json
    echo "  wiped; will seed from zero"
  fi
fi

echo "2/4 Backend"
if ! up http://127.0.0.1:8081/api/auth/login; then
  (cd ICILocal2.0/backend; nohup ./mvnw -q spring-boot:run > "$LOGS/.demo-backend.log" 2>&1 < /dev/null &)
  for _ in $(seq 1 90); do up http://127.0.0.1:8081/api/auth/login && break; sleep 2; done
  up http://127.0.0.1:8081/api/auth/login || { echo "Backend did not start; see .demo-backend.log"; exit 1; }
fi

if [ "$MODE" != "--restore" ]; then
  echo "3/4 Demo data"
  python3 scripts/seed-final-demo.py
  if [ "$MODE" = "--fresh" ] || [ ! -f "$SNAP/ici-demo-before-import.dump" ]; then
    mkdir -p "$SNAP"
    dc exec -T database pg_dump -U ici_local -Fc ici_local > "$SNAP/ici-demo-before-import.dump"
    cp .demo-final-seed.json "$SNAP/demo-final-seed.before-import.json"
    echo "  snapshot saved to $SNAP (restore with: scripts/demo-up.sh --restore)"
  fi
else
  echo "3/4 Demo data (from snapshot)"
fi

echo "4/4 Frontend"
if ! up http://127.0.0.1:5173/; then
  (cd ICILocal2.0/frontend; nohup npm run dev -- --port 5173 --strictPort > "$LOGS/.demo-frontend.log" 2>&1 < /dev/null &)
  for _ in $(seq 1 30); do up http://127.0.0.1:5173/ && break; sleep 1; done
fi

cat <<MSG

Ready. Open http://localhost:5173/sign-in
  bugo_registrar, bugo_teacher, bugo_adviser, bugo_guidance (same demo password)
Start the demo at Part 1 (Legacy Import Review). Logs: .demo-backend.log, .demo-frontend.log
MSG

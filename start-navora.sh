#!/usr/bin/env bash
# start-navora.sh — starts the Navora API and website together
# Run this from the project root (the folder containing BackEnd/ and FrontEnd/)
set -euo pipefail

say() { printf "\033[1;34m==>\033[0m %s\n" "$1"; }

ROOT_DIR="$(pwd)"
if [[ ! -d "$ROOT_DIR/BackEnd" || ! -d "$ROOT_DIR/FrontEnd" ]]; then
  echo "Run this script from the project root (it must contain BackEnd/ and FrontEnd/)."
  exit 1
fi

if [[ ! -f "$ROOT_DIR/BackEnd/.env" || ! -f "$ROOT_DIR/FrontEnd/.env" ]]; then
  echo "Missing .env file(s) — run ./setup-navora.sh first."
  exit 1
fi

if ! brew services list 2>/dev/null | grep -q "postgresql@18.*started"; then
  say "Starting PostgreSQL"
  brew services start postgresql@18 >/dev/null 2>&1 || true
  sleep 2
fi

LOG_DIR="$ROOT_DIR/.navora-logs"
mkdir -p "$LOG_DIR"

cleanup() {
  say "Stopping Navora"
  [[ -n "${BACKEND_PID:-}" ]] && kill "$BACKEND_PID" 2>/dev/null || true
  [[ -n "${FRONTEND_PID:-}" ]] && kill "$FRONTEND_PID" 2>/dev/null || true
  exit 0
}
trap cleanup INT TERM

say "Starting the API (logs: .navora-logs/backend.log)"
(cd "$ROOT_DIR/BackEnd" && npm run dev > "$LOG_DIR/backend.log" 2>&1) &
BACKEND_PID=$!

# Wait for the API to come up before starting the frontend
for i in {1..30}; do
  if grep -q "Navora API on" "$LOG_DIR/backend.log" 2>/dev/null; then
    break
  fi
  sleep 1
done

if ! grep -q "Navora API on" "$LOG_DIR/backend.log" 2>/dev/null; then
  echo "The API didn't start cleanly — check .navora-logs/backend.log"
  tail -n 20 "$LOG_DIR/backend.log" || true
  cleanup
fi
say "API is up: http://localhost:4000"

say "Starting the website (logs: .navora-logs/frontend.log)"
(cd "$ROOT_DIR/FrontEnd" && npm run dev > "$LOG_DIR/frontend.log" 2>&1) &
FRONTEND_PID=$!

sleep 2
say "Website: http://localhost:5173"
open "http://localhost:5173" 2>/dev/null || true

echo
say "Navora is running. Press Ctrl+C to stop both servers."
wait

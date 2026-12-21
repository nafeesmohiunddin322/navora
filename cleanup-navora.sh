#!/usr/bin/env bash
# cleanup-navora.sh — stops Navora and removes local build/install artifacts
# Run this from the project root (the folder containing BackEnd/ and FrontEnd/)
set -euo pipefail

say()  { printf "\033[1;34m==>\033[0m %s\n" "$1"; }
warn() { printf "\033[1;33m!!\033[0m %s\n" "$1"; }

ROOT_DIR="$(pwd)"
if [[ ! -d "$ROOT_DIR/BackEnd" || ! -d "$ROOT_DIR/FrontEnd" ]]; then
  echo "Run this script from the project root (it must contain BackEnd/ and FrontEnd/)."
  exit 1
fi

# 1. Stop anything listening on the API/website ports
for port in 4000 5173; do
  PID="$(lsof -ti tcp:"$port" 2>/dev/null || true)"
  if [[ -n "$PID" ]]; then
    say "Stopping process on port $port"
    kill "$PID" 2>/dev/null || true
  fi
done

# 2. Remove logs
rm -rf "$ROOT_DIR/.navora-logs"

# 3. Remove installed packages and build output
read -rp "Remove node_modules and build output in both folders? [y/N] " ans
if [[ "$ans" =~ ^[Yy]$ ]]; then
  say "Removing node_modules and dist"
  rm -rf "$ROOT_DIR/BackEnd/node_modules"
  rm -rf "$ROOT_DIR/FrontEnd/node_modules"
  rm -rf "$ROOT_DIR/FrontEnd/dist"
fi

# 4. Optionally remove uploaded files (profile photos, offer banners)
if [[ -d "$ROOT_DIR/BackEnd/uploads" ]]; then
  read -rp "Remove BackEnd/uploads (profile photos, offer banners)? [y/N] " ans2
  if [[ "$ans2" =~ ^[Yy]$ ]]; then
    rm -rf "$ROOT_DIR/BackEnd/uploads"
    say "Removed uploads"
  fi
fi

# 5. Optionally drop the database entirely
read -rp "Drop the 'navora' PostgreSQL database and app role too? [y/N] " ans3
if [[ "$ans3" =~ ^[Yy]$ ]]; then
  if command -v psql &>/dev/null; then
    say "Dropping database 'navora' and role 'navora_app'"
    psql -U postgres -c "DROP DATABASE IF EXISTS navora;" 2>/dev/null || \
      warn "Could not drop database automatically — you may be prompted for the postgres password, or need: psql postgres -c \"DROP DATABASE navora;\""
    psql -U postgres -c "DROP ROLE IF EXISTS navora_app;" 2>/dev/null || \
      warn "Could not drop role automatically — try: psql postgres -c \"DROP ROLE navora_app;\""
  else
    warn "psql not found — skipping database drop"
  fi
fi

say "Cleanup complete."

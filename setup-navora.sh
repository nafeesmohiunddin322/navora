#!/usr/bin/env bash
# setup-navora.sh - one-time setup for Navora on macOS (Apple Silicon or Intel)
# Run this from inside the project root (the folder containing BackEnd/ and FrontEnd/)
set -euo pipefail

say()  { printf "\033[1;34m==>\033[0m %s\n" "$1"; }
warn() { printf "\033[1;33m!!\033[0m %s\n" "$1"; }

ROOT_DIR="$(pwd)"
if [[ ! -d "$ROOT_DIR/BackEnd" || ! -d "$ROOT_DIR/FrontEnd" ]]; then
  echo "Run this script from the project root (it must contain BackEnd/ and FrontEnd/)."
  exit 1
fi

# 1. Homebrew
if ! command -v brew &>/dev/null; then
  say "Homebrew not found - installing it"
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  eval "$(/opt/homebrew/bin/brew shellenv 2>/dev/null || /usr/local/bin/brew shellenv)"
fi

# 2. Node + PostgreSQL
if ! command -v node &>/dev/null; then
  say "Installing Node.js"
  brew install node
else
  say "Node.js already installed ($(node -v))"
fi

if ! command -v psql &>/dev/null; then
  say "Installing PostgreSQL 18"
  brew install postgresql@18
  brew link --force postgresql@18
fi
say "Starting PostgreSQL service"
brew services start postgresql@18 >/dev/null 2>&1 || true
sleep 2

# 3. Remove any node_modules that shipped with the zip (wrong-architecture builds)
for d in BackEnd FrontEnd; do
  if [[ -d "$ROOT_DIR/$d/node_modules" ]]; then
    say "Removing $d/node_modules (will reinstall fresh)"
    rm -rf "$ROOT_DIR/$d/node_modules"
  fi
done

# 4. Install packages
say "Installing BackEnd packages"
(cd "$ROOT_DIR/BackEnd" && npm install)
say "Installing FrontEnd packages"
(cd "$ROOT_DIR/FrontEnd" && npm install)

# 5. Create .env files from the templates (never overwrite an existing .env)
for d in BackEnd FrontEnd; do
  if [[ ! -f "$ROOT_DIR/$d/.env" ]]; then
    cp "$ROOT_DIR/$d/.env.example" "$ROOT_DIR/$d/.env"
    say "Created $d/.env from template"
  else
    warn "$d/.env already exists - leaving it alone"
  fi
done

# 6. Auto-generate JWT_SECRET if it's still the placeholder
BACKEND_ENV="$ROOT_DIR/BackEnd/.env"
if grep -q "^JWT_SECRET=generate-with" "$BACKEND_ENV" 2>/dev/null; then
  NEW_SECRET="$(node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))")"
  sed -i '' "s|^JWT_SECRET=.*|JWT_SECRET=$NEW_SECRET|" "$BACKEND_ENV"
  say "Generated a JWT_SECRET for you"
fi

echo
warn "Before continuing, open BackEnd/.env and set:"
echo "    PG_SUPERUSER_PASSWORD  - your Postgres superuser password (often blank on Homebrew)"
echo "    DB_PASSWORD            - any password you want for the apps own DB role"
echo "    ADMIN_EMAIL / ADMIN_PASSWORD - your staff/admin login"
echo
read -rp "Press Enter once BackEnd/.env is filled in to continue with database setup... "

# 7. Database setup + migrate
say "Creating database and app role"
(cd "$ROOT_DIR/BackEnd" && npm run db:setup)
say "Running migrations"
(cd "$ROOT_DIR/BackEnd" && npm run db:migrate)

# 8. Seed data
say "Seeding routes, timetables, offers and admin account"
(cd "$ROOT_DIR/BackEnd" && \
  npm run db:seed:bus && \
  npm run db:seed:train && \
  npm run db:seed:air && \
  npm run db:seed:launch && \
  npm run db:seed:offers && \
  npm run db:seed:admin)

say "Setup complete. Run ./start-navora.sh to launch the app."
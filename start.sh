#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
#  Cloud Log Monitor — one-shot startup script
#  Usage:  chmod +x start.sh && ./start.sh
# ─────────────────────────────────────────────────────────────
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$SCRIPT_DIR/backend"
FRONTEND="$SCRIPT_DIR/frontend"
LOG_DIR="$SCRIPT_DIR/.logs"
mkdir -p "$LOG_DIR"

# ── Colours ──────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

info()    { echo -e "${CYAN}[INFO]${RESET}  $*"; }
success() { echo -e "${GREEN}[OK]${RESET}    $*"; }
warn()    { echo -e "${YELLOW}[WARN]${RESET}  $*"; }
error()   { echo -e "${RED}[ERROR]${RESET} $*"; exit 1; }
step()    { echo -e "\n${BOLD}── $* ──${RESET}"; }

# ── Cleanup on exit ───────────────────────────────────────────
PIDS=()
cleanup() {
  echo -e "\n${YELLOW}Shutting down...${RESET}"
  for pid in "${PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  echo -e "${GREEN}Stopped.${RESET}"
}
trap cleanup EXIT INT TERM

# ─────────────────────────────────────────────────────────────
step "Checking prerequisites"
# ─────────────────────────────────────────────────────────────

command -v node  >/dev/null 2>&1 || error "Node.js not found. Install from https://nodejs.org"
command -v npm   >/dev/null 2>&1 || error "npm not found."
command -v psql  >/dev/null 2>&1 || error "PostgreSQL client not found. Install postgresql."

NODE_VER=$(node -e "process.stdout.write(process.versions.node.split('.')[0])")
[ "$NODE_VER" -ge 16 ] || error "Node.js 16+ required (found v$(node -v))"
success "Node.js $(node -v)"

# ─────────────────────────────────────────────────────────────
step "Checking services (PostgreSQL + Redis)"
# ─────────────────────────────────────────────────────────────

# PostgreSQL
if ! pg_isready -q 2>/dev/null; then
  warn "PostgreSQL not running — attempting to start..."
  sudo service postgresql start 2>/dev/null || sudo systemctl start postgresql 2>/dev/null || \
    error "Could not start PostgreSQL. Start it manually and re-run."
  sleep 2
fi
success "PostgreSQL is up"

# Redis
if ! redis-cli ping >/dev/null 2>&1; then
  warn "Redis not running — attempting to start..."
  sudo service redis-server start 2>/dev/null || sudo systemctl start redis 2>/dev/null || \
    error "Could not start Redis. Start it manually and re-run."
  sleep 1
fi
success "Redis is up"

# ─────────────────────────────────────────────────────────────
step "Setting up environment"
# ─────────────────────────────────────────────────────────────

if [ ! -f "$BACKEND/.env" ]; then
  cp "$BACKEND/.env.example" "$BACKEND/.env"
  success "Created backend/.env from .env.example"
else
  success "backend/.env already exists"
fi

# ─────────────────────────────────────────────────────────────
step "Installing dependencies"
# ─────────────────────────────────────────────────────────────

if [ ! -d "$BACKEND/node_modules" ]; then
  info "Installing backend dependencies..."
  npm install --prefix "$BACKEND" --silent
  success "Backend dependencies installed"
else
  success "Backend node_modules present"
fi

if [ ! -d "$FRONTEND/node_modules" ]; then
  info "Installing frontend dependencies (this may take a minute)..."
  npm install --prefix "$FRONTEND" --silent
  success "Frontend dependencies installed"
else
  success "Frontend node_modules present"
fi

# ─────────────────────────────────────────────────────────────
step "Setting up database"
# ─────────────────────────────────────────────────────────────

# Load env vars for DB connection
set -a; source "$BACKEND/.env"; set +a

DB_NAME="${DB_NAME:-logmonitor}"
DB_USER="${DB_USER:-postgres}"
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
PGPASSWORD="${DB_PASSWORD:-postgres}"
export PGPASSWORD

# Create DB if it doesn't exist
if ! psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -lqt 2>/dev/null | cut -d'|' -f1 | grep -qw "$DB_NAME"; then
  info "Creating database '$DB_NAME'..."
  psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -c "CREATE DATABASE $DB_NAME;" >/dev/null 2>&1 || \
    warn "Could not create DB (may already exist or need sudo). Continuing..."
fi

# Run migrations
info "Running database migrations..."
node "$BACKEND/src/config/migrate.js" >> "$LOG_DIR/migrate.log" 2>&1 && success "Migrations done" || \
  error "Migration failed. Check $LOG_DIR/migrate.log"

# Seed only if logs table is empty
ROW_COUNT=$(PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" \
  -tAc "SELECT COUNT(*) FROM logs;" 2>/dev/null || echo "0")

if [ "$ROW_COUNT" -eq 0 ] 2>/dev/null; then
  info "Seeding demo data..."
  node "$BACKEND/src/config/seed.js" >> "$LOG_DIR/seed.log" 2>&1 && success "Seed data loaded" || \
    warn "Seed failed (non-fatal). Check $LOG_DIR/seed.log"

  info "Generating cloud metrics demo data..."
  node "$SCRIPT_DIR/scripts/generate_cloud_demo_data.js" >> "$LOG_DIR/seed.log" 2>&1 && \
    success "Cloud metrics generated" || warn "Cloud metrics generation failed (non-fatal)"
else
  success "Database already has data ($ROW_COUNT logs) — skipping seed"
fi

# ─────────────────────────────────────────────────────────────
step "Starting backend (port 5000)"
# ─────────────────────────────────────────────────────────────

node "$BACKEND/src/server.js" > "$LOG_DIR/backend.log" 2>&1 &
BACKEND_PID=$!
PIDS+=("$BACKEND_PID")

# Wait for backend to be ready
info "Waiting for backend..."
for i in $(seq 1 20); do
  if curl -sf http://localhost:5000/health >/dev/null 2>&1; then
    success "Backend running (PID $BACKEND_PID)"
    break
  fi
  sleep 0.5
  if [ "$i" -eq 20 ]; then
    error "Backend failed to start. Check $LOG_DIR/backend.log"
  fi
done

# ─────────────────────────────────────────────────────────────
step "Starting frontend (port 3000)"
# ─────────────────────────────────────────────────────────────

BROWSER=none npm start --prefix "$FRONTEND" > "$LOG_DIR/frontend.log" 2>&1 &
FRONTEND_PID=$!
PIDS+=("$FRONTEND_PID")

info "Waiting for frontend to compile..."
for i in $(seq 1 60); do
  if curl -sf http://localhost:3000 >/dev/null 2>&1; then
    success "Frontend running (PID $FRONTEND_PID)"
    break
  fi
  sleep 1
  if [ "$i" -eq 60 ]; then
    error "Frontend failed to start. Check $LOG_DIR/frontend.log"
  fi
done

# ─────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════╗${RESET}"
echo -e "${GREEN}${BOLD}║   Cloud Log Monitor is running!          ║${RESET}"
echo -e "${GREEN}${BOLD}╠══════════════════════════════════════════╣${RESET}"
echo -e "${GREEN}${BOLD}║${RESET}  Dashboard  →  http://localhost:3000     ${GREEN}${BOLD}║${RESET}"
echo -e "${GREEN}${BOLD}║${RESET}  API        →  http://localhost:5000     ${GREEN}${BOLD}║${RESET}"
echo -e "${GREEN}${BOLD}║${RESET}  WebSocket  →  ws://localhost:5000/ws    ${GREEN}${BOLD}║${RESET}"
echo -e "${GREEN}${BOLD}╠══════════════════════════════════════════╣${RESET}"
echo -e "${GREEN}${BOLD}║${RESET}  Login: admin@logmonitor.com            ${GREEN}${BOLD}║${RESET}"
echo -e "${GREEN}${BOLD}║${RESET}  Pass:  admin123                         ${GREEN}${BOLD}║${RESET}"
echo -e "${GREEN}${BOLD}╠══════════════════════════════════════════╣${RESET}"
echo -e "${GREEN}${BOLD}║${RESET}  Logs: .logs/backend.log                ${GREEN}${BOLD}║${RESET}"
echo -e "${GREEN}${BOLD}║${RESET}        .logs/frontend.log               ${GREEN}${BOLD}║${RESET}"
echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════╝${RESET}"
echo ""
echo -e "  Press ${BOLD}Ctrl+C${RESET} to stop all services."
echo ""

# ── Optional: open browser ────────────────────────────────────
if command -v xdg-open >/dev/null 2>&1; then
  xdg-open http://localhost:3000 >/dev/null 2>&1 &
elif command -v open >/dev/null 2>&1; then
  open http://localhost:3000 >/dev/null 2>&1 &
fi

# ── Keep script alive until Ctrl+C ───────────────────────────
wait

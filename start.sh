#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# PDF Master — One-Command Launcher (Linux / macOS)
# Usage: ./start.sh [--mode dev|prod] [--backend-port 8000] [--frontend-port 3000] [--skip-install]
# =============================================================================

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
VENV_DIR="$BACKEND_DIR/.venv"

MODE="dev"
BACKEND_PORT="8000"
FRONTEND_PORT="3000"
SKIP_INSTALL="false"

usage() {
  cat <<EOF
Usage: ./start.sh [options]

Options:
  --mode <dev|prod>        Run mode: dev (default) or prod
  --backend-port <port>    Backend FastAPI port (default: 8000)
  --frontend-port <port>   Frontend Next.js port (default: 3000)
  --skip-install           Skip automatic venv/pip/npm checks
  -h, --help               Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode)
      MODE="${2:-}"
      shift 2
      ;;
    dev|prod)
      MODE="$1"
      shift
      ;;
    --backend-port)
      BACKEND_PORT="${2:-}"
      shift 2
      ;;
    --frontend-port)
      FRONTEND_PORT="${2:-}"
      shift 2
      ;;
    --skip-install)
      SKIP_INSTALL="true"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "[PDF Master] Unknown option: $1" >&2
      usage
      exit 1
      ;;
  esac
done

if [[ "$MODE" != "dev" && "$MODE" != "prod" ]]; then
  echo "[PDF Master] Invalid mode '$MODE'. Expected 'dev' or 'prod'." >&2
  exit 1
fi

log_info() {
  printf '\033[0;36m[PDF Master]\033[0m %s\n' "$1"
}

# Load .env if present
if [[ -f "$ROOT_DIR/.env" ]]; then
  log_info "Loading environment variables from .env"
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env"
  set +a
fi

# Resolve Python interpreter (prefer 3.11)
PYTHON_BIN=""
if command -v python3.11 >/dev/null 2>&1; then
  PYTHON_BIN="python3.11"
elif command -v python3 >/dev/null 2>&1; then
  PYTHON_BIN="python3"
else
  echo "[PDF Master] Error: python3.11 or python3 not found on PATH." >&2
  exit 1
fi

VENV_PYTHON="$VENV_DIR/bin/python"
if [[ ! -x "$VENV_PYTHON" ]]; then
  if [[ "$SKIP_INSTALL" == "true" ]]; then
    echo "[PDF Master] Error: $VENV_PYTHON not found and --skip-install set." >&2
    exit 1
  fi
  log_info "Creating Python virtual environment at backend/.venv using $PYTHON_BIN..."
  "$PYTHON_BIN" -m venv "$VENV_DIR"
  log_info "Installing backend dependencies from requirements.txt..."
  "$VENV_PYTHON" -m pip install --upgrade pip
  "$VENV_PYTHON" -m pip install -r "$BACKEND_DIR/requirements.txt"
elif [[ "$SKIP_INSTALL" != "true" ]]; then
  if ! "$VENV_PYTHON" -c "import fastapi, uvicorn, fitz" >/dev/null 2>&1; then
    log_info "Installing missing backend dependencies..."
    "$VENV_PYTHON" -m pip install -r "$BACKEND_DIR/requirements.txt"
  fi
fi

if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
  if [[ "$SKIP_INSTALL" == "true" ]]; then
    echo "[PDF Master] Error: frontend/node_modules not found and --skip-install set." >&2
    exit 1
  fi
  log_info "Installing frontend npm dependencies..."
  (cd "$FRONTEND_DIR" && npm install)
fi

export BACKEND_INTERNAL_URL="http://127.0.0.1:${BACKEND_PORT}"
export NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-http://127.0.0.1:${BACKEND_PORT}}"

if [[ "$MODE" == "prod" ]]; then
  log_info "Building Next.js frontend for production..."
  (cd "$FRONTEND_DIR" && npm run build)
fi

BACKEND_PID=""
cleanup() {
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" >/dev/null 2>&1; then
    log_info "Stopping backend process (PID $BACKEND_PID)..."
    kill "$BACKEND_PID" >/dev/null 2>&1 || true
    wait "$BACKEND_PID" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT INT TERM

UVICORN_CMD=("$VENV_PYTHON" -m uvicorn app.main:app --host 127.0.0.1 --port "$BACKEND_PORT" --workers 1)
if [[ "$MODE" == "dev" ]]; then
  UVICORN_CMD+=(--reload)
fi

log_info "Starting FastAPI backend on http://127.0.0.1:${BACKEND_PORT} (${MODE} mode)..."
(cd "$BACKEND_DIR" && "${UVICORN_CMD[@]}") &
BACKEND_PID=$!

# Wait briefly for /api/health
HEALTH_URL="http://127.0.0.1:${BACKEND_PORT}/api/health"
READY="false"
for _ in $(seq 1 30); do
  if ! kill -0 "$BACKEND_PID" >/dev/null 2>&1; then
    echo "[PDF Master] Error: Backend process exited prematurely." >&2
    exit 1
  fi
  if "$VENV_PYTHON" -c "import urllib.request; urllib.request.urlopen('$HEALTH_URL', timeout=1)" >/dev/null 2>&1; then
    READY="true"
    break
  fi
  sleep 0.5
done

if [[ "$READY" == "true" ]]; then
  log_info "Backend healthy at $HEALTH_URL"
else
  log_info "Warning: Backend health check timed out after 15s; continuing anyway."
fi

log_info "Starting Next.js frontend on http://127.0.0.1:${FRONTEND_PORT} (${MODE} mode)..."
printf '\n  Frontend : http://127.0.0.1:%s\n  API Docs : http://127.0.0.1:%s/docs\n  Press Ctrl+C to stop both services.\n\n' "$FRONTEND_PORT" "$BACKEND_PORT"

cd "$FRONTEND_DIR"
if [[ "$MODE" == "prod" ]]; then
  exec npx next start -H 127.0.0.1 -p "$FRONTEND_PORT"
else
  exec npx next dev -H 127.0.0.1 -p "$FRONTEND_PORT"
fi

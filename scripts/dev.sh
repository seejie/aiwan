#!/usr/bin/env bash
# 同时启动后端 (FastAPI) 和前端 (Vite)，Ctrl+C 一并退出
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ -f .env ]; then set -a; . ./.env; set +a; fi
BACKEND_PORT="${BACKEND_PORT:-8787}"
FRONTEND_PORT="${FRONTEND_PORT:-5273}"

if [ ! -d backend/.venv ] || [ ! -d frontend/node_modules ]; then
  bash scripts/setup.sh
fi
[ -f frontend/public/geo/china.json ] || (cd frontend && npm run geo)

trap 'kill 0' EXIT INT TERM

(cd backend && .venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port "$BACKEND_PORT") &
(cd frontend && npm run dev -- --port "$FRONTEND_PORT" --strictPort) &

echo "后端:  http://127.0.0.1:$BACKEND_PORT  (接口文档 /docs)"
echo "前端:  http://localhost:$FRONTEND_PORT"
wait

#!/usr/bin/env bash
# 一键安装依赖：后端 venv + 前端 node_modules + 地图数据
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

[ -f .env ] || cp .env.example .env

echo "==> 安装后端依赖 (backend/.venv)"
[ -d backend/.venv ] || python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements-dev.txt

echo "==> 安装前端依赖"
(cd frontend && npm install)

if [ ! -f frontend/public/geo/china.json ]; then
  echo "==> 下载行政区划地图数据 (约 1–3 分钟)"
  (cd frontend && npm run geo)
fi
echo "完成。运行 scripts/dev.sh 启动开发环境。"

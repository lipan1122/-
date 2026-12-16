#!/usr/bin/env bash
# restart-dsh.sh — 一键重启 DeepSeek Harness（macOS / Linux 桌面）
# 用法: ./restart-dsh.sh
set -u

DIR="$(cd "$(dirname "$0")" && pwd)"
VERSION="$(python3 -c "import json;print(json.load(open('$DIR/package.json'))['version'])" 2>/dev/null || echo '?')"

if pgrep -f "DeepSeek Harness" >/dev/null 2>&1; then
  echo "==> 关闭 DeepSeek Harness"
  if command -v osascript >/dev/null 2>&1; then
    osascript -e 'quit app "DeepSeek Harness"' >/dev/null 2>&1 || true
  fi
  sleep 2
  pkill -f "DeepSeek Harness" >/dev/null 2>&1 || true
  sleep 1
fi

if command -v open >/dev/null 2>&1; then
  if ! open -a "DeepSeek Harness" >/dev/null 2>&1; then
    echo "未自动找到 DeepSeek Harness.app，请手动打开。"
  fi
else
  echo "非 macOS：请手动启动 DeepSeek Harness。"
fi

sleep 4
HOME_DSH="${DSH_HOME:-$HOME/.dsh}"
echo "RESTART-OK  插件 v$VERSION"
if [ -f "$HOME_DSH/dsh-genie-trace.log" ]; then
  echo "--- trace tail ---"
  tail -n 4 "$HOME_DSH/dsh-genie-trace.log"
fi

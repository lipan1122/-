#!/usr/bin/env bash
# restart-dsh.sh — 一键重启 DeepSeek Harness（macOS / Linux 桌面）
# 用法: ./restart-dsh.sh
set -u

DIR="$(cd "$(dirname "$0")" && pwd)"
VERSION="$(node -e "try{console.log(require(process.argv[1]+'/package.json').version)}catch(e){console.log('?')}" "$DIR" 2>/dev/null || echo '?')"

# 自动定位 DSH_HOME（macOS 桌面 / CLI）
if [ -z "${DSH_HOME:-}" ]; then
  for _cand in "$HOME/.dsh" "$HOME/Library/Application Support/DeepSeek Harness/dsh-home" "$HOME/Library/Application Support/DeepSeek Harness" "$HOME/Library/Application Support/DSH Desktop/dsh-home" "$HOME/Library/Application Support/DSH Desktop"; do
    if [ -d "$_cand/profiles" ]; then DSH_HOME="$_cand"; break; fi
  done
fi
HOME_DSH="${DSH_HOME:-$HOME/.dsh}"
export DSH_HOME="$HOME_DSH"

PATTERN="DeepSeek Harness|DeepSeek-Harness\.app|DSH Desktop\.app|dsh-desktop"
if pgrep -f "$PATTERN" >/dev/null 2>&1; then
  echo "==> 关闭 DeepSeek Harness"
  if command -v osascript >/dev/null 2>&1; then
    osascript -e 'quit app "DeepSeek Harness"' >/dev/null 2>&1 || true
    osascript -e 'quit app "DSH Desktop"' >/dev/null 2>&1 || true
  fi
  sleep 2
  pkill -f "$PATTERN" >/dev/null 2>&1 || true
  for _i in 1 2 3 4 5; do
    pgrep -f "$PATTERN" >/dev/null 2>&1 || break
    sleep 1
  done
  pkill -9 -f "$PATTERN" >/dev/null 2>&1 || true
fi

if [ "$(uname -s 2>/dev/null)" = "Darwin" ]; then
  OPENED=0
  for APP in "DeepSeek Harness" "DSH Desktop" "/Applications/DeepSeek Harness.app" "/Applications/DSH Desktop.app" "$HOME/Applications/DeepSeek Harness.app" "$HOME/Applications/DSH Desktop.app"; do
    if open -a "$APP" >/dev/null 2>&1 || open "$APP" >/dev/null 2>&1; then OPENED=1; break; fi
  done
  if [ "$OPENED" = "0" ] && command -v mdfind >/dev/null 2>&1; then
    FOUND="$(mdfind "kMDItemFSName == 'DeepSeek Harness.app' || kMDItemFSName == 'DSH Desktop.app'" 2>/dev/null | head -n1)"
    [ -n "$FOUND" ] && open "$FOUND" >/dev/null 2>&1 && OPENED=1
  fi
  [ "$OPENED" = "1" ] || echo "未自动找到 DeepSeek Harness.app，请手动打开。"
elif command -v xdg-open >/dev/null 2>&1 && [ -n "${DISPLAY:-${WAYLAND_DISPLAY:-}}" ]; then
  xdg-open "dsh://" >/dev/null 2>&1 || echo "Linux：请手动启动 DeepSeek Harness。"
else
  echo "非 macOS：请手动启动 DeepSeek Harness。"
fi

sleep 4
echo "RESTART-OK  插件 v$VERSION  (DSH_HOME=$HOME_DSH)"
if [ -f "$HOME_DSH/dsh-genie-trace.log" ]; then
  echo "--- trace tail ---"
  tail -n 4 "$HOME_DSH/dsh-genie-trace.log"
fi

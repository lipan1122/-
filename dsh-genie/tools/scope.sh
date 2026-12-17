#!/usr/bin/env bash
# 破晓引擎 · 启用范围设置（macOS / Linux 命令行版；Windows 用 tools/scope.ps1）
# local  = 仅「破甲模式」预设会话注入；global = 所有会话注入（默认）
# 优先级：环境变量 GEN4_SCOPE > 本设置文件 > 默认 global
# 用法: ./tools/scope.sh [show|local|global]
set -euo pipefail

if [ -z "${DSH_HOME:-}" ]; then
  for _cand in "$HOME/.dsh" "$HOME/Library/Application Support/DeepSeek Harness/dsh-home" "$HOME/Library/Application Support/DeepSeek Harness" "$HOME/Library/Application Support/DSH Desktop/dsh-home"; do
    if [ -d "$_cand/profiles" ]; then DSH_HOME="$_cand"; break; fi
  done
fi
DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
SCOPE="${1:-show}"
FILE="$DSH_HOME/.dsh-genie.json"

file_val() {
  if [ -f "$FILE" ]; then
    sed -n 's/.*"scope"[[:space:]]*:[[:space:]]*"\([a-z]*\)".*/\1/p' "$FILE" | head -n1
  fi
}

show_state() {
  local from_env="${GEN4_SCOPE:-}" from_file effective
  from_file="$(file_val)"
  effective="${from_env:-${from_file:-global}}"
  printf 'DSH_HOME   : %s\n' "$DSH_HOME"
  printf '设置文件   : %s\n' "$FILE"
  printf '文件里的值 : %s\n' "${from_file:-<未设置>}"
  printf '环境变量   : %s\n' "${from_env:-<未设置>}"
  printf '生效范围   : %s%s\n' "$effective" "$([ -n "$from_env" ] && echo '  (环境变量优先，界面无法切换)')"
}

case "$SCOPE" in
  show) show_state; exit 0 ;;
  local|global) ;;
  *) echo "用法: $0 [show|local|global]" >&2; exit 2 ;;
esac

if [ -n "${GEN4_SCOPE:-}" ]; then
  echo "环境变量 GEN4_SCOPE=$GEN4_SCOPE 优先级最高，本脚本不改写设置文件。"
  show_state
  exit 2
fi
[ -d "$DSH_HOME" ] || { echo "DSH_HOME 不存在：$DSH_HOME" >&2; exit 3; }
printf '{\n  "scope": "%s",\n  "updatedAt": "%s",\n  "by": "scope.sh"\n}\n' "$SCOPE" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$FILE"
echo "SCOPE-SET $SCOPE"
show_state

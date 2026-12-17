#!/usr/bin/env bash
# macos_setup.sh — 检查/安装 dsh-genie 在 macOS 上的可选外部 CLI（Homebrew）
# 用法: bash tools/macos_setup.sh [--check|--install]
set -u
MODE="${1:---check}"
FORMULAS=(hashcat john nmap sqlmap ffuf nuclei apktool jadx mitmproxy php)
CASKS=()
say() { printf '%s\n' "$*"; }
if ! command -v brew >/dev/null 2>&1; then
  if [ "$MODE" = "--install" ]; then
    say "未检测到 Homebrew。先安装：/bin/bash -c \"\$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)\""
    exit 3
  fi
  say "未检测到 Homebrew（--check 仅提示）。安装 Homebrew 后可自动安装可选 CLI。"
fi
missing=()
for f in "${FORMULAS[@]}"; do
  if command -v "$f" >/dev/null 2>&1; then say "[OK]   $f -> $(command -v "$f")"; else say "[MISS] $f"; missing+=("$f"); fi
done
if [ "${#missing[@]}" -eq 0 ]; then say "MACOS-DEPS-OK"; exit 0; fi
if [ "$MODE" = "--install" ]; then
  command -v brew >/dev/null 2>&1 || { say "brew 不存在，无法安装"; exit 3; }
  say "brew install ${missing[*]}"
  brew install "${missing[@]}" || exit 1
  say "MACOS-DEPS-INSTALLED"
else
  say "缺失 ${#missing[@]} 个可选 CLI；安装: bash tools/macos_setup.sh --install"
  say "说明: 插件核心（19 个 nv_* 工具 + 77 个脚本中的纯 Node/Python 脚本）不依赖这些 CLI；仅 nuclei/sqlmap/hashcat 等外部引擎需要。"
fi

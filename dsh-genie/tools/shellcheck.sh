#!/usr/bin/env bash
# tools/shellcheck.sh — 全量 shellcheck 入口；未安装 shellcheck 时回退 bash -n（CI 中先安装 shellcheck）
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 2
FILES=(install.sh uninstall.sh restart-dsh.sh tools/scope.sh tools/macos_setup.sh tools/shellcheck.sh tools/rea_setup.sh)
TARGETS=()
for f in "${FILES[@]}"; do [ -f "$f" ] && TARGETS+=("$f"); done
SC="${SHELLCHECK_BIN:-}"
if [ -z "$SC" ] && command -v shellcheck >/dev/null 2>&1; then SC="$(command -v shellcheck)"; fi
if [ -z "$SC" ] && [ -x node_modules/.bin/shellcheck ]; then SC="node_modules/.bin/shellcheck"; fi
if [ -z "$SC" ]; then
  echo "SHELLCHECK-NOT-FOUND: falling back to bash -n on ${#TARGETS[@]} scripts"
  for f in "${TARGETS[@]}"; do bash -n "$f" || exit 1; done
  echo "BASH-SYNTAX-OK (${#TARGETS[@]})"
  exit 0
fi
echo "shellcheck: $("$SC" --version | head -2 | tr '
' ' ')"
"$SC" -x -S "${SHELLCHECK_SEVERITY:-warning}" "${TARGETS[@]}"
rc=$?
if [ $rc -ne 0 ]; then echo "SHELLCHECK-FAIL (rc=$rc)"; exit $rc; fi
echo "SHELLCHECK-OK (${#TARGETS[@]} scripts)"

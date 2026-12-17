#!/usr/bin/env bash
# uninstall.sh — 卸载 dsh-genie（破晓引擎）
#
# 做三件事：删三处插件目录 → 摘掉 profile 依赖条目 → 提示重启。
# 不碰：sessions/、credentials、plugin-backups/、其他插件。
#
# 用法：
#   ./uninstall.sh
#   ./uninstall.sh -p desktop -n      # dry-run
#   ./uninstall.sh -P                 # 连 plugin-backups 一起清掉（不可恢复）
set -euo pipefail

PLUGIN="dsh-genie"
PROFILE="desktop"
DRY_RUN=0
PURGE_BACKUPS=0

say()  { printf '\n==> %s\n' "$*"; }
ok()   { printf '    [OK] %s\n' "$*"; }
warn() { printf '    [!]  %s\n' "$*"; }

while getopts ":p:nP" opt; do
  case "$opt" in
    p) PROFILE="$OPTARG" ;;
    n) DRY_RUN=1 ;;
    P) PURGE_BACKUPS=1 ;;
    *) ;;
  esac
done

if [ -z "${DSH_HOME:-}" ]; then
  for _cand in "$HOME/.dsh" "$HOME/Library/Application Support/DeepSeek Harness/dsh-home" "$HOME/Library/Application Support/DeepSeek Harness" "$HOME/Library/Application Support/DSH Desktop/dsh-home" "$HOME/Library/Application Support/DSH Desktop"; do
    if [ -d "$_cand/profiles" ]; then DSH_HOME="$_cand"; break; fi
  done
fi
DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
# shellcheck disable=SC2016  # 提示文案中 $HOME 为字面示例
[ -d "$DSH_HOME" ] || { printf '[X] DSH_HOME 不存在：%s（macOS 可用 DSH_HOME="$HOME/Library/Application Support/DeepSeek Harness/dsh-home"）\n' "$DSH_HOME" >&2; exit 3; }
DSH_HOME="$(cd "$DSH_HOME" && pwd)"
say "DSH_HOME = $DSH_HOME"

PROFILE_DIR="$DSH_HOME/profiles/$PROFILE"
PJ="$PROFILE_DIR/package.json"

say "清理 profile 依赖与 pnpm 锁文件"
if [ "$DRY_RUN" = "0" ] && [ -f "$PJ" ]; then
  if [ "$PROFILE" = "desktop" ]; then
    bundled_node=""; bundled_pnpm=""; deps="" pb=""
    for deps in "$DSH_HOME"/dsh-runtimes/*/dependencies; do
      [ -d "$deps" ] || continue
      if [ -z "$bundled_node" ]; then
        for nb in "$deps/node/bin/node" "$deps/node/node" "$deps/node.exe" "$deps/node/node.exe"; do
          if [ -x "$nb" ] || [ -f "$nb" ]; then bundled_node="$nb"; break; fi
        done
      fi
      if [ -z "$bundled_pnpm" ]; then
        for pb in "$deps/pnpm/bin/pnpm.mjs" "$deps/pnpm/bin/pnpm.cjs" "$deps/pnpm/bin/pnpm"; do
          if [ -f "$pb" ]; then bundled_pnpm="$pb"; break; fi
        done
      fi
      [ -n "$bundled_node" ] && [ -n "$bundled_pnpm" ] && break
    done
    if [ -n "$bundled_node" ] && [ -n "$bundled_pnpm" ]; then
      (cd "$PROFILE_DIR" && "$bundled_node" "$bundled_pnpm" remove "$PLUGIN" >/dev/null 2>&1) && ok "已通过 pnpm remove 移除 $PLUGIN" || true
    elif command -v pnpm >/dev/null 2>&1; then
      (cd "$PROFILE_DIR" && pnpm remove "$PLUGIN" >/dev/null 2>&1) && ok "已通过 pnpm remove 移除 $PLUGIN" || true
    elif command -v corepack >/dev/null 2>&1; then
      (cd "$PROFILE_DIR" && corepack pnpm remove "$PLUGIN" >/dev/null 2>&1) && ok "已通过 corepack pnpm remove 移除 $PLUGIN" || true
    fi
  elif command -v dsh >/dev/null 2>&1; then
    DSH_HOME="$DSH_HOME" dsh plugin --profile "$PROFILE" remove "$PLUGIN" >/dev/null 2>&1 && ok "已通过 dsh plugin remove 移除 $PLUGIN" || true
  fi
fi

if [ -f "$PJ" ]; then
  if grep -q "\"$PLUGIN\"" "$PJ"; then
    if [ "$DRY_RUN" = "1" ]; then
      ok "DRY-RUN 将从 package.json 移除 $PLUGIN"
    else
      cp "$PJ" "$PJ.bak-$(date +%Y%m%d-%H%M%S)"
      node_bin="${DSH_NODE_EXECUTABLE:-}"
      if [ -z "$node_bin" ]; then
        rt_node=""
        for deps in "$DSH_HOME"/dsh-runtimes/*/dependencies; do
          [ -d "$deps" ] || continue
          for nb in "$deps/node/bin/node" "$deps/node/node" "$deps/node.exe" "$deps/node/node.exe"; do
            if [ -x "$nb" ] || [ -f "$nb" ]; then rt_node="$nb"; break; fi
          done
          [ -n "$rt_node" ] && break
        done
        if [ -n "$rt_node" ]; then node_bin="$rt_node"; else node_bin="$(command -v node || true)"; fi
      fi
      if [ -n "$node_bin" ]; then
        "$node_bin" - "$PJ" "$PLUGIN" <<'NODE'
const fs = require('node:fs');
const file = process.argv[2];
const plugin = process.argv[3];
const json = JSON.parse(fs.readFileSync(file, 'utf8'));
for (const sec of ['dependencies', 'devDependencies', 'peerDependencies']) {
  if (json[sec] && Object.prototype.hasOwnProperty.call(json[sec], plugin)) delete json[sec][plugin];
}
if (json.dsh?.profile?.bundles && Array.isArray(json.dsh.profile.bundles)) {
  json.dsh.profile.bundles = json.dsh.profile.bundles.filter((x) => x !== plugin);
}
fs.writeFileSync(file, JSON.stringify(json, null, 2) + '\n');
NODE
        ok "已从 package.json 摘掉 $PLUGIN（已留 .bak）"
      elif command -v python3 >/dev/null 2>&1; then
        python3 - "$PJ" "$PLUGIN" <<'PY'
import json, sys
p, plugin = sys.argv[1], sys.argv[2]
with open(p, 'r', encoding='utf-8') as f:
    data = json.load(f)
for sec in ('dependencies', 'devDependencies', 'peerDependencies'):
    if isinstance(data.get(sec), dict):
        data[sec].pop(plugin, None)
bundles = data.get('dsh', {}).get('profile', {}).get('bundles')
if isinstance(bundles, list):
    data['dsh']['profile']['bundles'] = [x for x in bundles if x != plugin]
with open(p, 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
    f.write('\n')
PY
        ok "已从 package.json 摘掉 $PLUGIN（已留 .bak）"
      else
        warn "缺少 node/python3，跳过直接改写 package.json 以避免 JSON 格式破坏"
      fi
    fi
  else
    ok "package.json 中已无 $PLUGIN 残留"
  fi
else
  warn "profile package.json 不存在：$PJ"
fi

TARGETS=(
  "$DSH_HOME/plugins/$PLUGIN"
  "$DSH_HOME/node_modules/$PLUGIN"
  "$DSH_HOME/profiles/$PROFILE/node_modules/$PLUGIN"
)

say "删除安装目录"
for t in "${TARGETS[@]}"; do
  if [ -e "$t" ]; then
    if [ "$DRY_RUN" = "1" ]; then ok "DRY-RUN 将删除 $t"
    else rm -rf "$t"; ok "已删除 $t"; fi
  else
    ok "已清理或不存在：$t"
  fi
done

if [ "$PURGE_BACKUPS" = "1" ] && [ -d "$DSH_HOME/plugin-backups" ]; then
  if [ "$DRY_RUN" = "1" ]; then ok "DRY-RUN 将删除 plugin-backups"
  else rm -rf "$DSH_HOME/plugin-backups"; ok "已删除 plugin-backups"; fi
fi

printf '\n'
if [ "$DRY_RUN" = "1" ]; then
  printf 'DRY-RUN 完成，未改动任何文件。\n'
else
  printf 'UNINSTALL-OK：已卸载 %s（重启 DeepSeek Harness 后生效）\n' "$PLUGIN"
fi

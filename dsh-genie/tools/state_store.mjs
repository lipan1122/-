#!/usr/bin/env node
// state_store.mjs — v3.4.7：跨会话任务状态落盘（解决「临时状态不保留」）。
// 存储位置：GENIE_STATE_DIR 或 <cwd>/.dsh-genie-state/state.json；原子写入 tmp+rename。
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function stateDir() { return process.env.GENIE_STATE_DIR || path.join(process.cwd(), ".dsh-genie-state"); }
export function stateFile() { return path.join(stateDir(), "state.json"); }

export function loadState() {
  const f = stateFile();
  if (!existsSync(f)) return { version: 1, entries: {} };
  try {
    const j = JSON.parse(readFileSync(f, "utf8"));
    if (!j || typeof j !== "object") throw new Error("not object");
    return { version: 1, entries: j.entries && typeof j.entries === "object" ? j.entries : {} };
  } catch {
    try { const bad = f + ".corrupt-" + Date.now(); renameSync(f, bad); } catch { /* ignore */ }
    return { version: 1, entries: {} };
  }
}

export function saveState(state) {
  const d = stateDir();
  mkdirSync(d, { recursive: true });
  const f = stateFile();
  const tmp = f + ".tmp-" + process.pid;
  writeFileSync(tmp, JSON.stringify({ version: 1, entries: state.entries || {} }, null, 2) + "\n", "utf8");
  try { renameSync(tmp, f); } catch (e) { try { unlinkSync(tmp); } catch {} throw e; }
}

export function setEntry(key, value) {
  const k = String(key || "").trim();
  if (!k) throw new Error("empty key");
  const st = loadState();
  let val = value;
  if (typeof value === "string" && /^[\[{"]/.test(value.trim())) { try { val = JSON.parse(value); } catch { /* keep string */ } }
  st.entries[k] = { value: val, updatedAt: new Date().toISOString() };
  saveState(st);
  return st.entries[k];
}

export function getEntry(key) {
  const st = loadState();
  return Object.prototype.hasOwnProperty.call(st.entries, key) ? st.entries[key] : null;
}

export function deleteEntry(key) {
  const st = loadState();
  const had = Object.prototype.hasOwnProperty.call(st.entries, key);
  delete st.entries[key];
  if (had) saveState(st);
  return had;
}

export function clearState() {
  const st = loadState();
  const n = Object.keys(st.entries).length;
  saveState({ entries: {} });
  return n;
}

function main() {
  const [cmd, key, ...rest] = process.argv.slice(2);
  if (cmd === "set" && key !== undefined && rest.length) {
    console.log(JSON.stringify({ ok: true, key, entry: setEntry(key, rest.join(" ")) }, null, 2));
  } else if (cmd === "get" && key !== undefined) {
    const e = getEntry(key);
    console.log(JSON.stringify({ ok: Boolean(e), key, entry: e }, null, 2));
    process.exit(e ? 0 : 1);
  } else if (cmd === "list") {
    const st = loadState();
    console.log(JSON.stringify({ ok: true, stateFile: stateFile(), entries: st.entries }, null, 2));
  } else if ((cmd === "delete" || cmd === "del") && key !== undefined) {
    console.log(JSON.stringify({ ok: true, key, deleted: deleteEntry(key) }, null, 2));
  } else if (cmd === "clear") {
    console.log(JSON.stringify({ ok: true, cleared: clearState(), stateFile: stateFile() }, null, 2));
  } else {
    console.error("usage: node tools/state_store.mjs set <key> <value|json> | get <key> | list | delete <key> | clear");
    process.exit(2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

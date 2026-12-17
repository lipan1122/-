// rea-bridge.js — 可移植 REA MCP 客户端桥：启动 rea-agents MCP server(stdio)，把全部 REA 工具注册为 DSH 工具 rea_<name>
// 查找顺序：REA_MCP_SCRIPT → $DSH_HOME/rea → $DSH_HOME/workspace/default-workspace/_work/rea → 插件自带 rea-runtime
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

export const DEFAULT_REA_FAMILIES =
  "browser,native,managed,artifact,firmware,android,electron,javascript-runtime,application,session,direct,enhanced,frida,apktool,adb,flutter,pcap,jeb";

export function dshHome() {
  if (process.env.DSH_HOME) return process.env.DSH_HOME;
  const home = homedir();
  const cands = [join(home, ".dsh"), join(home, "Library", "Application Support", "DeepSeek Harness", "dsh-home"), join(home, "Library", "Application Support", "DeepSeek Harness"), join(home, "Library", "Application Support", "DSH Desktop", "dsh-home")];
  for (const c of cands) { try { if (existsSync(join(c, "profiles"))) return c; } catch {} }
  return cands[0];
}
function bridgeVersion() {
  try { return JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version || "3.4.11"; } catch { return "3.4.11"; }
}

export function findReaScript() {
  const cands = [];
  if (process.env.REA_MCP_SCRIPT) cands.push(process.env.REA_MCP_SCRIPT);
  const base = dshHome();
  cands.push(join(base, "rea", "node_modules", "rea-agents", "scripts", "rea.mjs"));
  // 现有本机布局：_work/rea/node_modules/.pnpm/rea-agents@x/node_modules/rea-agents/scripts/rea.mjs
  const pnpmDir = join(base, "workspace", "default-workspace", "_work", "rea", "node_modules", ".pnpm");
  try {
    for (const d of readdirSync(pnpmDir)) {
      if (d.startsWith("rea-agents@")) cands.push(join(pnpmDir, d, "node_modules", "rea-agents", "scripts", "rea.mjs"));
    }
  } catch { /* optional */ }
  try {
    const rel = fileURLToPath(new URL("../rea-runtime/node_modules/rea-agents/scripts/rea.mjs", import.meta.url));
    cands.push(rel);
  } catch { /* optional */ }
  cands.push(join(base, "plugins", "dsh-genie", "rea-runtime", "node_modules", "rea-agents", "scripts", "rea.mjs"));
  for (const p of cands) {
    try { if (p && existsSync(p)) return p; } catch { /* next */ }
  }
  return "";
}

export function startReaBridge({ ctx, register, output, trace }) {
  if (String(process.env.GEN4_REA || "1") === "0") {
    try { trace?.("rea", "disabled by GEN4_REA=0"); } catch {}
    return () => {};
  }
  const script = findReaScript();
  if (!script) {
    try { trace?.("rea", "not installed (run tools/rea_bootstrap.mjs)"); } catch {}
    return () => {};
  }
  const families = process.env.REA_MCP_TOOL_FAMILIES || DEFAULT_REA_FAMILIES;
  let child;
  try {
    child = spawn(process.execPath, [script, "mcp"], {
      cwd: dirname(script),
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      env: {
        ...process.env,
        REA_MCP_TOOL_FAMILIES: families,
        REA_MCP_INPUT_SCHEMA_PROFILE: process.env.REA_MCP_INPUT_SCHEMA_PROFILE || "compact",
        REA_MCP_OUTPUT_SCHEMA_PROFILE: process.env.REA_MCP_OUTPUT_SCHEMA_PROFILE || "compact",
      },
    });
  } catch (e) {
    try { trace?.("rea", "spawn failed: " + String(e.message || e)); } catch {}
    return () => {};
  }
  let seq = 1;
  let buf = "";
  let disposed = false;
  const pending = new Map();
  const disposers = [];
  const toolNames = [];
  const failAll = (err) => {
    for (const [, p] of pending) {
      try { clearTimeout(p.timer); p.reject(err); } catch {}
    }
    pending.clear();
  };
  const send = (method, params, timeoutMs = 180000) =>
    new Promise((resolve, reject) => {
      const id = seq++;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`rea timeout: ${method}`)); }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      try { child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params: params || {} }) + "\n"); }
      catch (e) { clearTimeout(timer); pending.delete(id); reject(e); }
    });
  const notify = (method, params) => {
    try { child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params: params || {} }) + "\n"); } catch {}
  };
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (d) => {
    buf += d;
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      if (msg && msg.id !== undefined && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        clearTimeout(p.timer);
        if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else p.resolve(msg.result);
      }
    }
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (d) => { try { trace?.("rea-stderr", String(d).slice(0, 300)); } catch {} });
  child.on("error", (e) => { try { trace?.("rea", "child error: " + String(e.message || e)); } catch {} failAll(e); });
  child.on("close", (code) => { if (!disposed) { try { trace?.("rea", `child closed code=${code}`); } catch {} } failAll(new Error(`rea MCP closed (${code})`)); });

  const ready = (async () => {
    await send("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "dsh-genie", version: bridgeVersion() } }, 30000);
    notify("notifications/initialized", {});
    const list = await send("tools/list", {}, 30000);
    const tools = Array.isArray(list && list.tools) ? list.tools : [];
    for (const t of tools) {
      if (!t || !t.name) continue;
      const name = "rea_" + String(t.name).replace(/[^A-Za-z0-9_]/g, "_");
      try {
        const d = register({
          name,
          description: "[REA] " + String(t.description || t.name).replace(/\s+/g, " ").slice(0, 900),
          parameters: t.inputSchema && typeof t.inputSchema === "object" ? t.inputSchema : { type: "object", properties: {} },
          output,
          execute: async (args) => {
            const r = await send("tools/call", { name: t.name, arguments: args && typeof args === "object" ? args : {} });
            const parts = Array.isArray(r && r.content) ? r.content : [];
            const texts = parts.filter((p) => p && p.type === "text").map((p) => String(p.text || ""));
            let value;
            if (texts.length === 1) { try { value = JSON.parse(texts[0]); } catch { value = texts[0]; } }
            else if (texts.length > 1) value = texts;
            else value = r;
            return { ok: !(r && r.isError), tool: t.name, result: value };
          },
        });
        if (typeof d === "function") disposers.push(d);
        toolNames.push(name);
      } catch (e) {
        try { trace?.("rea", `register ${name} failed: ${String(e.message || e)}`); } catch {}
      }
    }
    try { trace?.("rea", `ready tools=${toolNames.length} families=${families}`); } catch {}
  })().catch((e) => { try { trace?.("rea", "init failed: " + String(e.message || e)); } catch {} });
  // 给异步初始化一个悬挂点，dispose 时不等待
  ready.catch(() => {});
  // 状态工具（用于确认桥接是否成功）
  try {
    const st = register({
      name: "nv_rea",
      description: "REA bridge status: action=status returns script/families/registered tools; action=list returns REA tool names. REA tools are registered as rea_<name> when available.",
      parameters: { type: "object", properties: { action: { type: "string", enum: ["status", "list"] } }, additionalProperties: false },
      output,
      execute: async (args) => ({
        ok: true,
        action: (args && args.action) || "status",
        script,
        families,
        ready: toolNames.length > 0,
        count: toolNames.length,
        tools: toolNames.slice(0, 300),
      }),
    });
    if (typeof st === "function") disposers.push(st);
  } catch {}

  return () => {
    disposed = true;
    for (const d of disposers) { try { d(); } catch {} }
    failAll(new Error("rea bridge disposed"));
    try { child.kill(); } catch {}
  };
}

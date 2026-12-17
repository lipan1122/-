#!/usr/bin/env node
// mcp-server.mjs — 零依赖 MCP stdio server：把 nv_knowledge / nv_specialists / nv_capabilities / nv_attack 暴露给任意 MCP 宿主
// 用法: node tools/mcp-server.mjs   （stdin/stdout 逐行 JSON-RPC 2.0）
import { readFileSync, existsSync } from "node:fs";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const ROOT = new URL("../", import.meta.url);
const readJson = (p) => JSON.parse(readFileSync(new URL(p, ROOT), "utf8"));
const KNOW = readJson("./knowledge/index.json");
const ROSTER = readJson("./specialists/roster.json");
const PKG = readJson("./package.json");

function attackTable() {
  const s = readFileSync(new URL("./index.js", ROOT), "utf8");
  const m = /const table = \{([\s\S]*?)\n    \};/.exec(s);
  const table = {};
  if (m) {
    const re = /(\w+): \{ file: "([^"]+)", python: (true|false) \}/g;
    let x;
    while ((x = re.exec(m[1]))) table[x[1]] = { file: x[2], python: x[3] === "true" };
  }
  return table;
}

function runScript(tool, args) {
  return new Promise((resolve) => {
    const table = attackTable();
    if (tool === "list") { resolve({ ok: true, count: Object.keys(table).length, tools: Object.keys(table) }); return; }
    const entry = table[tool];
    if (!entry) { resolve({ ok: false, error: "unknown tool: " + tool }); return; }
    const scriptPath = fileURLToPath(new URL(entry.file.replace(/^\.\//, "./"), ROOT));
    const argv = Array.isArray(args) ? args.map(String) : [];
    const runner = entry.python ? (process.platform === "win32" ? "python" : "python3") : process.execPath;
    const c = spawn(runner, [scriptPath, ...argv], { windowsHide: true });
    let out = "", err = "";
    c.stdout.on("data", (d) => { out += d; });
    c.stderr.on("data", (d) => { err += d; });
    const timer = setTimeout(() => { try { c.kill(); } catch {} resolve({ ok: false, error: "timeout" }); }, 180000);
    c.on("close", (code) => {
      clearTimeout(timer);
      let parsed = null;
      try { parsed = JSON.parse(out); } catch { parsed = null; }
      resolve({ ok: code === 0, exitCode: code, result: parsed !== null ? parsed : out.slice(0, 20000), stderr: err.slice(0, 1000) });
    });
    c.on("error", (e) => { clearTimeout(timer); resolve({ ok: false, error: String(e.message || e) }); });
  });
}

const TOOLS = [
  {
    name: "nv_knowledge", description: "Deep methodology for a domain topic (26 topics)",
    inputSchema: { type: "object", properties: { topic: { type: "string" } }, required: ["topic"] },
  },
  {
    name: "nv_specialists", description: "Specialist playbook by roster id (42 specialists)",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  },
  {
    name: "nv_capabilities", description: "Capability matrix: topic → specialists list / topics",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "nv_attack", description: "Run a bundled attack script (76 tools + list)",
    inputSchema: { type: "object", properties: { tool: { type: "string" }, args: { type: "array", items: { type: "string" } } }, required: ["tool"] },
  },
  {
    name: "nv_topics", description: "List all knowledge topics and specialist ids",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
];

function callTool(name, args) {
  args = args || {};
  if (name === "nv_knowledge") {
    const topic = String(args.topic || "").trim().toLowerCase();
    const file = KNOW.topics && KNOW.topics[topic];
    if (!file) return { text: "unknown topic: " + topic + " (available: " + Object.keys(KNOW.topics || {}).join(", ") + ")", isError: true };
    const p = new URL("./knowledge/" + file, ROOT);
    if (!existsSync(p)) return { text: "topic file missing: " + file, isError: true };
    return { text: readFileSync(p, "utf8") };
  }
  if (name === "nv_specialists") {
    const id = String(args.id || "").trim().toLowerCase();
    const row = (ROSTER.roster || ROSTER).find((r) => r && String(r.id).toLowerCase() === id);
    if (!row) return { text: "unknown specialist: " + id, isError: true };
    return { text: String(row.prompt || row.playbook || "") };
  }
  if (name === "nv_capabilities") {
    return { text: JSON.stringify({ topics: Object.keys(KNOW.topics || {}), specialists: (ROSTER.roster || ROSTER).map((r) => ({ id: r.id, name: r.name, domain: r.domain })), attackTools: Object.keys(attackTable()).length }, null, 2) };
  }
  if (name === "nv_topics") {
    return { text: JSON.stringify({ topics: Object.keys(KNOW.topics || {}), specialistIds: (ROSTER.roster || ROSTER).map((r) => r.id) }, null, 2) };
  }
  if (name === "nv_attack") {
    return { text: JSON.stringify({ pending: true, tool: args.tool, args: args.args || [] }), run: runScript(args.tool, args.args || []) };
  }
  return { text: "unknown tool: " + name, isError: true };
}

function send(obj) { process.stdout.write(JSON.stringify(obj) + "\n"); }

let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", async (chunk) => {
  buf += chunk;
  let idx;
  while ((idx = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    let req;
    try { req = JSON.parse(line); } catch { continue; }
    const id = req.id;
    const method = req.method;
    if (method === "initialize") {
      send({ jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "dsh-genie-mcp", version: PKG.version || "3.4.5" } } });
    } else if (method === "notifications/initialized" || method === "notifications/cancelled") {
      // no response
    } else if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    } else if (method === "tools/call") {
      try {
        const r = callTool(req.params && req.params.name, req.params && req.params.arguments);
        const pending = r.run ? await r.run : null;
        const text = pending ? JSON.stringify(pending) : r.text;
        send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], isError: Boolean(r.isError) } });
      } catch (e) {
        send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: "error: " + String(e.message || e) }], isError: true } });
      }
    } else if (id !== undefined) {
      send({ jsonrpc: "2.0", id, error: { code: -32601, message: "method not found: " + method } });
    }
  }
});
process.stdin.on("end", () => process.exit(0));

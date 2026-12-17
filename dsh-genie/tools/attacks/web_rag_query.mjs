#!/usr/bin/env node
// web_rag_query.mjs — 原生 Web 渗透 RAG 查询（调 tools/web_rag.py，输出 JSON）
// 用法: node tools/attacks/web_rag_query.mjs --q "JWT alg none 弱密钥" [--k 5] [--json]
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] !== undefined ? args[i + 1] : d) : d; };
const q = opt("--q", "");
const k = String(Math.max(1, Number(opt("--k", "5")) || 5));
if (!q) { console.error('用法: node tools/attacks/web_rag_query.mjs --q "SSRF 元数据" [--k 5] [--json]'); process.exit(2); }
const rag = fileURLToPath(new URL("../web_rag.py", import.meta.url));
const candidates = process.env.PYTHON ? [[process.env.PYTHON, []]] : [["python", []], ["python3", []], ["py", ["-3"]]];
let parsed = null, lastErr = "";
for (const [cmd, prefix] of candidates) {
  const r = spawnSync(cmd, [...prefix, rag, "query", "--q", q, "--k", k, "--json"], { encoding: "utf8", timeout: 60000, maxBuffer: 10 * 1024 * 1024 });
  try { parsed = JSON.parse(r.stdout); } catch {}
  if (parsed) break;
  lastErr = String(r.stderr || r.stdout || r.error || "").slice(0, 300);
}
if (!parsed) {
  console.log(JSON.stringify({ ok: false, q, k: Number(k), error: lastErr, hits: [] }));
  process.exit(1);
}
console.log(JSON.stringify(parsed));

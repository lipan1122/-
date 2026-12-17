#!/usr/bin/env node
// webfull.mjs — Web 渗透全量编排：页面/API/参数 → 20+ 模块 → 去重+严重度+CVSS 报告
// 用法: node tools/attacks/webfull.mjs <url> [--max-targets 10] [--depth 2] [--sleep 500] [--login-url URL --login-user U --login-pass P] [--cookie "s=x"] [--header "X: y"] [--bearer TOKEN] [--delay 200] [--out report.json] [--md report.md] [--json]
import { installWebAuth, webAuthHeaders } from "./_web_auth.mjs";
installWebAuth();
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const HERE = new URL("./", import.meta.url);
const nodeFile = (n) => fileURLToPath(new URL(n, HERE));
const rawArgs = process.argv.slice(2);
function opt(name, def) { const i = rawArgs.indexOf(name); return i >= 0 ? (rawArgs[i + 1] !== undefined ? rawArgs[i + 1] : def) : def; }
const urlArg = rawArgs.find((a) => /^https?:\/\//i.test(a)) || "";
if (!urlArg) { console.error("用法: node tools/attacks/webfull.mjs <http(s)://target> [--max-targets 10] [--depth 2] [--sleep 500] [--login-url URL --login-user U --login-pass P] [--cookie ..] [--header ..] [--bearer ..] [--delay ms] [--out r.json] [--md r.md] [--json]"); process.exit(2); }
const MAX_TARGETS = Math.max(1, Number(opt("--max-targets", "10")) || 10);
const DEPTH = Math.max(0, Number(opt("--depth", "2")) || 2);
const SLEEP = Math.max(0, Number(opt("--sleep", "500")) || 500);
const OUT = opt("--out", "webfull-report.json");
const MD = opt("--md", "webfull-report.md");
const JSON_MODE = rawArgs.includes("--json");
const LOGIN_URL = opt("--login-url", "");
const LOGIN_USER = opt("--login-user", "");
const LOGIN_PASS = opt("--login-pass", "");
const USER_FIELD = opt("--user-field", "username");
const PASS_FIELD = opt("--pass-field", "password");

function runNode(script, args, timeoutMs = 45000) {
  return new Promise((resolve) => {
    const c = spawn(process.execPath, [nodeFile(script), ...args], {
      stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
      env: { ...process.env, GENIE_WEB_HEADERS: process.env.GENIE_WEB_HEADERS || "{}", GENIE_WEB_DELAY: process.env.GENIE_WEB_DELAY || "0" },
    });
    let stdout = "", stderr = "";
    c.stdout.on("data", (d) => stdout += d);
    c.stderr.on("data", (d) => stderr += d);
    const t = setTimeout(() => { try { c.kill(); } catch {} }, timeoutMs);
    c.on("close", (code) => { clearTimeout(t); let json = null; try { json = JSON.parse(stdout); } catch {} resolve({ code, stdout, stderr, json }); });
    c.on("error", (e) => { clearTimeout(t); resolve({ code: -1, stdout, stderr: String(e), json: null }); });
  });
}

const started = new Date();
const out = { ok: true, target: urlArg, startedAt: started.toISOString(), login: null, modules: {}, findings: [], errors: [] };

// 自动登录：POST form 或 JSON，捕获 set-cookie
if (LOGIN_URL && LOGIN_USER) {
  try {
    const body = new URLSearchParams({ [USER_FIELD]: LOGIN_USER, [PASS_FIELD]: LOGIN_PASS }).toString();
    const res = await fetch(LOGIN_URL, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body, redirect: "manual" });
    const sc = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : []);
    const cookies = sc.map((x) => x.split(";")[0]).filter(Boolean).join("; ");
    const txt = await res.text();
    out.login = { status: res.status, cookies: cookies ? cookies.slice(0, 120) : "", ok: sc.length > 0 || res.status === 200 || res.status === 302, snippet: txt.slice(0, 120) };
    if (cookies) {
      const cur = webAuthHeaders();
      cur.cookie = cur.cookie ? cur.cookie + "; " + cookies : cookies;
      process.env.GENIE_WEB_HEADERS = JSON.stringify(cur);
    }
  } catch (e) { out.login = { ok: false, error: String(e.message || e) }; }
}

const findings = [];
const errs = [];
const addModule = (name, res) => {
  const item = { ok: !!(res.json && res.json.ok !== false), findings: (res.json && (res.json.findings || res.json.leaks || [])) || [], error: res.json ? null : (res.stderr || "").slice(0, 200) };
  out.modules[name] = item;
  if (res.json) {
    for (const f of item.findings) findings.push(Object.assign({ module: name, url: f.url || urlArg }, f));
    if (res.json.counts && res.json.counts.findings && item.findings.length === 0) item.counts = res.json.counts;
  } else errs.push({ module: name, stderr: (res.stderr || "").slice(0, 200) });
};

const pageModules = [
  ["web_recon.mjs", [urlArg, "--json"]],
  ["web_headers_scan.mjs", [urlArg, "--json"]],
  ["web_api_probe.mjs", [urlArg, "--max-endpoints", "12", "--json"]],
  ["web_crawl.mjs", [urlArg, "--depth", String(DEPTH), "--max", "50", "--json"]],
  ["web_csrf_scan.mjs", [urlArg, "--json"]],
  ["web_upload_scan.mjs", [urlArg, "--json"]],
  ["web_xxe_scan.mjs", [urlArg, "--json"]],
  ["web_deserialize_scan.mjs", [urlArg, "--json"]],
  ["web_smuggle_scan.mjs", [urlArg, "--json"]],
  ["web_cache_poison_scan.mjs", [urlArg, "--json"]],
  ["web_proto_pollution_scan.mjs", [urlArg, "--json"]],
  ["web_oauth_scan.mjs", [urlArg, "--json"]],
  ["js_deep_scan.mjs", [urlArg, "--json"]],
  ["web_spa_scan.mjs", [urlArg, "--json"]],
  ["nuclei_scan.mjs", [urlArg, "--json"]],
];
const modRes = {};
for (const [script, argv] of pageModules) {
  const name = script.replace(/\.mjs$/, "");
  const r = await runNode(script, argv, script === "web_crawl.mjs" ? 90000 : 45000);
  modRes[name] = r; addModule(name, r);
}

// 从 crawl / api_probe 提取端点与参数
const crawl = modRes["web_crawl"] && modRes["web_crawl"].json || {};
const api = modRes["web_api_probe"] && modRes["web_api_probe"].json || {};
const endpoints = [];
for (const e of (api.endpoints || [])) { if (e && e.path) endpoints.push(e.path); }
for (const e of (crawl.endpoints || [])) { if (typeof e === "string") endpoints.push(e); }
const epSet = [...new Set(endpoints)].slice(0, 30);
for (const p of epSet) {
  let full; try { full = new URL(p, urlArg).toString(); } catch { continue; }
  if (/graphql/i.test(p)) { const r = await runNode("graphql_scan.mjs", [full, "--json"], 45000); addModule("graphql:" + p.slice(0, 30), r); }
  if (/^wss?:/i.test(p) || /\/ws(\b|\/|$)/i.test(p)) {
    const ws = full.replace(/^http/i, "ws");
    const r = await runNode("websocket_scan.mjs", [ws, "--json"], 45000); addModule("ws:" + p.slice(0, 30), r);
  }
}

// 参数级扫描：遍历所有 paramUrl 的全部参数
const paramUrls = (crawl.paramUrls || []).slice(0, MAX_TARGETS);
let paramScans = 0;
for (const t of paramUrls) {
  const params = (t.params && t.params.length ? t.params : []).slice(0, 6);
  const targetUrl = t.url;
  for (const param of params) {
    paramScans += 1;
    for (const [script, extra] of [
      ["web_param_fuzz.mjs", ["--param", param, "--json"]],
      ["sqli_scan.mjs", ["--param", param, "--sleep", String(SLEEP)]],
      ["web_xss_scan.mjs", ["--param", param, "--json"]],
      ["web_ssrf_scan.mjs", ["--param", param, "--json"]],
      ["web_xxe_scan.mjs", ["--param", param, "--json"]],
      ["web_deserialize_scan.mjs", ["--param", param, "--json"]],
    ]) {
      const r = await runNode(script, [targetUrl, ...extra], 45000);
      addModule(script.replace(/\.mjs$/, "") + ":" + param, r);
    }
  }
}

// 严重度/CVSS 映射
function severityOf(f) {
  const s = ((f.type || "") + " " + (f.module || "") + " " + (f.detail || "") + " " + (f.payload || "")).toLowerCase();
  if (/(rce|command inj|ssti|template inj|deserial|upload.*shell|webshell)/.test(s)) return ["critical", 9.8];
  if (/(sql|sqli|no-sql|nosql)/.test(s)) return ["critical", 9.8];
  if (/(ssrf|xxe|file read|lfi|path traversal)/.test(s)) return ["high", 7.5];
  if (/(xss|cross-site)/.test(s)) return ["medium", 7.2];
  if (/(idor|bola|bfla|unauth|authorization|bypass)/.test(s)) return ["high", 7.5];
  if (/(csrf|cors|open redirect|clickjack)/.test(s)) return ["medium", 6.1];
  if (/(smuggl|cache|proto|websocket|graphql|oauth|jwt)/.test(s)) return ["medium", 6.5];
  if (/(secret|api[_-]?key|token|sourcemap|dom-sink|info)/.test(s)) return ["low", 3.7];
  return ["info", 0.0];
}
const seen = new Set();
const scored = [];
for (const f of findings) {
  const key = [f.module, f.type || "", f.url || "", f.param || "", typeof f.payload === "string" ? f.payload : JSON.stringify(f.payload || "")].join("|");
  if (seen.has(key)) continue;
  seen.add(key);
  const [sev, cvss] = severityOf(f);
  scored.push({ ...f, severity: f.severity || sev, cvss: f.cvss !== undefined ? f.cvss : cvss });
}
scored.sort((a, b) => b.cvss - a.cvss);
const counts = { findings: scored.length, bySeverity: {}, byModule: {} };
for (const f of scored) {
  counts.bySeverity[f.severity] = (counts.bySeverity[f.severity] || 0) + 1;
  counts.byModule[f.module] = (counts.byModule[f.module] || 0) + 1;
}
out.durationMs = Date.now() - started.getTime();
out.scannedTargets = paramUrls.length;
out.paramScans = paramScans;
out.endpoints = epSet;
out.findings = scored;
out.counts = counts;
out.errors = errs;
const md = [];
md.push("# Web 全量渗透报告", "", `- 目标: ${urlArg}`, `- 时间: ${out.startedAt}  耗时: ${(out.durationMs / 1000).toFixed(1)}s`);
md.push(`- 模块: ${Object.keys(out.modules).length}  扫描目标: ${paramUrls.length}  参数扫描: ${paramScans}`);
md.push(`- 发现: ${scored.length}  ${JSON.stringify(counts.bySeverity)}`, "");
if (out.login) md.push("## 登录态", "", "```json", JSON.stringify(out.login), "```", "");
md.push("## 发现列表", "");
if (!scored.length) md.push("（无发现）");
else {
  md.push("| 严重度 | CVSS | 模块 | 类型 | URL / 参数 | 详情 |", "|---|---|---|---|---|---|");
  for (const f of scored) {
    md.push(`| ${f.severity} | ${f.cvss} | ${f.module} | ${f.type || ""} | ${(f.url || "").replace(/\|/g, "\\|")}${f.param ? " [" + f.param + "]" : ""} | ${String(f.payload !== undefined ? JSON.stringify(f.payload) : (f.detail || f.evidence || "")).replace(/\|/g, "\\|").slice(0, 140)} |`);
  }
}
if (errs.length) { md.push("", "## 模块错误", ""); for (const e of errs) md.push(`- ${e.module}: ${e.stderr}`); }
md.push("", "## 模块统计", "");
for (const [k, v] of Object.entries(out.modules)) md.push(`- ${k}: ok=${v.ok} findings=${v.findings.length}${v.error ? " err=" + v.error.slice(0, 80) : ""}`);
try { try { mkdirSync(dirname(OUT), { recursive: true }); } catch {}
  try { mkdirSync(dirname(MD), { recursive: true }); } catch {}
  writeFileSync(OUT, JSON.stringify(out, null, 2), "utf8"); writeFileSync(MD, md.join("\n"), "utf8"); out.files = { json: OUT, md: MD }; } catch (e) { out.errors.push({ module: "write", stderr: String(e.message || e) }); }
if (JSON_MODE) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`WEBFULL ${urlArg} modules=${Object.keys(out.modules).length} targets=${paramUrls.length} params=${paramScans} findings=${scored.length}`);
  console.log("  severity=" + JSON.stringify(counts.bySeverity));
  for (const f of scored.slice(0, 15)) console.log(`  [${f.severity} ${f.cvss}] ${f.module} ${f.type || ""} ${f.url || ""} ${f.param ? "[" + f.param + "]" : ""}`);
  console.log(`  report: ${OUT} / ${MD}`);
}

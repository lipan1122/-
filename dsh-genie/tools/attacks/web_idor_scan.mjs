#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// web_idor_scan.mjs — IDOR/BOLA 枚举：替换 URL 末段数字或 query 参数，比对响应差异
// 用法: node tools/attacks/web_idor_scan.mjs "http://t/api/users/1" [--ids 1,2,3,4,5] [--header "Cookie: session=x"] [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
function parseArgs(argv) {
  const o = { url: "", ids: "1,2,3,4,5,6,7,8,9,10", headers: [], json: false };
  const a = argv.slice(2);
  for (let i = 0; i < a.length; i += 1) {
    const t = a[i];
    if (t === "--ids") o.ids = a[++i] || o.ids;
    else if (t === "--header") o.headers.push(a[++i] || "");
    else if (t === "--json") o.json = true;
    else if (!t.startsWith("--") && !o.url) o.url = t;
  }
  return o;
}
const args = parseArgs(process.argv);
if (!args.url) {
  console.error("用法: node tools/attacks/web_idor_scan.mjs <url-with-id> [--ids 1,2,3] [--header \"Cookie: s=x\"] [--json]");
  process.exit(2);
}
let base;
try { base = new URL(args.url); } catch { console.error("invalid url"); process.exit(2); }
const headers = { "user-agent": UA };
for (const h of args.headers) {
  const i = h.indexOf(":");
  if (i > 0) headers[h.slice(0, i).trim()] = h.slice(i + 1).trim();
}
const ids = args.ids.split(",").map((s) => s.trim()).filter(Boolean);

function urlFor(id) {
  // 1) query param has numeric value → replace first numeric param
  for (const [k, v] of base.searchParams) {
    if (/^\d+$/.test(v)) {
      const u = new URL(base.toString());
      u.searchParams.set(k, id);
      return { u: u.toString(), target: "query:" + k };
    }
  }
  // 2) last path segment numeric → replace
  const parts = base.pathname.split("/");
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (/^\d+$/.test(parts[i]) || /^[0-9a-f]{8,}$/i.test(parts[i])) {
      const u = new URL(base.toString());
      const p2 = parts.slice();
      p2[i] = id;
      u.pathname = p2.join("/");
      return { u: u.toString(), target: "path-segment:" + i };
    }
  }
  // 3) last segment ends with digits (e.g. user-1)
  const last = parts[parts.length - 1];
  const m = /^(.*?)(\d+)$/.exec(last);
  if (m) {
    const u = new URL(base.toString());
    const p2 = parts.slice();
    p2[p2.length - 1] = m[1] + id;
    u.pathname = p2.join("/");
    return { u: u.toString(), target: "path-suffix:" + m[1] };
  }
  return { u: base.toString(), target: "" };
}

async function fetchOne(u) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch(u, { headers, redirect: "manual", signal: ctl.signal });
    const text = await res.text();
    return { ok: true, status: res.status, text: text || "" };
  } catch (e) {
    return { ok: false, status: 0, text: "", error: String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
  }
}

const rows = [];
const findings = [];
let baseRow = null;
for (const id of ids) {
  const { u, target } = urlFor(id);
  if (!target) {
    console.error("URL 里找不到数字 id（路径或 query）；请直接传带数字的 URL，例如 /api/users/1 或 /api/user?id=1");
    process.exit(2);
  }
  const r = await fetchOne(u);
  const row = { id, url: u, target, status: r.status, length: r.text.length, hash: r.text ? r.text.length + ":" + r.text.slice(0, 40) : "" };
  rows.push(row);
  if (!baseRow) baseRow = row;
  else if (r.ok && r.status >= 200 && r.status < 300 && r.text.length > 0 && row.hash !== baseRow.hash && baseRow.status >= 200 && baseRow.status < 300) {
    const f = { type: "idor-candidate", id, url: u, status: r.status, length: r.text.length, evidence: r.text.replace(/\s+/g, " ").slice(0, 120) };
    findings.push(f);
  }
}
const out = { url: args.url, ids: ids.length, baseline: baseRow, rows, findings, verdict: findings.length ? "idor-candidate" : "no-finding" };
if (args.json) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`IDOR-SCAN ${args.url} ids=${ids.length} findings=${findings.length}`);
  for (const r of rows) console.log(`  ${r.status} len=${r.length} id=${r.id}`);
  for (const f of findings) console.log(`  [HIT?] id=${f.id} status=${f.status} len=${f.length} ${f.evidence}`);
}
process.exit(0);

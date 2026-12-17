#!/usr/bin/env node
// licflow.mjs — 卡密破解全链路编排：页面/JS 自动发现卡密接口+字段 → 调 cardkey_scan；本地文件/目录 → liclocate
// 用法: node tools/attacks/licflow.mjs <http(s)://page|file/dir> [--field card] [--json] [--dry-run]
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
const HERE = new URL("./", import.meta.url);
const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
const jsonMode = args.includes("--json");
const dryRun = args.includes("--dry-run");
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] || d) : d; };
if (!target) { console.error("用法: node tools/attacks/licflow.mjs <http(s)://page|file|dir> [--field card] [--json] [--dry-run]"); process.exit(2); }

function run(cmd, argv, timeout = 120000) {
  return new Promise((resolve) => {
    const c = spawn(cmd, argv, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let out = "", err = "";
    c.stdout.on("data", (d) => out += d); c.stderr.on("data", (d) => err += d);
    const t = setTimeout(() => { try { c.kill(); } catch {} }, timeout);
    c.on("close", (code) => { clearTimeout(t); let j = null; try { j = JSON.parse(out); } catch {} resolve({ code, stdout: out, stderr: err, json: j }); });
    c.on("error", (e) => { clearTimeout(t); resolve({ code: -1, stdout: out, stderr: String(e), json: null }); });
  });
}

const out = { ok: true, target, kind: "", discovered: null, result: null, actions: [] };
if (/^https?:\/\//i.test(target)) {
  out.kind = "web";
  const base = new URL(target).origin;
  let html = "";
  try { const r = await fetch(target, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(12000) }); html = await r.text(); } catch {}
  const scripts = [];
  const sr = /<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi; let m;
  while ((m = sr.exec(html))) { try { scripts.push(new URL(m[1], target).toString()); } catch {} }
  let jsText = html;
  for (const s of scripts.slice(0, 6)) {
    try { const r = await fetch(s, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(12000) }); if (r.ok) jsText += "\n" + await r.text(); } catch {}
  }
  const epRe = /["'`](\/(?:api\/)?[A-Za-z0-9_\-./]*(?:card|license|activate|activation|redeem|verify|vip|cdkey)[A-Za-z0-9_\-./?=&:]*)/gi;
  const eps = new Set();
  while ((m = epRe.exec(jsText))) { eps.add(m[1]); }
  const fieldRe = /\b(card|cardKey|cardNo|cardCode|license|licenseKey|serial|cdkey|redeemCode|code)\b\s*[:=]/gi;
  const fields = new Set();
  while ((m = fieldRe.exec(jsText))) fields.add(m[1]);
  const endpoints = [...eps].slice(0, 5);
  const field = opt("--field", "") || ([...fields][0] || "card");
  out.discovered = { scripts: scripts.slice(0, 6), endpoints, fields: [...fields], field };
  if (endpoints.length === 0) { out.ok = true; out.actions.push("未从页面/JS 发现卡密接口；用 --dry-run 查看提取结果，或直接传接口 URL 给 cardkey_scan"); }
  else {
    const apiUrl = base + endpoints[0];
    out.actions.push("测试接口: " + apiUrl + "  字段: " + field);
    if (dryRun) {
      out.planned = { cmd: "cardkey_scan.mjs", args: [apiUrl, "--field", field, "--json"] };
    } else {
      const node = process.execPath;
      const r = await run(node, [fileURLToPath(new URL("cardkey_scan.mjs", HERE)), apiUrl, "--field", field, "--json"], 180000);
      out.result = r.json || r.stdout.slice(0, 4000);
    }
  }
} else {
  out.kind = "file";
  if (dryRun) {
    out.planned = { cmd: "license_locate.py", args: [target, "--json"] };
  } else {
    const r = await run("python", [fileURLToPath(new URL("license_locate.py", HERE)), target, "--json"], 60000);
    out.result = r.json || r.stdout.slice(0, 4000);
    if (/\.asar$/i.test(target)) out.actions.push("asar 输入：改用 nv_attack electronlic <asar> --json 扫描/补丁");
    if (/\.apk$/i.test(target)) out.actions.push("APK 输入：nv_attack apklic <apk> --dry-run / --apply");
    if (/\.exe$/i.test(target)) out.actions.push("PE 输入：liclocate 给出偏移后 nv_attack patch --offset --expect --bytes");
  }
}
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`LICFLOW ${target} kind=${out.kind}`);
  if (out.discovered) console.log("  endpoints=" + out.discovered.endpoints.join(",") + " field=" + out.discovered.field);
  for (const a of out.actions) console.log("  " + a);
  if (out.result) console.log("  result=" + JSON.stringify(out.result).slice(0, 300));
}

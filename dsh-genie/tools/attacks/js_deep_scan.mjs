#!/usr/bin/env node
// js_deep_scan.mjs — JS 深挖：sourcemap 解析、端点/参数/API base、硬编码密钥与 JWT
// 用法: node tools/attacks/js_deep_scan.mjs <url> [--max-js 8] [--json]
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
const args = process.argv.slice(2);
const url = args.find((a) => /^https?:\/\//i.test(a));
const jsonMode = args.includes("--json");
const MAX_JS = Math.max(1, Number(args[args.indexOf("--max-js") + 1] || 8) || 8);
if (!url) { console.error("用法: node tools/attacks/js_deep_scan.mjs <url> [--max-js 8] [--json]"); process.exit(2); }
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36";
const out = { ok: true, url, scripts: [], sourcemaps: [], endpoints: [], params: [], apiBases: [], secrets: [], findings: [] };
async function getText(u, max = 3 * 1024 * 1024) {
  const r = await fetch(u, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) return "";
  return (await r.text()).slice(0, max);
}
function addUniq(arr, items) { for (const x of items) if (x && !arr.includes(x)) arr.push(x); }
const html = await getText(url).catch(() => "");
const scripts = [...new Set([...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => { try { return new URL(m[1], url).toString(); } catch { return null; } }).filter(Boolean))].slice(0, MAX_JS);
if (!scripts.length) scripts.push(url);
let allText = html;
const secretDefs = [
  ["aws-access-key", /AKIA[0-9A-Z]{16}/g],
  ["google-api-key", /AIza[0-9A-Za-z\-_]{35}/g],
  ["github-token", /gh[pousr]_[A-Za-z0-9]{30,}/g],
  ["slack-token", /xox[baprs]-[A-Za-z0-9-]{10,}/g],
  ["jwt", /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g],
  ["private-key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
  ["hardcoded-secret", /(?:api[_-]?key|secret|password|passwd|token)\s*[:=]\s*["'][A-Za-z0-9_\-]{12,}["']/gi],
];
for (const su of scripts) {
  let txt = su === url ? html : await getText(su).catch(() => "");
  if (!txt) continue;
  out.scripts.push(su);
  allText += "\n" + txt;
  // sourceMappingURL
  const sm = /\/\/[#@]\s*sourceMappingURL=([^\s'"]+)/.exec(txt);
  if (sm) {
    let mapUrl; try { mapUrl = new URL(sm[1], su).toString(); } catch { mapUrl = null; }
    if (mapUrl) {
      const mapTxt = await getText(mapUrl).catch(() => "");
      if (mapTxt && mapTxt.trim().startsWith("{")) {
        try {
          const j = JSON.parse(mapTxt);
          const srcs = (j.sources || []).slice(0, 30);
          out.sourcemaps.push({ script: su, map: mapUrl, sources: srcs.length, hasSourcesContent: Array.isArray(j.sourcesContent) && j.sourcesContent.filter(Boolean).length });
          if (Array.isArray(j.sourcesContent)) for (const c of j.sourcesContent) if (typeof c === "string") allText += "\n" + c;
          out.findings.push({ type: "sourcemap-exposed", url: mapUrl, detail: `sourcemap 可访问，sources=${srcs.length} sourcesContent=${Array.isArray(j.sourcesContent) ? j.sourcesContent.length : 0}` });
        } catch (e) { out.findings.push({ type: "sourcemap-parse-error", url: mapUrl, detail: String(e.message || e).slice(0, 100) }); }
      }
    }
  }
}
// 提取端点 / API bases / 参数
const epMatches = allText.match(/https?:\/\/[A-Za-z0-9_.\-]+(?::\d+)?(?:\/[A-Za-z0-9_.\-/{}?=&%:]*)?|\/(?:api|v\d+|graphql|auth|admin|user|login|upload|license|card|pay|order)[A-Za-z0-9_\-./{}?=&%:]*/g) || [];
for (const e of epMatches) if (e.length <= 200) addUniq(out.endpoints, [e]);
for (const e of out.endpoints) { try { if (/^https?:/i.test(e)) { const u = new URL(e); addUniq(out.apiBases, [u.origin + (u.pathname.split("/").slice(0, 3).join("/") || "")]); } } catch {} }
const origin = (() => { try { return new URL(url).origin; } catch { return ""; } })();
addUniq(out.apiBases, [origin]);
const paramMatches = [...allText.matchAll(/[?&]([A-Za-z_][A-Za-z0-9_-]{1,30})=/g)].map((m) => m[1]);
for (const x of paramMatches) if (!/^(utm_|fbclid|gclid)/i.test(x)) addUniq(out.params, [x]);
// 密钥扫描
for (const [name, re] of secretDefs) {
  re.lastIndex = 0; let m;
  while ((m = re.exec(allText))) {
    const val = m[0];
    if (out.secrets.some((s) => s.value === val)) continue;
    out.secrets.push({ type: name, value: val.slice(0, 80), redacted: val.length > 16 ? val.slice(0, 8) + "…" + val.slice(-4) : val });
    if (out.secrets.length >= 30) break;
  }
}
for (const s of out.secrets) out.findings.push({ type: "secret-" + s.type, detail: "硬编码密钥/令牌: " + s.redacted, url: out.scripts[0] || url });
out.endpoints = out.endpoints.slice(0, 150);
out.params = out.params.slice(0, 80);
out.apiBases = out.apiBases.slice(0, 20);
out.findings.push({ type: "js-inventory", detail: `scripts=${out.scripts.length} sourcemaps=${out.sourcemaps.length} endpoints=${out.endpoints.length} params=${out.params.length} secrets=${out.secrets.length}` });
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`JSDEEP ${url} scripts=${out.scripts.length} sourcemaps=${out.sourcemaps.length} endpoints=${out.endpoints.length} params=${out.params.length} secrets=${out.secrets.length}`);
  for (const f of out.findings.slice(0, 20)) console.log(`  [${f.type}] ${f.detail}`);
}

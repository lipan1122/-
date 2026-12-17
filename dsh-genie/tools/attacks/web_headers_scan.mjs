#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// web_headers_scan.mjs — 安全响应头 / Cookie 属性 / CORS 检查
// 用法: node tools/attacks/web_headers_scan.mjs <url> [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
if (!target) {
  console.error("用法: node tools/attacks/web_headers_scan.mjs <url> [--json]");
  process.exit(2);
}
const jsonMode = args.includes("--json");

function getHeaders(url, extra) {
  return new Promise((resolve) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12000);
    fetch(url, { headers: Object.assign({ "user-agent": UA, origin: "https://evil.example" }, extra || {}), redirect: "manual", signal: ctl.signal })
      .then((res) => {
        let setCookie = [];
        try {
          if (typeof res.headers.getSetCookie === "function") setCookie = res.headers.getSetCookie();
          else if (res.headers.get("set-cookie")) setCookie = [res.headers.get("set-cookie")];
        } catch { setCookie = []; }
        const h = {};
        for (const [k, v] of res.headers.entries()) h[k.toLowerCase()] = v;
        resolve({ ok: true, status: res.status, headers: h, setCookie });
      })
      .catch((e) => resolve({ ok: false, status: 0, headers: {}, setCookie: [], error: String((e && e.message) || e) }))
      .finally(() => clearTimeout(timer));
  });
}

const r = await getHeaders(target);
if (!r.ok) {
  console.error("fetch failed: " + r.error);
  process.exit(1);
}
const h = r.headers;
const isHttps = target.toLowerCase().startsWith("https://");
const findings = [];
const check = (name, present, severity, desc) => {
  if (!present) findings.push({ type: "missing-header", header: name, severity, detail: desc });
};
check("content-security-policy", Boolean(h["content-security-policy"]), "medium", "缺少 CSP，XSS 缓解不足");
check("x-frame-options", Boolean(h["x-frame-options"]) || /frame-ancestors/i.test(h["content-security-policy"] || ""), "medium", "可能可被 iframe 嵌入（点击劫持）");
check("x-content-type-options", /nosniff/i.test(h["x-content-type-options"] || ""), "low", "缺少 nosniff");
check("referrer-policy", Boolean(h["referrer-policy"]), "low", "缺少 Referrer-Policy");
check("strict-transport-security", Boolean(h["strict-transport-security"]), "medium", "缺少 HSTS");
check("permissions-policy", Boolean(h["permissions-policy"]), "low", "缺少 Permissions-Policy");

const servers = [h.server, h["x-powered-by"]].filter(Boolean);
const banner = servers.length ? { type: "server-banner", severity: "low", detail: servers.join(" | ") } : null;
if (banner) findings.push(banner);

const acao = h["access-control-allow-origin"] || "";
const acac = String(h["access-control-allow-credentials"] || "").toLowerCase() === "true";
let cors = { acao, credentials: acac, vulnerable: false };
// 若响应反射了恶意 Origin 或通配 * 且允许凭据，则标记
if (acao === "https://evil.example" || (acao === "*" && acac)) {
  cors.vulnerable = true;
  findings.push({ type: "cors", severity: acao === "*" ? "medium" : "high", detail: `ACAO=${acao} credentials=${acac}` });
}

const cookieFindings = [];
for (const c of r.setCookie) {
  const parts = String(c).split(";").map((s) => s.trim().toLowerCase());
  const name = parts[0].split("=")[0];
  const missing = [];
  if (!parts.includes("secure")) missing.push("Secure");
  if (!parts.some((p) => p === "httponly")) missing.push("HttpOnly");
  if (!parts.some((p) => p.startsWith("samesite="))) missing.push("SameSite");
  if (missing.length) {
    cookieFindings.push({ cookie: name, missing });
    findings.push({ type: "cookie-flag", severity: "low", detail: name + " missing " + missing.join("/") });
  }
}

const out = {
  url: target, status: r.status,
  headers: {
    server: h.server || null, poweredBy: h["x-powered-by"] || null,
    csp: h["content-security-policy"] || null, xfo: h["x-frame-options"] || null,
    hsts: h["strict-transport-security"] || null, xcto: h["x-content-type-options"] || null,
    referrerPolicy: h["referrer-policy"] || null,
  },
  cors, cookies: cookieFindings, count: findings.length, findings,
  verdict: findings.filter((f) => f.severity !== "low").length ? "issues" : (findings.length ? "low" : "ok"),
};
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`HEADERS-SCAN ${target} status=${r.status} verdict=${out.verdict} findings=${findings.length}`);
  for (const f of findings) console.log(`  [${f.severity}] ${f.type}: ${f.detail}`);
}
process.exit(0);

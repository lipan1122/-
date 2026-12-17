#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// web_api_probe.mjs — SPA/API 目标探测：抓 JS 提取 API 前缀与端点 → 逐端点探测鉴权状态 → 尝试常见鉴权绕过头 / 路径变体 / CSRF 行为
// 用法: node tools/attacks/web_api_probe.mjs <url> [--max-endpoints 12] [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function parseArgs(argv) {
  const o = { url: "", maxEndpoints: 12, json: false };
  const a = argv.slice(2);
  for (let i = 0; i < a.length; i += 1) {
    const t = a[i];
    if (t === "--max-endpoints") o.maxEndpoints = Math.max(1, Number(a[++i]) || 12);
    else if (t === "--json") o.json = true;
    else if (!t.startsWith("--") && !o.url) o.url = t;
  }
  return o;
}
const args = parseArgs(process.argv);
if (!args.url) {
  console.error("用法: node tools/attacks/web_api_probe.mjs <url> [--max-endpoints 12] [--json]");
  process.exit(2);
}
let origin;
try { origin = new URL(args.url).origin; } catch { console.error("invalid url"); process.exit(2); }

async function getText(url, opts = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs || 12000);
  try {
    const baseHeaders = { "user-agent": UA, accept: "*/*" };
    if (!opts.noOrigin) { baseHeaders.origin = origin; baseHeaders.referer = origin + "/"; }
    const res = await fetch(url, {
      method: opts.method || "GET",
      headers: Object.assign(baseHeaders, opts.headers || {}),
      body: opts.body,
      redirect: "manual",
      signal: ctl.signal,
    });
    const ct = res.headers.get("content-type") || "";
    const limit = opts.maxLen || 50000;
    const text = (await res.text()).slice(0, limit);
    return { ok: true, status: res.status, ct, text };
  } catch (e) {
    return { ok: false, status: 0, ct: "", text: "", error: String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
  }
}

function classify(res) {
  if (!res.ok) return { kind: "error" };
  let code = "";
  try { const j = JSON.parse(res.text); if (j && typeof j.code === "string") code = j.code; } catch { code = ""; }
  if (res.status >= 200 && res.status < 300) return { kind: "public", code };
  if (res.status === 401) return { kind: "protected", code: code || "401" };
  if (res.status === 403) return { kind: "forbidden", code: code || "403" };
  if (res.status === 404) return { kind: "notfound", code };
  return { kind: "other", code };
}

// 1) 首页 + JS 包
const page = await getText(args.url);
if (!page.ok) {
  console.error("fetch failed: " + page.error);
  process.exit(1);
}
const scripts = [];
const scrRe = /<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi;
let m;
while ((m = scrRe.exec(page.text))) {
  try { scripts.push(new URL(m[1], args.url).toString()); } catch {}
}
let jsBlob = page.text;
const jsFetched = [];
for (const su of scripts.slice(0, 5)) {
  const r = await getText(su, { timeoutMs: 15000, maxLen: 5 * 1024 * 1024 });
  if (r.ok && r.status === 200 && r.text.length < 6 * 1024 * 1024) {
    jsBlob += "\n" + r.text;
    jsFetched.push({ url: su, status: r.status, bytes: r.text.length });
  }
}

// 2) API 前缀识别：`/v1/admin${...}` / "/v1/admin/..." / 常见默认
const prefixes = new Set();
const preRe1 = /`(\/v\d+\/[A-Za-z0-9_-]+)\$\{/g;
while ((m = preRe1.exec(jsBlob))) prefixes.add(m[1]);
const preRe2 = /["'`](\/v\d+\/[A-Za-z0-9_-]+)\//g;
while ((m = preRe2.exec(jsBlob))) prefixes.add(m[1]);
if (prefixes.size === 0) { prefixes.add("/v1/admin"); prefixes.add("/api/v1"); }

// 3) 收集端点路径
const rawPaths = new Set();
const p1 = /`(\/[A-Za-z0-9_\-/]{1,60})`/g;
while ((m = p1.exec(jsBlob))) rawPaths.add(m[1]);
const p2 = /["'](\/[A-Za-z0-9_\-/]{1,60})["']/g;
while ((m = p2.exec(jsBlob))) rawPaths.add(m[1]);
const SKIP_EXT = /\.(js|mjs|css|svg|png|jpe?g|gif|webp|woff2?|ttf|ico|map|html?)$/i;
const skipWords = /^\/(assets|static|favicon|index\.html)/i;

const candidates = new Set();
for (const pre of prefixes) {
  for (const p of rawPaths) {
    if (SKIP_EXT.test(p) || skipWords.test(p)) continue;
    if (p.length < 2) continue;
    if (p.startsWith(pre)) candidates.add(p);
    else candidates.add(pre + (p.startsWith("/") ? p : "/" + p));
  }
}
// 去掉明显是前端路由/静态的
const PRIO = /login|session|admin|auth|token|verify|user|me\b|invite/i;
const list = [...candidates].filter((p) => !/\/\$\{|\/\{/.test(p))
  .sort((a, b) => (PRIO.test(b) ? 1 : 0) - (PRIO.test(a) ? 1 : 0) || a.length - b.length)
  .slice(0, args.maxEndpoints * 3);

// 4) 逐端点探测（GET）
const endpoints = [];
const findings = [];
let loginMethods = null;
const probeHeaders = { "x-hoxio-admin-request": "1", "x-requested-with": "XMLHttpRequest" };
for (const path of list) {
  const url = origin + path;
  const r = await getText(url, { headers: probeHeaders });
  const c = classify(r);
  let bodySample = "";
  try { bodySample = r.text.replace(/\s+/g, " ").slice(0, 150); } catch {}
  endpoints.push({ path, status: r.status, ct: r.ct, code: c.code, kind: c.kind, body: bodySample });
  // login-methods 探测
  if (/login-methods/i.test(path) && r.status === 200) {
    try {
      const j = JSON.parse(r.text);
      if (j && typeof j === "object") loginMethods = j;
    } catch {}
  }
  if (c.kind === "public" && r.ct.includes("json")) {
    findings.push({ type: "public-api", severity: "info", path, status: r.status, detail: bodySample });
  }
  if (endpoints.length >= args.maxEndpoints) break;
}

// 4b) 端点 POST {} 探测（公开登录流程 / 公开写接口）
for (const ep of endpoints.slice(0, 12)) {
  if (!/login|auth|verify|options|token|wechat|join|poll|session|invite|registration/i.test(ep.path)) continue;
  const r = await getText(origin + ep.path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-hoxio-admin-request": "1", "x-requested-with": "XMLHttpRequest" },
    body: "{}",
  });
  const c = classify(r);
  let bodySample = "";
  try { bodySample = r.text.replace(/\s+/g, " ").slice(0, 120); } catch {}
  ep.post = { status: r.status, kind: c.kind, code: c.code, body: bodySample };
  if (c.kind === "public" && r.ct.includes("json")) {
    findings.push({ type: "public-post", severity: "info", path: ep.path, status: r.status, detail: bodySample });
  }
}

// 4c) 路径变体绕过检测（对前 3 个受保护端点）
function pathVariants(p) {
  const clean = p.split("?")[0];
  return [
    clean + "/",
    clean + "/.",
    clean + "/..;/",
    clean.replace(/^\/v(\d+)\//, "/V$1/"),
    "//" + clean.replace(/^\//, ""),
    clean + ".json",
    clean.replace(/\/([a-zA-Z])/, (m, ch) => "/%" + ch.charCodeAt(0).toString(16)),
  ];
}
const variantTried = [];
for (const ep of endpoints.filter((e) => e.kind === "protected" || e.kind === "forbidden").slice(0, 3)) {
  for (const vp of pathVariants(ep.path)) {
    if (vp === ep.path) continue;
    const r = await getText(origin + vp, { headers: probeHeaders });
    variantTried.push({ path: ep.path, variant: vp, status: r.status });
    if (r.ok && r.status >= 200 && r.status < 300) {
      let body = "";
      try { body = r.text.replace(/\s+/g, " ").slice(0, 160); } catch {}
      if (!body.includes("<html")) {
        findings.push({ type: "path-bypass", severity: "high", path: ep.path, variant: vp, status: r.status, detail: body });
      }
    }
  }
}

// 5) 鉴权绕过头尝试（对前 4 个受保护端点）
const bypassHeaders = [
  { "X-Forwarded-For": "127.0.0.1" }, { "X-Real-IP": "127.0.0.1" }, { "X-Originating-IP": "127.0.0.1" },
  { "X-Forwarded-Host": "localhost" }, { "X-Original-URL": "/" }, { "X-Rewrite-URL": "/" },
  { "X-Forwarded-User": "admin" }, { "X-Remote-User": "admin" }, { "X-User-Id": "1" }, { "X-Admin": "1" },
  { "X-HTTP-Method-Override": "GET" }, { "CF-Connecting-IP": "127.0.0.1" }, { "True-Client-IP": "127.0.0.1" },
];
const protectedList = endpoints.filter((e) => e.kind === "protected" || e.kind === "forbidden").slice(0, 4);
for (const ep of protectedList) {
  for (const h of bypassHeaders) {
    const r = await getText(origin + ep.path, { headers: Object.assign({}, probeHeaders, h) });
    if (r.ok && r.status >= 200 && r.status < 300) {
      let body = "";
      try { body = r.text.replace(/\s+/g, " ").slice(0, 160); } catch {}
      if (!body.includes("<html")) {
        findings.push({ type: "auth-bypass", severity: "high", path: ep.path, header: Object.keys(h)[0], value: Object.values(h)[0], status: r.status, detail: body });
      }
    }
  }
}

// 6) CSRF 行为探测：对 login/auth POST 端点带/不带 Origin
const postTargets = endpoints.filter((e) => /login|auth|verify|token/i.test(e.path)).slice(0, 3);
const csrf = [];
for (const ep of postTargets) {
  const noOrigin = await getText(origin + ep.path, { method: "POST", noOrigin: true, headers: { "content-type": "application/json", "x-hoxio-admin-request": "1" }, body: "{}" });
  const withOrigin = await getText(origin + ep.path, { method: "POST", headers: { "content-type": "application/json", "x-hoxio-admin-request": "1" }, body: "{}" });
  csrf.push({ path: ep.path, noOrigin: { status: noOrigin.status, code: classify(noOrigin).code }, withOrigin: { status: withOrigin.status, code: classify(withOrigin).code } });
  if (noOrigin.status === 403 && (withOrigin.status === 200 || withOrigin.status === 400)) {
    findings.push({ type: "csrf-origin-check", severity: "info", path: ep.path, detail: "POST 无 Origin: " + noOrigin.status + " -> 带 Origin: " + withOrigin.status });
  }
}

const out = {
  target: args.url, base: origin,
  scripts: jsFetched,
  prefixes: [...prefixes],
  loginMethods,
  counts: {
    endpoints: endpoints.length, public: endpoints.filter((e) => e.kind === "public").length,
    protected: endpoints.filter((e) => e.kind === "protected" || e.kind === "forbidden").length,
    findings: findings.length,
  },
  endpoints,
  csrf,
  variantTried: variantTried.slice(0, 60),
  findings,
  verdict: findings.some((f) => f.severity === "high") ? "bypass-found" : (findings.some((f) => f.type === "public-api") ? "api-surface" : "no-finding"),
};
if (args.json) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`API-PROBE ${origin} prefixes=${out.prefixes.join(",")} endpoints=${endpoints.length} public=${out.counts.public} protected=${out.counts.protected} findings=${findings.length}`);
  if (loginMethods) console.log("  loginMethods=" + JSON.stringify(loginMethods));
  for (const e of endpoints) console.log(`  ${e.status} ${e.path}  [${e.kind}${e.code ? " " + e.code : ""}]`);
  for (const f of findings) console.log(`  [${f.severity}] ${f.type} ${f.path}${f.header ? " " + f.header + "=" + f.value : ""}`);
}

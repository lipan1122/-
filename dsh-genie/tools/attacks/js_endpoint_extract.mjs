#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// js_endpoint_extract.mjs — 抓取页面与其 JS 资源，提取 API 端点 / URL / 敏感字段名 / JWT
// 用法: node tools/attacks/js_endpoint_extract.mjs <url> [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function resolveUrl(base, href) {
  try { return new URL(href, base).toString(); } catch { return ""; }
}

async function get(url, timeoutMs = 15000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "*/*" }, redirect: "follow", signal: ctl.signal });
    const text = await res.text();
    return { ok: true, status: res.status, text };
  } catch (e) {
    return { ok: false, status: 0, text: "", error: String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
  }
}

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith("--"));
const pretty = !args.includes("--json");
if (!url) {
  console.error("用法: node tools/attacks/js_endpoint_extract.mjs <url> [--json]");
  process.exit(2);
}

const page = await get(url);
if (!page.ok) {
  console.error("fetch failed: " + (page.error || page.status));
  process.exit(1);
}
const scriptUrls = new Set();
const inlineScripts = [];
const srcRe = /<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)["']?[^>]*>/gi;
let m;
while ((m = srcRe.exec(page.text))) {
  const u = resolveUrl(url, m[1]);
  if (u) scriptUrls.add(u);
}
const inlineRe = /<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi;
while ((m = inlineRe.exec(page.text))) {
  if (m[1] && m[1].trim().length > 20) inlineScripts.push(m[1]);
}

const jsChunks = [page.text, ...inlineScripts];
const scripts = [];
for (const su of [...scriptUrls].slice(0, 30)) {
  const r = await get(su);
  if (r.ok) {
    scripts.push({ url: su, status: r.status, bytes: r.text.length });
    jsChunks.push(r.text);
  } else {
    scripts.push({ url: su, status: r.status, error: r.error });
  }
}
const blob = jsChunks.join("\n");

const endpoints = new Set();
const epRe = /["'`](\/(?:api|v\d+|graphql|auth|admin|user|users|login|logout|upload|download|export|config|oauth|token|pay|order)[A-Za-z0-9_\-./?=&{}:]*)/g;
while ((m = epRe.exec(blob))) endpoints.add(m[1]);

const urls = new Set();
const urlRe = /https?:\/\/[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]+/g;
while ((m = urlRe.exec(blob))) {
  if (!m[0].includes("w3.org") && !m[0].includes("schema.org")) urls.add(m[0]);
}

const secrets = new Set();
const secRe = /(api[_-]?key|apikey|secret|client[_-]?secret|access[_-]?token|password|passwd|authorization)["'\s:=]{1,8}([A-Za-z0-9_\-]{8,})/gi;
while ((m = secRe.exec(blob))) secrets.add((m[1] + "=" + m[2]).slice(0, 120));

const jwts = new Set();
const jwtRe = /eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]*/g;
while ((m = jwtRe.exec(blob))) jwts.add(m[0]);

const out = {
  url,
  scripts,
  counts: { endpoints: endpoints.size, urls: urls.size, secrets: secrets.size, jwts: jwts.size },
  endpoints: [...endpoints].slice(0, 200),
  urls: [...urls].slice(0, 100),
  secrets: [...secrets].slice(0, 60),
  jwts: [...jwts].slice(0, 10),
};
if (pretty) {
  console.log(`ENDPOINT-EXTRACT url=${url} scripts=${scripts.length} endpoints=${endpoints.size} urls=${urls.size} secrets=${secrets.size}`);
  for (const e of out.endpoints.slice(0, 60)) console.log("  EP " + e);
  for (const s of out.secrets.slice(0, 20)) console.log("  SEC " + s);
  console.log(JSON.stringify(out, null, 2));
} else {
  console.log(JSON.stringify(out, null, 2));
}

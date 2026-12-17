#!/usr/bin/env node
// crawl_pool.mjs — 并发抓取 + 代理池轮换 + 限速/退避 + 反爬挑战识别 + 验证码钩子
// 用法: node crawl_pool.mjs --url https://TARGET/list --pages 5 --workers 4 --rate 5 --proxy-file proxies.txt --out out.jsonl [--retry 3] [--profile chrome126] [--challenge-detect] [--captcha-hook http://127.0.0.1:9000/solve] [--max-bytes 2000000]
import http from "node:http"; import https from "node:https"; import tls from "node:tls"; import fs from "node:fs"; import { spawnSync } from "node:child_process";
const argv = process.argv.slice(2); const flags = {};
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith("--")) flags[argv[i].slice(2)] = (i + 1 < argv.length && !argv[i + 1].startsWith("--")) ? argv[++i] : true;
if (!flags.url || flags.help) { console.error("usage: --url <URL or URL with {page}> --pages N --workers W --rate R --proxy-file proxies.txt --out out.jsonl --retry 3 --challenge-detect --captcha-hook URL"); process.exit(flags.help ? 0 : 2); }
const cfg = { url: String(flags.url), pages: Number(flags.pages || (flags.pages === true ? 1 : 1)), workers: Number(flags.workers || 4), rate: Number(flags.rate || 5), retry: Number(flags.retry || 3), out: flags.out ? String(flags.out) : "", challengeDetect: flags["challenge-detect"] !== false && flags["no-challenge-detect"] === undefined, captchaHook: flags["captcha-hook"] ? String(flags["captcha-hook"]) : "", profile: String(flags.profile || "chrome126"), maxBytes: Number(flags["max-bytes"] || 2000000), timeoutMs: Number(flags["timeout-ms"] || 20000) };
const proxies = [];
if (flags["proxy-file"]) { try { for (const line of fs.readFileSync(String(flags["proxy-file"]), "utf8").split(/\r?\n/)) { const s = line.trim(); if (s && !s.startsWith("#")) proxies.push(s); } } catch (e) { console.error("proxy file error: " + e.message); } }
if (flags.proxy) proxies.push(String(flags.proxy));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// get headers from fingerprint_forge
let headers = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36", "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "accept-language": "zh-CN,zh;q=0.9,en;q=0.8", "accept-encoding": "identity" };
try {
  const script = new URL("./fingerprint_forge.mjs", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  const r = spawnSync(process.execPath, [decodeURIComponent(script), "--profile", cfg.profile, "--json"], { encoding: "utf8", timeout: 15000 });
  if (r.status === 0) { const j = JSON.parse(r.stdout); headers = j.headers; delete headers["accept-encoding"]; headers["accept-encoding"] = "identity"; }
} catch {}
if (flags.headers) { try { Object.assign(headers, JSON.parse(String(flags.headers))); } catch {} }

const CHALLENGE = [
  [/cf-mitigated\s*:\s*challenge/i, "cloudflare"], [/Just a moment\.\.\.|challenge-platform|cf-chl-/i, "cloudflare"], [/challenges\.cloudflare\.com\/turnstile/i, "turnstile"],
  [/x-datadome|datadome|geo\.captcha-delivery\.com/i, "datadome"], [/perimeterx|_px\b|px-captcha/i, "perimeterx"], [/x-amzn-waf-action\s*:\s*challenge|aws-waf-token/i, "aws-waf"], [/akamai|Reference #\d+\.[0-9a-f]+/i, "akamai"], [/acw_sc__v2|__jsluid|waf.*拦截|验证码/i, "generic-waf"]
];
function detectChallenge(status, hdrs, body) {
  if (!cfg.challengeDetect) return null;
  const htxt = Object.entries(hdrs).map(([k, v]) => k + ": " + (Array.isArray(v) ? v.join(",") : v)).join("\n");
  const text = htxt + "\n" + String(body || "").slice(0, 20000);
  for (const [re, vendor] of CHALLENGE) if (re.test(text)) return { vendor, status };
  if (status === 403 || status === 429 || status === 503) return { vendor: "http-" + status, status };
  return null;
}
function proxyRequest(target, proxy, opts) {
  return new Promise((resolve, reject) => {
    const u = new URL(target); const p = new URL(proxy); const timeout = setTimeout(() => { try { req.destroy(); } catch {} reject(new Error("timeout")); }, cfg.timeoutMs);
    const auth = p.username ? "Basic " + Buffer.from(decodeURIComponent(p.username) + ":" + decodeURIComponent(p.password)).toString("base64") : undefined;
    const finish = (status, hdrs, body) => { clearTimeout(timeout); resolve({ status, headers: hdrs, text: body }); };
    let req;
    if (u.protocol === "https:") {
      req = http.request({ host: p.hostname, port: Number(p.port || 80), method: "CONNECT", path: `${u.hostname}:${u.port || 443}`, headers: auth ? { "Proxy-Authorization": auth, Host: `${u.hostname}:${u.port || 443}` } : { Host: `${u.hostname}:${u.port || 443}` } });
      req.on("connect", (res, socket) => {
        if (res.statusCode !== 200) { finish(res.statusCode || 502, res.headers, "proxy CONNECT failed"); return; }
        const r2 = https.request({ host: u.hostname, port: Number(u.port || 443), path: u.pathname + u.search, method: opts.method || "GET", headers: { ...opts.headers, Host: u.host }, agent: false, createConnection: () => tls.connect({ socket, servername: u.hostname, rejectUnauthorized: false }) }, (res2) => { let b = ""; res2.setEncoding("utf8"); res2.on("data", (c) => { if (b.length < cfg.maxBytes) b += c; }); res2.on("end", () => finish(res2.statusCode, res2.headers, b)); });
        r2.on("error", (e) => { clearTimeout(timeout); reject(e); }); r2.end();
      });
      req.on("error", (e) => { clearTimeout(timeout); reject(e); });
    } else {
      req = http.request({ host: p.hostname, port: Number(p.port || 80), method: opts.method || "GET", path: target, headers: { ...opts.headers, Host: u.host, ...(auth ? { "Proxy-Authorization": auth } : {}) } }, (res) => { let b = ""; res.setEncoding("utf8"); res.on("data", (c) => { if (b.length < cfg.maxBytes) b += c; }); res.on("end", () => finish(res.statusCode, res.headers, b)); });
      req.on("error", (e) => { clearTimeout(timeout); reject(e); });
    }
    req.end();
  });
}
async function fetchOnce(url, proxy, extraHeaders = {}) {
  if (proxy) return proxyRequest(url, proxy, { headers: { ...headers, ...extraHeaders } });
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), cfg.timeoutMs);
  try {
    const res = await fetch(url, { redirect: "follow", headers: { ...headers, ...extraHeaders }, signal: ctl.signal });
    let text = await res.text();
    if (text.length > cfg.maxBytes) text = text.slice(0, cfg.maxBytes);
    return { status: res.status, headers: Object.fromEntries(res.headers.entries()), text };
  } finally { clearTimeout(t); }
}
async function notifyCaptcha(info) {
  if (!cfg.captchaHook) return "";
  try {
    const res = await fetch(cfg.captchaHook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(info), signal: AbortSignal.timeout(120000) });
    const j = await res.json().catch(() => ({})); return j.token || j.solution || "";
  } catch { return ""; }
}
let nextAt = 0; let rr = 0;
function pickProxy() { if (!proxies.length) return null; const p = proxies[rr % proxies.length]; rr += 1; return p; }
async function throttle() { const now = Date.now(); const wait = Math.max(0, nextAt - now); nextAt = Math.max(now, nextAt) + Math.round(1000 / Math.max(0.1, cfg.rate)); if (wait > 0) await sleep(wait); }
const stats = { fetched: 0, ok: 0, challenges: 0, retries: 0, errors: 0, byVendor: {} };
const outLines = [];
async function fetchPage(page) {
  const url = cfg.url.includes("{page}") ? cfg.url.replace(/\{page\}/g, String(page)) : cfg.url + (cfg.url.includes("?") ? "&" : "?") + "page=" + page;
  for (let attempt = 0; attempt <= cfg.retry; attempt++) {
    await throttle(); const proxy = pickProxy();
    try {
      const r = await fetchOnce(url, proxy);
      stats.fetched += 1;
      const ch = detectChallenge(r.status, r.headers, r.text);
      if (ch) {
        stats.challenges += 1; stats.byVendor[ch.vendor] = (stats.byVendor[ch.vendor] || 0) + 1;
        let token = ""; if (cfg.captchaHook) token = await notifyCaptcha({ url, vendor: ch.vendor, status: r.status });
        if (token && attempt < cfg.retry) {
          const r2 = await fetchOnce(url, proxy, { "x-captcha-token": token, cookie: `captcha=${token}` });
          const ch2 = detectChallenge(r2.status, r2.headers, r2.text);
          if (!ch2) { stats.ok += 1; return { url, page, status: r2.status, title: (r2.text.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "", links: [...r2.text.matchAll(/href=["']([^"#]+)["']/gi)].map((m) => m[1]).slice(0, 50), length: r2.text.length, challenge: null }; }
        }
        if (attempt < cfg.retry) { stats.retries += 1; await sleep(Math.min(120000, 1500 * Math.pow(2, attempt)) * (0.8 + Math.random() * 0.4)); continue; }
        return { url, page, status: r.status, challenge: ch, length: r.text.length };
      }
      if (r.status === 429 && attempt < cfg.retry) { stats.retries += 1; const ra = Number(r.headers["retry-after"] || 0); await sleep(Math.max(1000, ra * 1000 || 1500 * Math.pow(2, attempt))); continue; }
      if (r.status >= 500 && attempt < cfg.retry) { stats.retries += 1; await sleep(1000 * Math.pow(2, attempt)); continue; }
      if (r.status >= 200 && r.status < 400) {
        stats.ok += 1;
        const title = (r.text.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "";
        const links = [...r.text.matchAll(/href=["']([^"#]+)["']/gi)].map((m) => m[1]).slice(0, 50);
        return { url, page, status: r.status, title: title.trim(), links, length: r.text.length, excerpt: r.text.slice(0, 500) };
      }
      if (attempt < cfg.retry) { stats.retries += 1; await sleep(1000 * Math.pow(2, attempt)); continue; }
      return { url, page, status: r.status, length: r.text.length };
    } catch (e) {
      stats.errors += 1; if (attempt < cfg.retry) { stats.retries += 1; await sleep(1000 * Math.pow(2, attempt)); continue; }
      return { url, page, error: String(e.message || e) };
    }
  }
}
const pages = Array.from({ length: Math.max(1, cfg.pages) }, (_, i) => i + 1);
let cursor = 0; const results = [];
async function worker() { while (cursor < pages.length) { const p = pages[cursor++]; const res = await fetchPage(p); results.push(res); if (cfg.out) outLines.push(JSON.stringify(res)); } }
await Promise.all(Array.from({ length: Math.max(1, cfg.workers) }, () => worker()));
results.sort((a, b) => a.page - b.page);
if (cfg.out) { fs.writeFileSync(cfg.out, outLines.join("\n") + "\n", "utf8"); }
console.log(JSON.stringify({ ok: stats.ok > 0, url: cfg.url, pages: pages.length, workers: cfg.workers, rate: cfg.rate, proxies: proxies.length, stats, results: flags.json ? results : results.map((r) => ({ page: r.page, status: r.status, title: r.title || "", length: r.length || 0, challenge: r.challenge ? r.challenge.vendor : null, error: r.error || null })), out: cfg.out || null }, null, 2));

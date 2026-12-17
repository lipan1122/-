#!/usr/bin/env node
// target_probe.mjs — v3.4.8（对应第 2 条）：真实目标可达性与响应证据采集；输出结构化 JSON，不伪造漏洞结论。
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

async function readLimited(body, maxBytes) {
  if (!body) return { text: "", bytes: 0, truncated: false };
  const reader = body.getReader();
  const chunks = [];
  let total = 0;
  let truncated = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const remain = maxBytes - total;
      if (remain <= 0) { truncated = true; try { await reader.cancel(); } catch {} break; }
      const part = value.length > remain ? value.subarray(0, remain) : value;
      chunks.push(Buffer.from(part));
      total += part.length;
      if (part.length < value.length || total >= maxBytes) {
        truncated = true;
        try { await reader.cancel(); } catch {}
        break;
      }
    }
  } finally { try { reader.releaseLock(); } catch {} }
  return { text: Buffer.concat(chunks).toString("utf8"), bytes: total, truncated };
}

function pickHeaders(res) {
  const out = {};
  for (const k of ["server", "content-type", "content-length", "location", "set-cookie", "x-powered-by", "via"]) {
    const v = res.headers.get(k);
    if (v !== null) out[k] = k === "set-cookie" ? v.replace(/=[^;]+/, "=<redacted>") : v;
  }
  return out;
}

export async function probeTarget(url, opts = {}) {
  const timeoutMs = Math.max(100, Number(opts.timeoutMs) || 5000);
  const method = String(opts.method || "GET").toUpperCase();
  const maxBytes = Math.max(256, Math.min(Number(opts.maxBytes) || 65536, 1048576));
  let u;
  try { u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw new Error("protocol must be http/https"); }
  catch (e) { return { url: String(url), reachable: false, ok: false, error: "invalid URL: " + String(e.message || e) }; }
  const headers = { "User-Agent": "dsh-genie-target-probe/3.4.8", ...(opts.headers || {}) };
  if (opts.cookie) headers.Cookie = String(opts.cookie);
  const t0 = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(u, { method, redirect: opts.follow ? "follow" : "manual", headers, signal: ctrl.signal });
    let text = "";
    let bodyBytes = 0;
    let truncated = false;
    if (method !== "HEAD") {
      const r = await readLimited(res.body, maxBytes);
      text = r.text; bodyBytes = r.bytes; truncated = r.truncated;
    } else {
      try { await res.body?.cancel(); } catch { /* HEAD 无 body */ }
    }
    clearTimeout(timer);
    const title = (text.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.replace(/\s+/g, " ").trim() || "";
    return { url: u.href, reachable: true, ok: true, status: res.status, statusText: res.statusText, latencyMs: Date.now() - t0, method, headers: pickHeaders(res), title, bodyBytes, bodySample: text.slice(0, 500), truncated, contentLength: res.headers.get("content-length") || "" };
  } catch (e) {
    const error = e && e.name === "AbortError" ? `timeout after ${timeoutMs}ms` : String((e && e.cause && e.cause.message) || (e && e.message) || e);
    return { url: u.href, reachable: false, ok: false, error, latencyMs: Date.now() - t0, method };
  }
}

export async function probeMany(urls, opts = {}) {
  const out = [];
  for (const u of urls) out.push(await probeTarget(u, opts));
  return { ok: out.length > 0 && out.every((x) => x.reachable), generatedAt: new Date().toISOString(), count: out.length, reachable: out.filter((x) => x.reachable).length, targets: out };
}

export function parseArgs(argv) {
  const o = { urls: [], method: "GET", timeoutMs: 5000, follow: false, json: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--url" || a === "--target") o.urls.push(argv[++i]);
    else if (a === "--targets-file") { for (const line of readFileSync(argv[++i], "utf8").split(/\r?\n/)) { const t = line.trim(); if (t && !t.startsWith("#")) o.urls.push(t); } }
    else if (a === "--method") o.method = String(argv[++i] || "GET").toUpperCase();
    else if (a === "--timeout-ms") o.timeoutMs = Number(argv[++i]) || 5000;
    else if (a === "--follow") o.follow = true;
    else if (a === "--cookie") o.cookie = argv[++i];
    else if (a === "--header") { const h = String(argv[++i] || ""); const k = h.indexOf(":"); if (k > 0) { o.headers = o.headers || {}; o.headers[h.slice(0, k).trim()] = h.slice(k + 1).trim(); } }
    else if (a === "--out") o.out = argv[++i];
    else if (a === "--help" || a === "-h") o.help = true;
  }
  return o;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help || !o.urls.length) { console.error("usage: node tools/target_probe.mjs --url https://target/ [--url ...] [--targets-file list.txt] [--method GET] [--timeout-ms 5000] [--follow] [--cookie 'a=b'] [--out report.json]"); process.exit(o.help ? 0 : 2); }
  const res = await probeMany(o.urls, o);
  const text = JSON.stringify(res, null, 2);
  if (o.out) writeFileSync(path.resolve(o.out), text + "\n", "utf8");
  console.log(text);
  process.exit(res.ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

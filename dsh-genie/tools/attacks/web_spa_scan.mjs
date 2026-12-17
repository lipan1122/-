#!/usr/bin/env node
// web_spa_scan.mjs — SPA/浏览器扫描：优先 Playwright/Puppeteer 渲染，缺失时静态 DOM sink 分析
// 用法: node tools/attacks/web_spa_scan.mjs <url> [--json]
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
const args = process.argv.slice(2);
const url = args.find((a) => /^https?:\/\//i.test(a));
const jsonMode = args.includes("--json");
if (!url) { console.error("用法: node tools/attacks/web_spa_scan.mjs <url> [--json]"); process.exit(2); }
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const out = { ok: true, url, mode: "static-fallback", headless: false, scripts: [], sinks: [], storage: {}, network: [], findings: [], error: null };
const SINK_RE = /(innerHTML|outerHTML|document\.write|insertAdjacentHTML|eval\s*\(|new Function|setTimeout\s*\(\s*["'`]|location\.hash|location\.search|document\.referrer|postMessage|localStorage|sessionStorage|dangerouslySetInnerHTML)/g;

async function getText(u, max = 2 * 1024 * 1024) {
  const r = await fetch(u, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12000) });
  return (await r.text()).slice(0, max);
}

// 1) 尝试 headless 浏览器
let browserLib = null, libName = "";
for (const name of ["playwright", "playwright-core", "puppeteer", "puppeteer-core"]) {
  try { const m = await import(name); if (m && (m.chromium || m.launch)) { browserLib = m; libName = name; break; } } catch {}
}
if (browserLib) {
  try {
    const launch = browserLib.chromium && browserLib.chromium.launch ? () => browserLib.chromium.launch({ headless: true }) : () => browserLib.launch({ headless: true });
    const browser = await launch();
    const page = await browser.newPage();
    const net = new Set();
    page.on("request", (r) => { try { net.add(r.url()); } catch {} });
    const reqs = [];
    page.on("console", () => {});
    await page.goto(url, { waitUntil: "networkidle", timeout: 25000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 800));
    const info = await page.evaluate(() => ({
      title: document.title,
      htmlLen: document.documentElement.outerHTML.length,
      storage: { local: Object.keys(localStorage).slice(0, 30), session: Object.keys(sessionStorage).slice(0, 30) },
      scripts: [...document.scripts].map((s) => s.src || "inline").slice(0, 30),
      forms: document.forms.length,
    }));
    out.mode = "headless"; out.headless = true; out.lib = libName;
    out.page = info; out.storage = info.storage; out.scripts = info.scripts;
    out.network = [...net].slice(0, 80);
    if (!info.storage.local.length && !info.storage.session.length) out.findings.push({ type: "spa-info", detail: "no storage keys or empty", url });
    await browser.close();
  } catch (e) {
    out.error = "browser launch failed: " + String(e.message || e);
    out.mode = "static-fallback";
  }
}
// 2) 静态 fallback（无浏览器或浏览器失败）
if (!out.headless) {
  try {
    const html = await getText(url);
    const scripts = [...new Set([...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => { try { return new URL(m[1], url).toString(); } catch { return null; } }).filter(Boolean))].slice(0, 8);
    out.scripts = scripts.length ? scripts : ["inline"];
    let blob = html;
    for (const s of scripts.slice(0, 6)) { try { blob += "\n" + await getText(s, 1024 * 1024); } catch {} }
    const lines = blob.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      SINK_RE.lastIndex = 0;
      const ms = lines[i].matchAll(SINK_RE);
      let hit = false;
      for (const m of ms) {
        if ([...out.sinks].some((x) => x.line === i + 1 && x.sink === m[1])) continue;
        out.sinks.push({ sink: m[1], line: i + 1, snippet: lines[i].trim().slice(0, 160) });
        hit = true;
        if (out.sinks.length >= 40) break;
      }
      if (out.sinks.length >= 40) break;
      if (hit && out.sinks.length === 1 && false) {}
    }
    if (out.sinks.length) out.findings.push({ type: "dom-sink", detail: "发现 " + out.sinks.length + " 处 DOM sink（innerHTML/eval/location.hash/postMessage/storage），需浏览器确认可利用性", sinks: out.sinks.slice(0, 10) });
    const inlineSusp = /(postMessage\s*\(|addEventListener\s*\(\s*["']message["'])/i.test(blob);
    if (inlineSusp) out.findings.push({ type: "postmessage", detail: "页面监听 postMessage，检查 origin 校验与消息处理" });
  } catch (e) { out.ok = false; out.error = String(e.message || e); }
}
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`WEBSPA ${url} mode=${out.mode} sinks=${out.sinks.length} findings=${out.findings.length}`);
  for (const f of out.findings) console.log(`  [${f.type}] ${f.detail}`);
  if (out.error) console.log("  note: " + out.error);
}

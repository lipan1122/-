#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// web_crawl.mjs — 同域爬虫：页面/链接/表单/脚本/接口/带参 URL
// 用法: node tools/attacks/web_crawl.mjs <url> [--depth 2] [--max 30] [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
function parseArgs(argv) {
  const o = { url: "", depth: 2, max: 30, json: false };
  const a = argv.slice(2);
  for (let i = 0; i < a.length; i += 1) {
    const t = a[i];
    if (t === "--depth") o.depth = Math.max(0, Number(a[++i]) || 2);
    else if (t === "--max") o.max = Math.max(1, Number(a[++i]) || 30);
    else if (t === "--json") o.json = true;
    else if (!t.startsWith("--") && !o.url) o.url = t;
  }
  return o;
}
const args = parseArgs(process.argv);
if (!args.url) {
  console.error("用法: node tools/attacks/web_crawl.mjs <url> [--depth 2] [--max 30] [--json]");
  process.exit(2);
}
const start = new URL(args.url);
const origin = start.origin;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, redirect: "follow", signal: ctl.signal });
    const ct = res.headers.get("content-type") || "";
    let text = "";
    if (/text\/|html|json|javascript|xml/i.test(ct) || !ct) text = (await res.text()).slice(0, 200000);
    else { try { await res.body?.cancel(); } catch {} }
    return { ok: true, status: res.status, url: res.url, ct, text };
  } catch (e) {
    return { ok: false, status: 0, url, ct: "", text: "", error: String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
  }
}

const pages = [];
const links = new Set();
const forms = [];
const endpoints = new Set();
const jsFiles = new Set();
const paramUrls = [];
const visited = new Set();

function extractPage(url, html) {
  const linkRe = /<a\b[^>]*\bhref\s*=\s*["']?(?:")?([^"'\s>]+)/gi;
  let m;
  const linkRe2 = /href\s*=\s*["']([^"']+)["']/gi;
  while ((m = linkRe2.exec(html))) {
    try {
      const u = new URL(m[1], url);
      if (u.origin === origin) {
        u.hash = "";
        links.add(u.toString());
      }
    } catch {}
  }
  // forms
  const fRe = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  while ((m = fRe.exec(html))) {
    const attrs = m[1] || "";
    const inner = m[2] || "";
    const act = /\baction\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const meth = /\bmethod\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    let action = url;
    const av = act ? (act[1] !== undefined ? act[1] : (act[2] !== undefined ? act[2] : act[3])) : "";
    if (av) { try { action = new URL(av, url).toString(); } catch {} }
    const fields = [];
    const ire = /<input\b([^>]*)>/gi;
    let im;
    while ((im = ire.exec(inner))) {
      const nm = /\bname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(im[1] || "");
      if (nm) fields.push(nm[1] !== undefined ? nm[1] : (nm[2] !== undefined ? nm[2] : nm[3]));
    }
    forms.push({ page: url, action, method: (meth ? (meth[1] || meth[2] || meth[3]) : "GET").toUpperCase(), fields });
  }
  // scripts
  const srRe = /<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi;
  while ((m = srRe.exec(html))) {
    try { jsFiles.add(new URL(m[1], url).toString()); } catch {}
  }
  // inline endpoints
  const epRe = /["'`](\/(?:api|v\d+|graphql|auth|admin|user|users|login|upload|export|download|config|token|pay|order)[A-Za-z0-9_\-./?=&:]*)/g;
  while ((m = epRe.exec(html))) endpoints.add(m[1]);
}

let queue = [{ url: start.toString(), depth: 0 }];
while (queue.length > 0 && pages.length < args.max) {
  const cur = queue.shift();
  const key = cur.url;
  if (visited.has(key)) continue;
  visited.add(key);
  const r = await get(key);
  pages.push({ url: key, finalUrl: r.url, status: r.status, bytes: (r.text || "").length });
  if (r.ok && /html|text/i.test(r.ct || "")) {
    extractPage(r.url || key, r.text || "");
    if (new URL(r.url || key).search) paramUrls.push({ url: r.url || key, params: [...new URL(r.url || key).searchParams.keys()] });
  }
  // new links
  if (cur.depth < args.depth) {
    for (const l of links) {
      if (!visited.has(l) && !queue.some((q) => q.url === l)) queue.push({ url: l, depth: cur.depth + 1 });
    }
  }
  await sleep(40);
}
// 带参链接
for (const l of links) {
  try {
    const u = new URL(l);
    if (u.search) paramUrls.push({ url: l, params: [...u.searchParams.keys()] });
  } catch {}
}
// dedupe paramUrls
const seenP = new Set();
const uniqueParamUrls = paramUrls.filter((p) => (seenP.has(p.url) ? false : (seenP.add(p.url), true)));

const out = {
  start: start.toString(),
  pages,
  counts: { pages: pages.length, links: links.size, forms: forms.length, endpoints: endpoints.size, jsFiles: jsFiles.size, paramUrls: uniqueParamUrls.length },
  links: [...links].slice(0, 200),
  forms,
  endpoints: [...endpoints].slice(0, 200),
  jsFiles: [...jsFiles].slice(0, 60),
  paramUrls: uniqueParamUrls.slice(0, 60),
};
if (args.json) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`CRAWL ${start.origin} pages=${pages.length} links=${links.size} forms=${forms.length} endpoints=${endpoints.size} js=${jsFiles.size} paramUrls=${uniqueParamUrls.length}`);
  for (const p of uniqueParamUrls.slice(0, 20)) console.log("  PARAM " + p.url + "  [" + p.params.join(",") + "]");
}

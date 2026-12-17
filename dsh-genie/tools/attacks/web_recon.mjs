#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// web_recon.mjs — 目标信息收集：响应头/标题/指纹/robots/sitemap/链接/表单/脚本
// 用法: node tools/attacks/web_recon.mjs <url> [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

async function get(url, timeoutMs = 12000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "*/*" }, redirect: "follow", signal: ctl.signal });
    const text = await res.text().catch(() => "");
    let setCookie = [];
    try {
      if (typeof res.headers.getSetCookie === "function") setCookie = res.headers.getSetCookie();
      else if (res.headers.get("set-cookie")) setCookie = [res.headers.get("set-cookie")];
    } catch { setCookie = []; }
    return { ok: true, status: res.status, url: res.url, headers: res.headers, setCookie, text };
  } catch (e) {
    return { ok: false, status: 0, url, headers: new Headers(), setCookie: [], text: "", error: String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
  }
}

const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
if (!target) {
  console.error("用法: node tools/attacks/web_recon.mjs <url> [--json]");
  process.exit(2);
}
const jsonMode = args.includes("--json");
const page = await get(target);
if (!page.ok) {
  console.error("fetch failed: " + page.error);
  process.exit(1);
}
const origin = new URL(page.url || target).origin;
const headers = {};
for (const k of ["server", "x-powered-by", "via", "x-aspnet-version", "cf-ray", "x-sucuri-id", "x-vercel-id", "content-type", "strict-transport-security", "content-security-policy", "x-frame-options"]) {
  const v = page.headers.get(k);
  if (v) headers[k] = v;
}
const cookieNames = page.setCookie.map((c) => String(c).split(";")[0].split("=")[0].trim()).filter(Boolean);
const titleM = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(page.text);
const title = titleM ? titleM[1].replace(/\s+/g, " ").trim().slice(0, 120) : "";
const html = page.text;

const scripts = [];
const scrRe = /<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi;
let m;
while ((m = scrRe.exec(html))) { try { scripts.push(new URL(m[1], page.url).toString()); } catch {} }
const links = [];
const aRe = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi;
while ((m = aRe.exec(html))) {
  try {
    const u = new URL(m[1], page.url);
    if (u.origin === origin && !links.includes(u.toString())) links.push(u.toString());
  } catch {}
}
const formCount = (html.match(/<form\b/gi) || []).length;

// tech hints
const tech = new Set();
const hay = (JSON.stringify(headers) + "\n" + html).toLowerCase();
const TECH = [
  ["wordpress", /wp-content|wp-includes|wp-json/], ["drupal", /drupal|sites\/default\/files/],
  ["joomla", /joomla|com_content/], ["laravel", /laravel|xsrf-token/], ["spring", /spring|whitelabel error/],
  ["django", /csrfmiddlewaretoken|django/], ["asp.net", /asp\.net|__viewstate|aspnet/],
  ["php", /\.php\b|x-powered-by: php/], ["jquery", /jquery/], ["react", /react|__react/],
  ["vue", /vue(\.js|-runtime)?/], ["bootstrap", /bootstrap/], ["nginx", /nginx/], ["apache", /apache/],
  ["iis", /microsoft-iis/], ["cloudflare", /cf-ray|cloudflare/], ["express", /x-powered-by: express|express/], ["node", /\/node\b|node\.js|express/],
];
for (const [name, re] of TECH) if (re.test(hay)) tech.add(name);

// robots / sitemap
const robotsUrl = origin + "/robots.txt";
const robotsRes = await get(robotsUrl);
const robots = { status: robotsRes.status, disallow: [], sitemaps: [] };
if (robotsRes.ok && robotsRes.status === 200) {
  for (const line of robotsRes.text.split(/\r?\n/)) {
    if (/^disallow:/i.test(line)) { const v = line.split(":").slice(1).join(":").trim(); if (v) robots.disallow.push(v); }
    if (/^sitemap:/i.test(line)) { const v = line.split(":").slice(1).join(":").trim(); if (v) robots.sitemaps.push(v); }
  }
}
const sitemapUrl = robots.sitemaps[0] || origin + "/sitemap.xml";
const sitemapRes = await get(sitemapUrl);
const sitemap = { url: sitemapUrl, status: sitemapRes.status, urls: [] };
if (sitemapRes.ok && /<urlset|<sitemapindex/i.test(sitemapRes.text)) {
  const locRe = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  while ((m = locRe.exec(sitemapRes.text))) { sitemap.urls.push(m[1]); if (sitemap.urls.length >= 100) break; }
}

const out = {
  url: target, finalUrl: page.url, status: page.status,
  headers, title, cookies: cookieNames, tech: [...tech],
  counts: { scripts: scripts.length, links: links.length, forms: formCount },
  scripts: scripts.slice(0, 30), links: links.slice(0, 80), forms: formCount,
  robots, sitemap: { url: sitemap.url, status: sitemap.status, count: sitemap.urls.length, urls: sitemap.urls.slice(0, 50) },
};
if (jsonMode) {
  console.log(JSON.stringify(out, null, 2));
} else {
  console.log(`RECON ${out.finalUrl} status=${out.status} title=${JSON.stringify(title)}`);
  console.log(`  server=${headers.server || "-"} powered=${headers["x-powered-by"] || "-"} tech=${out.tech.join(",") || "-"}`);
  console.log(`  cookies=${cookieNames.join(",") || "-"} scripts=${scripts.length} links=${links.length} forms=${formCount}`);
  console.log(`  robots=${robots.status} disallow=${robots.disallow.length} sitemap=${sitemap.status} urls=${sitemap.urls.length}`);
}

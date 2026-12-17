#!/usr/bin/env node
// fingerprint_forge.mjs — 浏览器指纹头/TLS 参数/curl 命令生成与轮换
// 用法: node fingerprint_forge.mjs [--profile chrome126|chrome120|firefox125|safari17|edge126|random] [--json] [--curl URL] [--proxy http://u:p@h:p] [--lang zh-CN|en-US]
const PROFILES = {
  chrome126: {
    ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    ch: '"Google Chrome";v="126", "Chromium";v="126", "Not-A.Brand";v="24"',
    platform: '"Windows"', secFetch: { "sec-fetch-dest": "document", "sec-fetch-mode": "navigate", "sec-fetch-site": "none", "sec-fetch-user": "?1" },
    accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
    tls12: "ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305",
    tls13: "TLS_AES_128_GCM_SHA256:TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256",
    ja3: "771,4865-4866-4867-49195-49199-49196-49200-52393-52392-49171-49172-156-157-51-52-53,0-23-65281-10-11-35-16-5-13-18-51-45-43-27-17513-21,29-23-24,0",
    http2: { SETTINGS_HEADER_TABLE_SIZE: 65536, SETTINGS_ENABLE_PUSH: 0, SETTINGS_MAX_CONCURRENT_STREAMS: 1000, SETTINGS_INITIAL_WINDOW_SIZE: 6291456, SETTINGS_MAX_HEADER_LIST_SIZE: 262144, WINDOW_UPDATE: 15663105 }
  },
  chrome120: { ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36", ch: '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"', platform: '"Windows"', secFetch: { "sec-fetch-dest": "document", "sec-fetch-mode": "navigate", "sec-fetch-site": "none", "sec-fetch-user": "?1" }, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8", tls12: "ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384", tls13: "TLS_AES_128_GCM_SHA256:TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256", ja3: "771,4865-4866-4867-49195-49199-49196-49200-52393-52392-49171-49172-156-157-51-52-53,0-23-65281-10-11-35-16-5-13-18-51-45-43-27,29-23-24,0" },
  firefox125: { ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0", ch: "", platform: '""', secFetch: { "sec-fetch-dest": "document", "sec-fetch-mode": "navigate", "sec-fetch-site": "none", "sec-fetch-user": "?1" }, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8", tls12: "ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384", tls13: "TLS_AES_128_GCM_SHA256:TLS_CHACHA20_POLY1305_SHA256:TLS_AES_256_GCM_SHA384", ja3: "771,4865-4867-4866-49195-49199-52393-52392-49196-49200-49162-49161-49171-49172-156-157-47-53,0-23-65281-10-11-35-16-5-34-51-43-13-45-28-27,29-23-24-25-256-257,0" },
  safari17: { ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15", ch: "", platform: '""', secFetch: { "sec-fetch-dest": "document", "sec-fetch-mode": "navigate", "sec-fetch-site": "none" }, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", tls12: "ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-RSA-AES128-GCM-SHA256", tls13: "TLS_AES_128_GCM_SHA256:TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256", ja3: "771,4865-4866-4867-49196-49195-52393-49200-49199-52392-49162-49161-49172-49171-157-156-53-47,0-23-65281-10-11-35-16-5-13-45-43-27,29-23-24-25-256-257,0" },
  edge126: { ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0", ch: '"Microsoft Edge";v="126", "Chromium";v="126", "Not-A.Brand";v="24"', platform: '"Windows"', secFetch: { "sec-fetch-dest": "document", "sec-fetch-mode": "navigate", "sec-fetch-site": "none", "sec-fetch-user": "?1" }, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8", tls12: "ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384", tls13: "TLS_AES_128_GCM_SHA256:TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256", ja3: "771,4865-4866-4867-49195-49199-49196-49200-52393-52392-49171-49172-156-157-51-52-53,0-23-65281-10-11-35-16-5-13-18-51-45-43-27,29-23-24,0" }
};
const argv = process.argv.slice(2); const flags = {};
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith("--")) flags[argv[i].slice(2)] = (i + 1 < argv.length && !argv[i + 1].startsWith("--")) ? argv[++i] : true;
const names = Object.keys(PROFILES);
let profile = String(flags.profile || "chrome126").toLowerCase();
if (profile === "random" || !PROFILES[profile]) profile = names[Math.floor(Math.random() * names.length)];
const base = PROFILES[profile];
const lang = String(flags.lang || "zh-CN");
const region = lang.toLowerCase().startsWith("zh") ? "zh-CN,zh;q=0.9,en;q=0.8" : "en-US,en;q=0.9";
const headers = {};
headers["sec-ch-ua"] = base.ch; if (!base.ch) delete headers["sec-ch-ua"];
if (base.ch) { headers["sec-ch-ua-mobile"] = "?0"; headers["sec-ch-ua-platform"] = base.platform; }
headers["upgrade-insecure-requests"] = "1"; headers["user-agent"] = base.ua; headers["accept"] = base.accept;
headers["sec-fetch-dest"] = base.secFetch["sec-fetch-dest"]; headers["sec-fetch-mode"] = base.secFetch["sec-fetch-mode"]; headers["sec-fetch-site"] = base.secFetch["sec-fetch-site"]; headers["sec-fetch-user"] = base.secFetch["sec-fetch-user"] || "?1";
headers["accept-encoding"] = "gzip, deflate, br"; headers["accept-language"] = region;
const clean = Object.fromEntries(Object.entries(headers).filter(([, v]) => v !== undefined));
const order = Object.keys(clean);
const curlParts = ["curl", "-sS", "--compressed", "--http2"];
for (const h of order) curlParts.push("-H", `${h}: ${clean[h]}`);
if (base.tls12) curlParts.push("--ciphers", base.tls12);
if (base.tls13) curlParts.push("--tls13-ciphers", base.tls13);
if (flags.proxy) curlParts.push("--proxy", String(flags.proxy));
if (flags.url) curlParts.push(String(flags.url));
const out = { ok: true, profile, headers: clean, headerOrder: order, tls: { ciphers12: base.tls12, ciphers13: base.tls13, ja3: base.ja3, http2: base.http2 || null }, curl: curlParts.map((x) => /[\s"']/.test(x) ? JSON.stringify(x) : x).join(" "), impersonate: "python: curl_cffi.requests.get(url, impersonate='chrome')" };
if (flags.json) console.log(JSON.stringify(out, null, 2)); else { console.log(out.curl); console.error("profile=" + profile + " headers=" + order.length + " ja3=" + base.ja3); }

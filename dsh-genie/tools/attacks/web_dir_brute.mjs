#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// web_dir_brute.mjs — 目录/文件枚举（内置字典 + --wordlist，并发 + 延迟）
// 用法: node tools/attacks/web_dir_brute.mjs http://target [--wordlist w.txt] [--threads 6] [--delay 50] [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const BUILTIN = [
  "admin", "admin/", "admin/login", "login", "api", "api/login", "api/v1", "api/v2", "api/v3",
  "api/admin", "dashboard", "robots.txt", "sitemap.xml", ".git/config", ".env", ".svn/entries",
  "backup.zip", "backup.sql", "www.zip", "config.json", "swagger.json", "openapi.json",
  "actuator", "actuator/health", "actuator/env", "health", "debug", "uploads/", "test", "phpinfo.php",
  "index.php", "user", "users", "graphql", "console", "manager", "manager/html", "metrics", "status",
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv) {
  const o = { base: "", wordlist: "", threads: 6, delay: 50, json: false, timeoutMs: 10000 };
  const a = argv.slice(2);
  for (let i = 0; i < a.length; i += 1) {
    const t = a[i];
    if (t === "--wordlist") o.wordlist = a[++i] || "";
    else if (t === "--threads") o.threads = Math.max(1, Number(a[++i]) || 6);
    else if (t === "--delay") o.delay = Math.max(0, Number(a[++i]) || 0);
    else if (t === "--timeout") o.timeoutMs = Number(a[++i]) || 10000;
    else if (t === "--json") o.json = true;
    else if (!t.startsWith("--") && !o.base) o.base = t;
  }
  return o;
}

const args = parseArgs(process.argv);
if (!args.base) {
  console.error("用法: node tools/attacks/web_dir_brute.mjs <baseUrl> [--wordlist w.txt] [--threads 6] [--delay 50] [--json]");
  process.exit(2);
}
const base = args.base.replace(/\/+$/, "") + "/";
let words = BUILTIN;
if (args.wordlist) {
  const { readFileSync } = await import("node:fs");
  words = readFileSync(args.wordlist, "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

async function probe(word) {
  const url = base + word.replace(/^\/+/, "");
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), args.timeoutMs);
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, redirect: "manual", signal: ctl.signal });
    let text = "";
    try { text = await res.text(); } catch { text = ""; }
    return { word, url, status: res.status, length: text.length, location: res.headers.get("location") || "" };
  } catch (e) {
    return { word, url, status: 0, error: String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
  }
}

const found = [];
let idx = 0;
let done = 0;
async function worker() {
  while (idx < words.length) {
    const w = words[idx++];
    const r = await probe(w);
    done += 1;
    if (r.status > 0 && r.status !== 404) {
      found.push(r);
      if (!args.json) console.log(`${r.status}\t${r.length}\t${r.url}${r.location ? "  -> " + r.location : ""}`);
    }
    if (args.delay > 0) await sleep(args.delay);
  }
}
const workers = [];
for (let i = 0; i < Math.min(args.threads, words.length); i += 1) workers.push(worker());
await Promise.all(workers);
found.sort((a, b) => (a.word < b.word ? -1 : 1));
const report = { base, tested: done, found: found.length, results: found };
if (args.json) console.log(JSON.stringify(report, null, 2));
else console.log(`DIR-BRUTE-DONE tested=${done} found=${found.length}`);
process.exit(found.length ? 0 : 1);

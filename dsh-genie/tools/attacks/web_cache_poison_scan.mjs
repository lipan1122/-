#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// web_cache_poison_scan.mjs — 缓存投毒探测：注入 X-Forwarded-Host 等头后二次请求，检测响应是否固化攻击者域名
// 用法: node tools/attacks/web_cache_poison_scan.mjs <url> [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
const jsonMode = args.includes("--json");
if (!target) { console.error("用法: node tools/attacks/web_cache_poison_scan.mjs <url> [--json]"); process.exit(2); }
const POISON = "evil.genie-cache.example";
const HEADERS = [
  ["X-Forwarded-Host", POISON],
  ["X-Forwarded-Scheme", "http"],
  ["X-Forwarded-Prefix", "/" + POISON],
  ["X-Original-URL", "/" + POISON],
  ["X-Rewrite-URL", "/" + POISON],
  ["X-Host", POISON],
];
async function get(url, headers) {
  try {
    const res = await fetch(url, { headers: Object.assign({ "user-agent": UA }, headers || {}), redirect: "manual", signal: AbortSignal.timeout(12000) });
    const text = await res.text();
    return { status: res.status, headers: Object.fromEntries(res.headers.entries()), text };
  } catch (e) { return { status: 0, headers: {}, text: "" }; }
}
const baseline = await get(target);
const cacheSignals = ["x-cache", "cf-cache-status", "age", "via", "x-proxy-cache", "x-fastly-request-id"].filter((h) => baseline.headers[h] !== undefined);
const findings = [];
const attempts = [];
for (const [h, v] of HEADERS) {
  const r1 = await get(target, { [h]: v });
  const r2 = await get(target + (target.includes("?") ? "&" : "?") + "_genie_cb=" + Date.now(), {});
  const hit1 = r1.text.includes(POISON) || Object.values(r1.headers).some((x) => String(x).includes(POISON));
  const hit2 = r2.text.includes(POISON) || Object.values(r2.headers).some((x) => String(x).includes(POISON));
  attempts.push({ header: h, status: r1.status, reflectedInFirst: hit1, reflectedInCacheRequest: hit2 });
  if (hit1 || hit2) findings.push({ type: "cache-poisoning-suspect", header: h, value: v, reflectedInFirst: hit1, reflectedAfterCache: hit2, cacheSignals });
}
const out = { target, cacheSignals, attempts, findings, verdict: findings.length ? "cache-poison-suspect" : "no-finding", note: "反射到响应或缓存命中页均标记；无缓存信号头时结论偏保守" };
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`CACHE-POISON ${target} cacheSignals=${cacheSignals.join(",") || "-"} findings=${findings.length}`);
  for (const f of findings) console.log(`  [HIT?] ${f.header}:${f.value} first=${f.reflectedInFirst} cached=${f.reflectedAfterCache}`);
}

#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// web_proto_pollution_scan.mjs — 原型链污染探测：query / JSON body 提交 __proto__ 载荷，检测反射或异常
// 用法: node tools/attacks/web_proto_pollution_scan.mjs <url> [--param q] [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
const jsonMode = args.includes("--json");
const pi = args.indexOf("--param"); const param = pi >= 0 ? (args[pi + 1] || "q") : "q";
if (!target) { console.error("用法: node tools/attacks/web_proto_pollution_scan.mjs <url> [--param q] [--json]"); process.exit(2); }
const MARK = "geniePolluted123";
const probes = [
  { where: "query", name: "__proto__[polluted]", url: target + (target.includes("?") ? "&" : "?") + encodeURIComponent("__proto__[polluted]") + "=" + MARK },
  { where: "query", name: "constructor[prototype][polluted]", url: target + (target.includes("?") ? "&" : "?") + encodeURIComponent("constructor[prototype][polluted]") + "=" + MARK },
  { where: "query", name: "__proto__.polluted", url: target + (target.includes("?") ? "&" : "?") + "__proto__.polluted=" + MARK },
  { where: "query-param", name: param + "[__proto__][polluted]", url: target + (target.includes("?") ? "&" : "?") + encodeURIComponent(param + "[__proto__][polluted]") + "=" + MARK },
];
const bodyVariants = [
  JSON.stringify({ __proto__: { polluted: MARK } }),
  JSON.stringify({ constructor: { prototype: { polluted: MARK } } }),
];
const findings = [];
const attempts = [];
for (const p of probes) {
  try {
    const res = await fetch(p.url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12000) });
    const text = await res.text();
    const hit = text.includes(MARK);
    attempts.push({ where: p.where, probe: p.name, status: res.status, len: text.length, reflected: hit });
    if (hit) findings.push({ type: "prototype-pollution-suspect", probe: p.name, status: res.status, evidence: text.slice(Math.max(0, text.indexOf(MARK) - 60), text.indexOf(MARK) + 60) });
  } catch (e) { attempts.push({ where: p.where, probe: p.name, error: String(e.message || e) }); }
}
for (const b of bodyVariants) {
  try {
    const res = await fetch(target, { method: "POST", headers: { "user-agent": UA, "content-type": "application/json" }, body: b, signal: AbortSignal.timeout(12000) });
    const text = await res.text();
    const hit = text.includes(MARK);
    attempts.push({ where: "json-body", probe: b.slice(0, 40), status: res.status, len: text.length, reflected: hit });
    if (hit) findings.push({ type: "prototype-pollution-suspect", probe: "json:" + b.slice(0, 40), status: res.status, evidence: text.slice(0, 120) });
  } catch (e) { attempts.push({ where: "json-body", error: String(e.message || e) }); }
}
const out = { target, marker: MARK, attempts, findings, verdict: findings.length ? "proto-pollution-suspect" : "no-finding" };
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`PROTO-SCAN ${target} probes=${attempts.length} findings=${findings.length}`);
  for (const f of findings) console.log(`  [HIT?] ${f.probe} status=${f.status}`);
}

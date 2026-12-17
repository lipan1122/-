#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// web_deserialize_scan.mjs — 反序列化探测：PHP / Java / Python pickle / Node 原型链污染 常见指纹
// 用法: node tools/attacks/web_deserialize_scan.mjs <url> [--param data] [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith("--"));
const jsonMode = args.includes("--json");
let param = "data";
const pi = args.indexOf("--param"); if (pi >= 0) param = args[pi + 1] || "data";
if (!url) { console.error("用法: node tools/attacks/web_deserialize_scan.mjs <url> [--param data] [--json]"); process.exit(2); }

const PAYLOADS = [
  { type: "php", name: "O:8:stdClass", payload: 'O:8:"stdClass":0:{}', err: /unserialize\(\)|__PHP_Incomplete_Class|Notice: unserialize|Fatal error/i },
  { type: "php", name: "O:5:Test", payload: 'O:5:"TestX":0:{}', err: /unserialize\(\)|__PHP_Incomplete_Class|Fatal error/i },
  { type: "java", name: "rO0AB base64", payload: "rO0ABXQABHRlc3Q=", err: /InvalidClassException|ClassNotFoundException|ObjectInputStream|readObject|StreamCorruptedException/i },
  { type: "pickle", name: "pickle base64", payload: "gASVAgAAAAAAAABdlC4=", err: /pickle|UnpicklingError|__reduce__|invalid load key/i },
  { type: "node", name: "prototype pollution JSON", payload: '{"__proto__":{"polluted":"1"}}', err: /Cannot set property|polluted/i },
];

const findings = [];
const attempts = [];
for (const p of PAYLOADS) {
  for (const where of ["body", "query"]) {
    let status = 0, text = "";
    try {
      const res = where === "body"
        ? await fetch(url, { method: "POST", headers: { "user-agent": UA, "content-type": "application/json" }, body: p.payload, signal: AbortSignal.timeout(12000) })
        : await fetch(url + (url.includes("?") ? "&" : "?") + encodeURIComponent(param) + "=" + encodeURIComponent(p.payload), { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12000) });
      status = res.status; text = await res.text();
    } catch (e) { text = ""; }
    const hit = p.err.test(text);
    attempts.push({ type: p.type, payload: p.name, where, status, len: text.length, hit });
    if (hit) findings.push({ type: p.type, payload: p.name, where, status, evidence: (text.match(p.err) || [""])[0].slice(0, 100) });
  }
}
const out = { url, param, tested: attempts.length, verdict: findings.length ? "deser-suspect" : "no-finding", findings, attempts };
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`DESER-SCAN ${url} tested=${attempts.length} findings=${findings.length}`);
  for (const f of findings) console.log(`  [HIT?] ${f.type} ${f.payload} via ${f.where} -> ${f.evidence}`);
}
process.exit(0);

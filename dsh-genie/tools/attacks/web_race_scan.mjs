#!/usr/bin/env node
// web_race_scan.mjs — Web 竞态条件测试：并发重放同一请求，检测多次成功
// 用法: node tools/attacks/web_race_scan.mjs <url> [--method POST] [--data '{"code":"SAVE10"}'] [--concurrency 20] [--rounds 1] [--json]
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
const args = process.argv.slice(2);
const url = args.find((a) => /^https?:\/\//i.test(a));
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] !== undefined ? args[i + 1] : d) : d; };
const jsonMode = args.includes("--json");
if (!url) { console.error("用法: node tools/attacks/web_race_scan.mjs <url> [--method POST] [--data JSON] [--concurrency 20] [--rounds 1] [--json]"); process.exit(2); }
const METHOD = String(opt("--method", "POST")).toUpperCase();
const DATA = opt("--data", "");
const CONC = Math.max(2, Number(opt("--concurrency", "20")) || 20);
const ROUNDS = Math.max(1, Number(opt("--rounds", "1")) || 1);
const out = { ok: true, url, method: METHOD, concurrency: CONC, rounds: [], findings: [], verdict: "no-finding" };
function isSuccess(status, text, baselineLen) {
  if (status < 200 || status >= 300) return false;
  let j = null; try { j = JSON.parse(text); } catch {}
  if (j && typeof j === "object") {
    if (j.success === true || j.ok === true || j.valid === true || j.vip === true) return true;
    if (j.code === 0 || j.code === "0" || j.code === "OK" || j.code === "SUCCESS") return true;
    if (j.success === false) return false;
  }
  return /("success"\s*:\s*true|成功|兑换成功|领取成功|\bOK\b)/.test(text) || /\bok\b/i.test(text) && !/\bnot\s+ok\b/i.test(text);
}
async function req() {
  const init = { method: METHOD, headers: { "user-agent": "Mozilla/5.0" } };
  if (DATA && METHOD !== "GET") { init.body = DATA; init.headers["content-type"] = "application/json"; }
  const r = await fetch(url, init);
  const text = await r.text();
  return { status: r.status, success: isSuccess(r.status, text), len: text.length, snippet: text.slice(0, 100) };
}
const base = await req();
for (let round = 1; round <= ROUNDS; round += 1) {
  const res = await Promise.all(Array.from({ length: CONC }, () => req().catch((e) => ({ status: 0, success: false, len: 0, snippet: String(e.message || e) }))));
  const okCount = res.filter((r) => r.success).length;
  const statuses = {};
  for (const r of res) statuses[r.status] = (statuses[r.status] || 0) + 1;
  const row = { round, sent: CONC, successCount: okCount, baseline: { status: base.status, success: base.success, len: base.len }, statuses };
  out.rounds.push(row);
  if (okCount >= 2) out.findings.push({ type: "race-condition", round, successCount: okCount, sent: CONC, baselineSuccess: base.success, detail: `并发 ${CONC} 次中 ${okCount} 次成功（baseline success=${base.success}）` });
  else if (base.success && okCount === 1) out.findings.push({ type: "baseline-success-single", round, detail: "单次即成功，服务端可能未做限次（非并发放大）" });
}
out.verdict = out.findings.some((f) => f.type === "race-condition") ? "race-vuln-found" : (out.findings.length ? "needs-review" : "no-finding");
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`WEBRACE ${url} ${METHOD} concurrency=${CONC} rounds=${ROUNDS} verdict=${out.verdict}`);
  for (const r of out.rounds) console.log(`  round${r.round}: success=${r.successCount}/${r.sent} statuses=${JSON.stringify(r.statuses)} baseline=${r.baseline.status}/${r.baseline.success}`);
  for (const f of out.findings) console.log(`  [${f.type}] ${f.detail}`);
}

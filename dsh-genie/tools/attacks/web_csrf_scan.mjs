#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// web_csrf_scan.mjs — 表单 CSRF token 检查（POST 表单缺 token 即候选）
// 用法: node tools/attacks/web_csrf_scan.mjs <pageUrl> [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const args = process.argv.slice(2);
const pageUrl = args.find((a) => !a.startsWith("--"));
const jsonMode = args.includes("--json");
if (!pageUrl) { console.error("用法: node tools/attacks/web_csrf_scan.mjs <pageUrl> [--json]"); process.exit(2); }
let page;
try {
  const res = await fetch(pageUrl, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(12000) });
  page = await res.text();
} catch (e) { console.error("fetch failed: " + String(e.message || e)); process.exit(1); }
const forms = [];
const re = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
let m;
while ((m = re.exec(page))) {
  const attrs = m[1] || "", inner = m[2] || "";
  const act = /\baction\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
  const meth = /\bmethod\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
  const action = act ? (act[1] || act[2] || act[3] || "") : "";
  const method = (meth ? (meth[1] || meth[2] || meth[3]) : "GET").toUpperCase();
  const names = [];
  const ire = /<input\b[^>]*>/gi; let im;
  while ((im = ire.exec(inner))) {
    const nm = /\bname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(im[0]);
    if (nm) names.push(nm[1] || nm[2] || nm[3]);
  }
  const hasToken = names.some((n) => /csrf|token|authenticity|xsrf|_token/i.test(n));
  forms.push({ action: action ? (() => { try { return new URL(action, pageUrl).toString(); } catch { return action; } })() : pageUrl, method, fields: names, hasCsrfToken: hasToken });
}
const findings = forms.filter((f) => f.method === "POST" && !f.hasCsrfToken).map((f) => ({ type: "csrf-candidate", action: f.action, fields: f.fields, detail: "POST form without csrf/token field" }));
const out = { url: pageUrl, forms: forms.length, postForms: forms.filter((f) => f.method === "POST").length, formsDetail: forms, findings, verdict: findings.length ? "csrf-suspect" : "no-finding" };
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`CSRF-SCAN ${pageUrl} forms=${forms.length} findings=${findings.length}`);
  for (const f of findings) console.log(`  [HIT?] ${f.action} fields=${f.fields.join(",")}`);
}

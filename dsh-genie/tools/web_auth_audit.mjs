#!/usr/bin/env node
// web_auth_audit.mjs — 黑盒登录 / 管理员权限审计 CLI（与 nv_web_audit 同一内核 web-audit.js）
// 用法:
//   node tools/web_auth_audit.mjs http://target
//   node tools/web_auth_audit.mjs http://target/api/login --mode sqli --timeout 15000 --out report.json
import { writeFileSync } from "node:fs";
import { auditLogin } from "../web-audit.js";

function parseArgs(argv) {
  const out = { url: "", mode: "full", timeoutMs: 15000, out: "" };
  const rest = argv.slice(2);
  for (let i = 0; i < rest.length; i += 1) {
    const a = rest[i];
    if (a === "--mode") out.mode = rest[++i] || "full";
    else if (a === "--timeout") out.timeoutMs = Number(rest[++i]) || 15000;
    else if (a === "--out") out.out = rest[++i] || "";
    else if (a === "--login-path") out.loginPath = rest[++i] || "";
    else if (a === "--user-field") out.userField = rest[++i] || "";
    else if (a === "--pass-field") out.passField = rest[++i] || "";
    else if (!a.startsWith("--") && !out.url) out.url = a;
  }
  return out;
}

const args = parseArgs(process.argv);
if (!args.url) {
  console.error("用法: node tools/web_auth_audit.mjs <url> [--mode full|default|sqli|nosql] [--timeout 15000] [--out report.json]");
  process.exit(2);
}

try {
  const r = await auditLogin({
    url: args.url,
    loginPath: args.loginPath,
    userField: args.userField,
    passField: args.passField,
    mode: args.mode,
    timeoutMs: args.timeoutMs,
  });
  console.log(`WEB-AUDIT target=${r.target.base} login=${r.target.loginUrl} encoding=${r.target.encoding} fields=${r.target.fields.user}/${r.target.fields.pass}`);
  console.log(`attempts=${r.counts.attempts} findings=${r.counts.findings} verdict=${r.verdict} durationMs=${r.durationMs}`);
  for (const f of r.findings) {
    console.log(`  [HIT] ${f.type}  status=${f.status} len=${f.length}` + (f.payload ? `  payload=${JSON.stringify(f.payload)}` : "") + (f.adminEndpoint ? `  admin=${f.adminEndpoint}` : ""));
  }
  if (r.session) console.log(`  session: adminAccess=${r.session.adminAccess} adminEndpoint=${r.session.adminEndpoint || "-"} token=${r.session.token ? r.session.token.slice(0, 24) + "..." : "-"}`);
  if (args.out) {
    writeFileSync(args.out, JSON.stringify(r, null, 2) + "\n", "utf8");
    console.log(`report written: ${args.out}`);
  }
} catch (e) {
  console.error("WEB-AUDIT-FAIL " + String((e && e.message) || e));
  process.exit(1);
}

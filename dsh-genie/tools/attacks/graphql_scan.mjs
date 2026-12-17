#!/usr/bin/env node
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
// graphql_scan.mjs — GraphQL 端点探测：内省查询（__schema）、列出 query/mutation 字段、无鉴权提示
// 用法: node tools/attacks/graphql_scan.mjs <graphqlUrl> [--header "Authorization: Bearer x"] [--json]
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith("--"));
const jsonMode = args.includes("--json");
const headers = { "user-agent": UA, "content-type": "application/json", accept: "application/json" };
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === "--header" && args[i + 1]) {
    const h = args[i + 1];
    const c = h.indexOf(":");
    if (c > 0) headers[h.slice(0, c).trim()] = h.slice(c + 1).trim();
  }
}
if (!url) {
  console.error("用法: node tools/attacks/graphql_scan.mjs <graphqlUrl> [--header \"Authorization: Bearer x\"] [--json]");
  process.exit(2);
}
async function post(query) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify({ query }), signal: ctl.signal });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { json = null; }
    return { ok: true, status: res.status, text, json };
  } catch (e) {
    return { ok: false, status: 0, text: "", json: null, error: String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
  }
}
const INTRO = `{ __schema { queryType { name } mutationType { name } types { name kind fields { name } } } }`;
const r = await post(INTRO);
const out = { url, status: r.status, introspection: false, queryType: null, mutationType: null, types: 0, queries: [], mutations: [], findings: [] };
if (r.ok && r.status === 200 && r.json && r.json.data && r.json.data.__schema) {
  const s = r.json.data.__schema;
  out.introspection = true;
  out.queryType = s.queryType ? s.queryType.name : null;
  out.mutationType = s.mutationType ? s.mutationType.name : null;
  out.types = (s.types || []).length;
  const qType = (s.types || []).find((t) => t.name === out.queryType);
  const mType = (s.types || []).find((t) => t.name === out.mutationType);
  out.queries = (qType && qType.fields ? qType.fields.map((f) => f.name) : []).slice(0, 200);
  out.mutations = (mType && mType.fields ? mType.fields.map((f) => f.name) : []).slice(0, 200);
  out.findings.push({ type: "graphql-introspection-enabled", severity: "info", detail: `types=${out.types} queries=${out.queries.length} mutations=${out.mutations.length}` });
  // 无鉴权探测：查询 __typename
  const r2 = await post("{ __typename }");
  out.unauthTypename = Boolean(r2.ok && r2.status === 200 && r2.json && r2.json.data);
  if (out.unauthTypename) out.findings.push({ type: "graphql-unauth-query", severity: "medium", detail: JSON.stringify(r2.json.data).slice(0, 100) });
} else if (r.ok && r.json && r.json.errors) {
  out.errors = r.json.errors.map((e) => e.message).slice(0, 3);
  out.findings.push({ type: "graphql-introspection-disabled", severity: "info", detail: (out.errors[0] || "").slice(0, 100) });
} else {
  out.note = "no GraphQL response: " + (r.error || ("HTTP " + r.status + " " + (r.text || "").slice(0, 100)));
}
out.verdict = out.findings.some((f) => f.severity !== "info") ? "graphql-issues" : (out.introspection ? "graphql-introspection" : "no-finding");
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`GRAPHQL-SCAN ${url} status=${r.status} introspection=${out.introspection} types=${out.types} queries=${out.queries.length} mutations=${out.mutations.length}`);
  for (const f of out.findings) console.log(`  [${f.severity}] ${f.type}: ${f.detail}`);
  if (out.queries.length) console.log("  queries:", out.queries.slice(0, 30).join(", "));
  if (out.mutations.length) console.log("  mutations:", out.mutations.slice(0, 30).join(", "));
}
process.exit(0);

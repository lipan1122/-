#!/usr/bin/env node
// check_update.mjs — 检查 GitHub 最新 Release / tag 与本机版本差异
// 用法: node tools/check_update.mjs [--json]
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const current = pkg.version || "0.0.0";
const repo = (() => {
  try {
    const m = /github\.com\/([^/]+)\/([^/.#]+)/.exec(pkg.repository && pkg.repository.url || "");
    return m ? m[1] + "/" + m[2] : "lipan1122/-";
  } catch { return "lipan1122/-"; }
})();
function cmp(a, b) {
  const pa = String(a).replace(/^v/, "").split(".").map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/, "").split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i += 1) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1; }
  return 0;
}
const out = { current, repo, latest: null, updateAvailable: false, url: null, note: "" };
try {
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { "user-agent": "dsh-genie-check-update" }, signal: AbortSignal.timeout(12000) });
  if (res.ok) {
    const j = await res.json();
    out.latest = j.tag_name || j.name || null;
    out.url = j.html_url || null;
    out.updateAvailable = Boolean(out.latest && cmp(out.latest, current) > 0);
  } else if (res.status === 404) {
    out.note = "no releases published; compare against main branch manually";
  } else {
    out.note = "HTTP " + res.status;
  }
} catch (e) {
  out.note = "network error: " + String(e.message || e);
}
console.log(JSON.stringify(out, null, 2));

#!/usr/bin/env node
// nuclei_scan.mjs — nuclei 模板/CVE 扫描封装；未安装时输出准确安装与运行命令
// 用法: node tools/attacks/nuclei_scan.mjs <url> [--templates "cves/"] [--severity "high,critical"] [--json]
import { spawnSync } from "node:child_process";
import { installWebAuth } from "./_web_auth.mjs";
installWebAuth();
const args = process.argv.slice(2);
const url = args.find((a) => /^https?:\/\//i.test(a));
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] !== undefined ? args[i + 1] : d) : d; };
const jsonMode = args.includes("--json");
if (!url) { console.error("用法: node tools/attacks/nuclei_scan.mjs <url> [--templates cves/] [--severity high,critical] [--json]"); process.exit(2); }
const templates = opt("--templates", "cves/");
const severity = opt("--severity", "high,critical");
const out = { ok: true, url, installed: false, command: `nuclei -u ${url} -t ${templates} -severity ${severity} -jsonl -silent -timeout 10`, findings: [], errors: [] };
let has = false;
try { const v = spawnSync("nuclei", ["-version"], { encoding: "utf8", timeout: 8000, shell: true }); has = v.status === 0; } catch { has = false; }
if (!has) {
  out.hint = "未安装 nuclei：go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest 或从 https://github.com/projectdiscovery/nuclei/releases 下载；模板更新 nuclei -update-templates";
  out.ok = true;
} else {
  out.installed = true;
  const argv = ["-u", url, "-t", templates, "-severity", severity, "-jsonl", "-silent", "-timeout", "10", "-disable-update-check"];
  const hdrs = {}; try { Object.assign(hdrs, JSON.parse(process.env.GENIE_WEB_HEADERS || "{}")); } catch {}
  for (const k of Object.keys(hdrs)) if (k === "cookie" || k === "authorization") argv.push("-H", `${k}: ${hdrs[k]}`);
  const r = spawnSync("nuclei", argv, { encoding: "utf8", timeout: 180000, maxBuffer: 8 * 1024 * 1024, shell: true });
  if (r.error) out.errors.push(String(r.error.message || r.error));
  for (const line of String(r.stdout || "").split(/\r?\n/)) {
    if (!line.trim().startsWith("{")) continue;
    try {
      const j = JSON.parse(line);
      out.findings.push({ type: "nuclei:" + (j.templateID || "unknown"), url: j.host || url, matched: j["matched-at"] || "", severity: j.info && j.info.severity || "info", name: j.info && j.info.name || "" });
    } catch {}
  }
  if (r.stderr) out.errors.push(String(r.stderr).slice(0, 300));
}
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`NUCLEI ${url} installed=${out.installed} findings=${out.findings.length}`);
  if (!out.installed) { console.log("  $ " + out.command); console.log("  " + out.hint); }
  for (const f of out.findings.slice(0, 20)) console.log(`  [${f.severity}] ${f.type} ${f.matched}`);
}

#!/usr/bin/env node
// preflight_env.mjs — v3.4.7：任务前置条件检查（样本是否存在 / 目标是否可达 / 外部 CLI 是否安装）。
// 输出结构化 JSON；缺失项给下一步命令，不伪造样本、目标或工具的成功结果。
import { existsSync, statSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

const INSTALL_HINTS = {
  sqlmap: "pip install sqlmap / apt install sqlmap",
  ffuf: "go install github.com/ffuf/ffuf/v2@latest",
  nuclei: "go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest",
  hashcat: "apt install hashcat / brew install hashcat",
  john: "apt install john / brew install john",
  nmap: "apt install nmap / brew install nmap",
  apktool: "apt install apktool / brew install apktool",
  jadx: "brew install jadx / scoop install jadx",
  frida: "pip install frida-tools",
  mitmproxy: "pip install mitmproxy",
  ghidra: "下载 Ghidra 并加入 PATH（需要 JDK 17+）",
  x64dbg: "下载 x64dbg 并加入 PATH",
  ida: "安装 IDA Pro 并加入 PATH",
  radare2: "apt install radare2 / brew install radare2",
  kubectl: "安装 kubectl 并配置 kubeconfig",
  "google-chrome": "安装 Chrome/Chromium 并加入 PATH",
};

export function whichCommand(cmd) {
  const probe = process.platform === "win32" ? "where" : "which";
  const r = spawnSync(probe, [cmd], { encoding: "utf8", windowsHide: true });
  const out = String(r.stdout || "").trim().split(/\r?\n/).filter(Boolean);
  return { found: r.status === 0 && out.length > 0, path: out[0] || "" };
}

export async function runPreflight({ sample, target, tools = [], timeoutMs = 5000 } = {}) {
  const checks = [];
  const nextSteps = [];
  if (sample) {
    const abs = path.resolve(sample);
    if (!existsSync(abs) || !statSync(abs).isFile()) {
      checks.push({ name: "sample", status: "fail", detail: "sample not found: " + abs, hint: "提供本地样本路径；无样本时只使用通用定位脚本/Frida 模板，不能声称真实偏移或算法" });
      nextSteps.push("确认样本路径，或改用 nv_attack tool=frida / liclocate 等样本无关模板");
    } else {
      const st = statSync(abs);
      const hash = st.size <= 100 * 1024 * 1024 ? createHash("sha256").update(readFileSync(abs)).digest("hex") : "skipped(>100MB)";
      checks.push({ name: "sample", status: "pass", detail: `${abs} size=${st.size} sha256=${hash}` });
    }
  }
  if (target) {
    let u;
    try { u = new URL(target); if (!/^https?:$/.test(u.protocol)) throw new Error("protocol must be http/https"); }
    catch (e) { checks.push({ name: "target", status: "fail", detail: "invalid target URL: " + String(e.message || e), hint: "使用 http(s)://host:port/path" }); }
    if (u && /^https?:$/.test(u.protocol)) {
      const t0 = Date.now();
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), Math.max(100, Number(timeoutMs) || 5000));
        const res = await fetch(u, { method: "HEAD", redirect: "manual", signal: ctrl.signal, headers: { "User-Agent": "dsh-genie-preflight/3.4.8" } });
        try { await res.body?.cancel(); } catch { /* HEAD no body */ }
        clearTimeout(timer);
        checks.push({ name: "target", status: "pass", detail: `${u.origin} reachable HTTP ${res.status} in ${Date.now() - t0}ms` });
      } catch (e) {
        const msg = e && e.name === "AbortError" ? `timeout after ${timeoutMs}ms` : String((e && e.cause && e.cause.message) || (e && e.message) || e);
        checks.push({ name: "target", status: "fail", detail: `${u.origin} unreachable: ${msg}`, hint: "检查 DNS/VPN/代理/端口；不可达时不能声称目标存在漏洞" });
        nextSteps.push(`先验证可达性：curl -sS -o /dev/null -w "%{http_code}\\n" --max-time 5 ${target}`);
      }
    }
  }
  for (const raw of tools) {
    const tool = String(raw || "").trim();
    if (!tool) continue;
    const r = whichCommand(tool);
    if (r.found) checks.push({ name: "tool", status: "pass", detail: `${tool} -> ${r.path}` });
    else {
      checks.push({ name: "tool", status: "fail", detail: `${tool} not found on PATH`, hint: INSTALL_HINTS[tool] || `安装 ${tool} 并加入 PATH` });
      nextSteps.push(INSTALL_HINTS[tool] || `安装 ${tool} 并加入 PATH`);
    }
  }
  const failed = checks.filter((c) => c.status === "fail");
  return { ok: failed.length === 0, checks, nextSteps: [...new Set(nextSteps)], generatedAt: new Date().toISOString() };
}

export function parseCli(argv) {
  const out = { tools: [], timeoutMs: 5000, json: true };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--sample") out.sample = argv[++i];
    else if (a === "--target") out.target = argv[++i];
    else if (a === "--tools") out.tools = String(argv[++i] || "").split(",").map((s) => s.trim()).filter(Boolean);
    else if (a === "--timeout-ms") out.timeoutMs = Number(argv[++i]) || 5000;
    else if (a === "--json") out.json = true;
    else if (a === "--help" || a === "-h") out.help = true;
  }
  return out;
}

async function main() {
  const args = parseCli(process.argv.slice(2));
  if (args.help) {
    console.log("usage: node tools/preflight_env.mjs [--sample PATH] [--target URL] [--tools ffuf,sqlmap,node] [--timeout-ms 5000] [--json]");
    return;
  }
  if (!args.sample && !args.target && !args.tools.length) {
    console.error("usage: node tools/preflight_env.mjs [--sample PATH] [--target URL] [--tools a,b,c] [--timeout-ms 5000]");
    process.exit(2);
  }
  const res = await runPreflight(args);
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

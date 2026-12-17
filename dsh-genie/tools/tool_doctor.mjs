#!/usr/bin/env node
// tool_doctor.mjs — v3.4.8（对应第 8 条）：外部 CLI 与设备连接诊断，平台化安装命令（Windows/macOS/Linux）。
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const TOOL_HINTS = {
  node: { win32: "winget install OpenJS.NodeJS.LTS", darwin: "brew install node", linux: "apt install nodejs npm" },
  python: { win32: "winget install Python.Python.3.12", darwin: "brew install python@3.12", linux: "apt install python3 python3-pip" },
  sqlmap: { win32: "pip install sqlmap", darwin: "pip install sqlmap", linux: "apt install sqlmap" },
  ffuf: { win32: "go install github.com/ffuf/ffuf/v2@latest", darwin: "brew install ffuf", linux: "go install github.com/ffuf/ffuf/v2@latest" },
  nuclei: { win32: "go install github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest", darwin: "brew install nuclei", linux: "go install github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest" },
  hashcat: { win32: "winget install hashcat", darwin: "brew install hashcat", linux: "apt install hashcat" },
  john: { win32: "下载 jumbo john 加入 PATH", darwin: "brew install john", linux: "apt install john" },
  nmap: { win32: "winget install Insecure.Nmap", darwin: "brew install nmap", linux: "apt install nmap" },
  apktool: { win32: "scoop install apktool", darwin: "brew install apktool", linux: "apt install apktool" },
  jadx: { win32: "scoop install jadx", darwin: "brew install jadx", linux: "scoop/下载 jadx 并加入 PATH" },
  frida: { win32: "pip install frida-tools", darwin: "pip install frida-tools", linux: "pip install frida-tools" },
  mitmproxy: { win32: "pip install mitmproxy", darwin: "brew install mitmproxy", linux: "pip install mitmproxy" },
  ghidra: { win32: "下载 Ghidra 加入 PATH（JDK 17+）", darwin: "brew install ghidra", linux: "下载 Ghidra 加入 PATH（JDK 17+）" },
  radare2: { win32: "下载 radare2 加入 PATH", darwin: "brew install radare2", linux: "apt install radare2" },
  adb: { win32: "winget install Google.PlatformTools", darwin: "brew install android-platform-tools", linux: "apt install adb" },
  frida_ps: { win32: "pip install frida-tools", darwin: "pip install frida-tools", linux: "pip install frida-tools" },
  kubectl: { win32: "winget install Kubernetes.kubectl", darwin: "brew install kubectl", linux: "apt install kubectl" },
};

export function installHint(tool, platform = process.platform) {
  const row = TOOL_HINTS[tool];
  if (!row) return `安装 ${tool} 并加入 PATH`;
  return row[platform] || row.linux || `安装 ${tool} 并加入 PATH`;
}

export function which(cmd) {
  const probe = process.platform === "win32" ? "where" : "which";
  const r = spawnSync(probe, [cmd], { encoding: "utf8", windowsHide: true });
  const out = String(r.stdout || "").trim().split(/\r?\n/).filter(Boolean);
  return { found: r.status === 0 && out.length > 0, path: out[0] || "" };
}

export function runDoctor({ tools = [], checkDevices = false } = {}) {
  const list = tools.length ? tools : Object.keys(TOOL_HINTS).filter((t) => !t.includes("_") && t !== "frida_ps");
  const out = [];
  for (const t of list) {
    const r = which(t);
    out.push({ tool: t, found: r.found, path: r.path, ...(r.found ? {} : { install: installHint(t) }) });
  }
  const devices = [];
  if (checkDevices) {
    const adb = which("adb");
    if (adb.found) {
      const r = spawnSync("adb", ["devices"], { encoding: "utf8", timeout: 4000, windowsHide: true });
      const lines = String(r.stdout || "").split(/\r?\n/).filter((l) => l.includes("\t") && !l.startsWith("List"));
      devices.push({ kind: "adb", available: true, devices: lines.map((l) => { const [id, state] = l.split("\t"); return { id, state: String(state || "").trim() }; }) });
    } else devices.push({ kind: "adb", available: false, hint: installHint("adb"), note: "未安装 adb；安装后执行 adb devices 并开启 USB 调试" });
    const fr = which("frida");
    if (fr.found) {
      const r = spawnSync("frida-ps", ["-U"], { encoding: "utf8", timeout: 5000, windowsHide: true });
      devices.push({ kind: "frida", available: r.status === 0, hint: r.status === 0 ? undefined : "连接 USB 设备并启动 frida-server：frida-ps -U；或 frida-ps -H <host:port>" });
    } else devices.push({ kind: "frida", available: false, hint: installHint("frida_ps"), note: "未安装 frida-tools" });
  }
  const missing = out.filter((x) => !x.found);
  return { ok: missing.length === 0, platform: process.platform, checked: out.length, found: out.length - missing.length, missing: missing.length, tools: out, devices };
}

function parse(argv) {
  const o = { tools: [], checkDevices: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--tools") o.tools = String(argv[++i] || "").split(",").map((s) => s.trim()).filter(Boolean);
    else if (a === "--devices") o.checkDevices = true;
    else if (a === "--help" || a === "-h") o.help = true;
  }
  return o;
}

const o = parse(process.argv.slice(2));
if (o.help) { console.log("usage: node tools/tool_doctor.mjs [--tools node,python,adb,frida] [--devices]"); }
else if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const res = runDoctor(o);
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.missing === 0 ? 0 : 1);
}

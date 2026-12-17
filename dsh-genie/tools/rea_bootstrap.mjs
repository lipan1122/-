#!/usr/bin/env node
// rea_bootstrap.mjs — 在其他电脑上为 dsh-genie 安装/检测 REA MCP 运行时（rea-agents@6.9.0）
// 用法: node tools/rea_bootstrap.mjs [--check] [--quiet] [--version 6.9.0] [--json]
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { homedir } from "node:os";
import { findReaScript } from "../lib/rea-bridge.js";

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const quiet = args.includes("--quiet");
const jsonMode = args.includes("--json");
const ver = (() => { const i = args.indexOf("--version"); return i >= 0 ? args[i + 1] : "6.9.0"; })();
const home = homedir();
const dshCands = [process.env.DSH_HOME, join(home, ".dsh"), join(home, "Library", "Application Support", "DeepSeek Harness", "dsh-home"), join(home, "Library", "Application Support", "DeepSeek Harness"), join(home, "Library", "Application Support", "DSH Desktop", "dsh-home")].filter(Boolean);
const base = dshCands.find((c) => existsSync(join(c, "profiles"))) || dshCands[0];
const target = join(base, "rea");
const out = { ok: false, action: checkOnly ? "check" : "install", target, script: "", version: ver, attempts: [] };

let found = findReaScript();
if (found) out.script = found;
if (!checkOnly && !found) {
  try {
    mkdirSync(target, { recursive: true });
    writeFileSync(join(target, "package.json"), JSON.stringify({ name: "dsh-genie-rea-runtime", private: true, version: "1.0.0" }, null, 2), "utf8");
    const tries = [
      ["npm", ["install", `rea-agents@${ver}`, "--no-save", "--no-package-lock", "--prefix", target]],
      ["pnpm", ["--dir", target, "add", `rea-agents@${ver}`]],
    ];
    for (const [cmd, argv] of tries) {
      try {
        const r = spawnSync(cmd, argv, { encoding: "utf8", timeout: 300000, shell: true, windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
        out.attempts.push({ cmd: [cmd].concat(argv).join(" "), status: r.status, error: r.error ? String(r.error.message || r.error) : "", tail: String(r.stderr || r.stdout || "").slice(-300) });
        if (existsSync(join(target, "node_modules", "rea-agents", "scripts", "rea.mjs"))) { out.ok = true; break; }
      } catch (e) { out.attempts.push({ cmd, error: String(e.message || e) }); }
    }
  } catch (e) { out.attempts.push({ error: String(e.message || e) }); }
  found = findReaScript();
}
if (found) { out.ok = true; out.script = found; }
if (!out.ok) out.hint = "REA 未安装：需要 Node.js/npm（或 pnpm）；安装后重跑 node tools/rea_bootstrap.mjs，再重启 DSH";
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else if (!quiet) {
  console.log(out.ok ? `[OK] REA runtime: ${out.script}` : `[!] REA runtime not found. ${out.hint || ""}`);
  if (!out.ok) for (const a of out.attempts) console.log("  tried:", a.cmd || "", a.status ?? "", (a.error || a.tail || "").slice(0, 160));
}
process.exit(out.ok || checkOnly ? 0 : 1);

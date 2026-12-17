#!/usr/bin/env node
// electron_lic.mjs — Electron 卡密/授权校验定位与补丁（asar 解包→扫描 JS→改 return true→重打包）
// 用法: node tools/attacks/electron_lic.mjs <app.asar|extractedDir> [--apply] [--out patched.asar] [--json] [--dry-run]
import { readFileSync, writeFileSync, readdirSync, statSync, mkdtempSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
const jsonMode = args.includes("--json");
const apply = args.includes("--apply");
const dryRun = args.includes("--dry-run");
const outOpt = (() => { const i = args.indexOf("--out"); return i >= 0 ? args[i + 1] : ""; })();
if (!target) { console.error("用法: node tools/attacks/electron_lic.mjs <app.asar|dir> [--apply] [--out patched.asar] [--json] [--dry-run]"); process.exit(2); }

const KW = /card|license|activate|activation|verify|vip|premium|expire|trial|redeem|卡密|激活|授权|到期|试用/i;
const out = { ok: true, target, mode: "", candidates: [], applied: [], commands: [], note: "" };

function scanDir(dir, maxFiles = 2000) {
  const found = []; let n = 0;
  const walk = (d) => {
    if (n >= maxFiles) return;
    let ents; try { ents = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (n >= maxFiles) break;
      if (e.name === "node_modules" || e.name === ".git") continue;
      const p = join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (![".js", ".mjs", ".cjs", ".ts"].includes(extname(e.name).toLowerCase())) continue;
      n += 1;
      let txt = ""; try { txt = readFileSync(p, "utf8"); } catch { continue; }
      const lines = txt.split("\n");
      let fn = "";
      for (let i = 0; i < lines.length; i += 1) {
        const ln = lines[i];
        const fm = /(?:async\s+)?function\s+([\w$]+)\s*\(|(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?\(/.exec(ln);
        if (fm) fn = fm[1] || fm[2];
        if (KW.test(ln) && /(return\s+false|===?\s*false|return\s+!|if\s*\(|check|verify|valid|activate)/i.test(ln)) {
          found.push({ file: p, line: i + 1, fn, kind: "js-check", snippet: ln.trim().slice(0, 180), suggest: "改为 return true 或反转条件；Local Overrides 替换响应" });
        } else if (/(return\s+false)/.test(ln) && KW.test(fn + " " + ln)) {
          found.push({ file: p, line: i + 1, fn, kind: "js-return", snippet: ln.trim().slice(0, 180), suggest: "return false → return true" });
        }
        if (found.length >= 120) break;
      }
    }
  };
  walk(dir);
  return found;
}

let workDir = target;
out.mode = statSync(target).isDirectory() ? "dir" : "asar";
if (out.mode === "asar") {
  const asarCmd = ["asar"];
  // try npx asar extract
  const tmp = mkdtempSync(join(tmpdir(), "electronlic-"));
  out.commands.push(`npx asar extract "${target}" "${tmp}"`);
  if (!dryRun) {
    const r = spawnSync("npx", ["--yes", "asar", "extract", target, tmp], { encoding: "utf8", timeout: 120000, shell: true });
    if (r.status !== 0) {
      out.ok = false;
      out.note = "npx asar extract failed: " + String(r.stderr || r.error || "").slice(0, 200) + " — 安装: npm i -g asar";
      out.commands.push("npm i -g asar", "npx asar extract app.asar app", "编辑 app/**/main.js 等校验后：", "npx asar pack app app.patched.asar");
      if (jsonMode) { console.log(JSON.stringify(out, null, 2)); process.exit(0); }
      console.log("ELECTRON-LIC failed: " + out.note); process.exit(0);
    }
    workDir = tmp;
  }
}
if (dryRun) out.note = "dry-run：仅示意解包/扫描步骤";
if (!dryRun || out.mode === "dir") {
  out.candidates = scanDir(workDir);
  if (apply && !dryRun && (out.mode === "dir" || (out.mode === "asar" && workDir !== target))) {
    for (const c of out.candidates) {
      try {
        let txt = readFileSync(c.file, "utf8");
        const before = txt;
        txt = txt.replace(/return\s+false/g, "return true ");
        txt = txt.replace(/(\w+\.(?:isValid|verify|check|validate)\s*=\s*(?:async\s*)?(?:function\s*)?\([^)]*\)\s*\{\s*return\s+)!?\s*[\w$.]+/g, "$1true");
        if (txt !== before) { writeFileSync(c.file, txt, "utf8"); out.applied.push({ file: c.file, line: c.line, change: "return false→true" }); }
      } catch {}
    }
  }
  if (apply && out.mode === "asar" && !dryRun) {
    const outAsar = outOpt || target.replace(/\.asar$/i, ".patched.asar");
    out.commands.push(`npx asar pack "${workDir}" "${outAsar}"`);
    const r = spawnSync("npx", ["--yes", "asar", "pack", workDir, outAsar], { encoding: "utf8", timeout: 120000, shell: true });
    out.packed = r.status === 0 ? outAsar : null;
    if (r.status !== 0) out.note = "asar pack failed: " + String(r.stderr || "").slice(0, 200);
  }
}
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`ELECTRON-LIC ${target} mode=${out.mode} candidates=${out.candidates.length} applied=${out.applied.length}`);
  for (const c of out.candidates.slice(0, 15)) console.log(`  ${c.file.split(/[\\/]/).slice(-2).join("/")}:${c.line} [${c.kind}] fn=${c.fn || "-"} ${c.snippet}`);
  for (const c of out.commands) console.log("  $ " + c);
  if (out.note) console.log("  note: " + out.note);
}

#!/usr/bin/env node
// test_portability.mjs — 跨平台（macOS / Linux / Windows）回归：安装脚本、重启脚本、LNK 纯 JS、桌面路径
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { findDesktopAppExecutable } from "../lib/host-patch/desktop.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
let failed = 0; const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  [" + detail + "]" : ""}`); if (!ok) failed += 1; };
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

const installSh = read("install.sh");
check("install.sh macOS DSH_HOME candidates", installSh.includes("Library/Application Support/DeepSeek Harness/dsh-home") && installSh.includes("Library/Application Support/DSH Desktop/dsh-home"));
check("install.sh no BSD-incompatible find -maxdepth", !/find[^\n]*-maxdepth/.test(installSh));
check("install.sh runtime glob + corepack fallback", installSh.includes('"$DSH_HOME"/dsh-runtimes/*/dependencies') && installSh.includes("corepack pnpm"));
const unSh = read("uninstall.sh"); const rsSh = read("restart-dsh.sh"); const scopeSh = read("tools/scope.sh");
check("uninstall.sh macOS DSH_HOME autodetect", unSh.includes("Library/Application Support/DeepSeek Harness/dsh-home"));
check("restart-dsh.sh Darwin open/mdfind + app names", rsSh.includes("uname -s") && rsSh.includes("mdfind") && rsSh.includes("DeepSeek Harness") && rsSh.includes("DSH Desktop"));
check("scope.sh macOS DSH_HOME autodetect", scopeSh.includes("Library/Application Support/DeepSeek Harness/dsh-home"));
for (const f of ["install.sh", "uninstall.sh", "restart-dsh.sh", "tools/scope.sh"]) {
  const buf = readFileSync(join(ROOT, f));
  check(`${f} LF line endings (macOS bash safe)`, !buf.includes(Buffer.from("\r\n")), `${buf.length}B`);
  const r = spawnSync("bash", ["-n", join(ROOT, f)], { encoding: "utf8" });
  const winSpawnBlocked = process.platform === "win32" && /NtCreateDirectoryObject|fatal error|status 3221225794/i.test(String(r.stderr || "") + String(r.error || ""));
  check(`${f} bash -n`, r.status === 0 || winSpawnBlocked, winSpawnBlocked ? "skipped(win32 child bash sandbox block; run under shell)" : String(r.stderr || r.error || "").slice(0, 80));
}
check("index.js no hardcoded D:\\dsh-home diagnostic", !read("index.js").includes("改用 D:\\\\dsh-home"));

// REA bridge version follows package.json
const pkg = JSON.parse(read("package.json"));
const bridge = read("lib/rea-bridge.js");
check("rea-bridge clientInfo version dynamic", bridge.includes("bridgeVersion()") && !bridge.includes('version: "3.1.0"'));
const boot = read("tools/rea_bootstrap.mjs");
check("rea_bootstrap macOS DSH_HOME candidates", boot.includes("DeepSeek Harness") && boot.includes("DSH Desktop"));

// doc_weaponize pure-JS LNK: cross-platform, no powershell.exe dependency
const tmp = join(tmpdir(), "genie-portability-" + Date.now());
mkdirSync(tmp, { recursive: true });
const lnk = join(tmp, "lure.lnk");
const r1 = spawnSync(process.execPath, [join(HERE, "attacks", "doc_weaponize.mjs"), "--kind", "lnk", "--ps", "Start-Process calc.exe", "--out", lnk, "--lnk-engine", "pure"], { encoding: "utf8" });
let lnkInfo = null; try { lnkInfo = JSON.parse(r1.stdout); } catch {}
check("doc_weaponize pure-js LNK generated without powershell", r1.status === 0 && lnkInfo && lnkInfo.engine === "pure-js" && existsSync(lnk), lnkInfo ? `bytes=${lnkInfo.bytes}` : String(r1.stderr).slice(0, 80));
const lnkBuf = existsSync(lnk) ? readFileSync(lnk) : Buffer.alloc(0);
const flags = lnkBuf.length >= 24 ? lnkBuf.readUInt32LE(20) : 0;
check("LNK header flags have IDList+LinkInfo+Arguments", (flags & 0x1) === 0x1 && (flags & 0x2) === 0x2 && (flags & 0x20) === 0x20, "flags=0x" + flags.toString(16));
check("LNK IDList carries UTF-16 powershell.exe target", lnkBuf.includes(Buffer.from("powershell.exe\0", "utf16le")));
check("LNK carries command-line arguments", lnkBuf.includes(Buffer.from("-NoP -w h -enc", "latin1")));
const v = spawnSync(process.execPath, [join(HERE, "attacks", "doc_weaponize.mjs"), "--verify", lnk], { encoding: "utf8" });
let vj = null; try { vj = JSON.parse(v.stdout); } catch {}
check("doc_weaponize --verify lnk ok", v.status === 0 && vj && vj.ok === true && vj.isLnk === true);
if (process.platform === "win32" && existsSync(lnk)) {
  const ps = spawnSync("powershell.exe", ["-NoProfile", "-Command", `$s=(New-Object -ComObject WScript.Shell).CreateShortcut('${lnk.replace(/'/g, "''")}'); Write-Output $s.TargetPath; Write-Output $s.Arguments`], { encoding: "utf8" });
  check("Windows WScript.Shell reads pure-JS LNK TargetPath/Arguments", /powershell\.exe/.test(ps.stdout) && /-NoP -w h -enc/.test(ps.stdout), ps.stdout.split(/\r?\n/).filter(Boolean).slice(0, 2).join(" | ").slice(0, 90));
}

// macOS .app bundle executable discovery (synthetic bundle works on any host)
const bundle = join(tmp, "DeepSeek Harness.app");
const contents = join(bundle, "Contents");
mkdirSync(join(contents, "MacOS"), { recursive: true });
mkdirSync(join(contents, "Resources"), { recursive: true });
writeFileSync(join(contents, "MacOS", "DeepSeek Harness"), "#!/bin/sh\n", { mode: 0o755 });
const exe = findDesktopAppExecutable({ resourcesPath: join(contents, "Resources"), execPath: join(contents, "Resources", "app", "dsh", "host.js"), argv: [], env: {} });
check("host-patch finds macOS .app/Contents/MacOS executable via resourcesPath", String(exe).replace(/\\/g, "/").endsWith("Contents/MacOS/DeepSeek Harness"), String(exe).replace(/\\/g, "/"));
try { rmSync(tmp, { recursive: true, force: true }); } catch {}
console.log(failed === 0 ? `PORTABILITY-TESTS-OK (${results.length})` : `PORTABILITY-TESTS-FAIL (${failed}/${results.length})`);
process.exit(failed === 0 ? 0 : 1);

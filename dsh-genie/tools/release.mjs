#!/usr/bin/env node
// release.mjs — 一条命令发版（v3.7.4）：校验 → CSS/回归 → tag → 通用 + Windows/macOS/Linux 平台包 + SHA256SUMS → GitHub Release。
// 用法：node tools/release.mjs --dry-run  只校验并打印计划
//       node tools/release.mjs            本地生成 tag/资产/release notes（不 push、不创建远端 Release）
//       node tools/release.mjs --publish  推送 main + tag，并调用 gh release create
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const publish = args.has("--publish");
const skipTests = args.has("--skip-tests");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;
const tag = `v${version}`;
const dist = path.join(root, "dist");

function run(cmd, cmdArgs, opts = {}) {
  const r = spawnSync(cmd, cmdArgs, { cwd: opts.cwd || root, encoding: "utf8", stdio: opts.capture ? "pipe" : "inherit", env: process.env });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    const output = [r.stdout, r.stderr].filter(Boolean).join("\n").trim();
    throw new Error(`${cmd} ${cmdArgs.join(" ")} exited ${r.status}${output ? "\n" + output : ""}`);
  }
  return (r.stdout || "").trim();
}

console.log(`release: dsh-genie ${tag} (dryRun=${dryRun}, publish=${publish})`);
const gitRoot = run("git", ["rev-parse", "--show-toplevel"], { capture: true });
const pluginRel = path.relative(gitRoot, root).split(path.sep).join("/") || ".";
const status = run("git", ["status", "--porcelain"], { cwd: gitRoot, capture: true });
if (status && !dryRun) throw new Error("git working tree is dirty; commit changes before release");
if (!skipTests) {
  for (const [cmd, a] of [
    ["node", ["tools/sync_client_css.mjs", "--check"]],
    ["node", ["tools/check_merge.mjs"]],
    ["node", ["tools/test_skills_bundle.mjs"]],
    ["node", ["tools/test_portability.mjs"]],
  ]) run(cmd, a);
}
const tagExists = (() => { try { run("git", ["rev-parse", "-q", "--verify", `refs/tags/${tag}`], { cwd: gitRoot, capture: true }); return true; } catch { return false; } })();
const ghFound = spawnSync(process.platform === "win32" ? "where" : "which", ["gh"], { encoding: "utf8" }).status === 0;
const base = `dsh-genie-${version}`;
const zipPath = path.join(dist, `${base}.zip`);
const tgzPath = path.join(dist, `${base}.tar.gz`);
const winZipPath = path.join(dist, `${base}-windows.zip`);
const macTgzPath = path.join(dist, `${base}-macos.tar.gz`);
const linuxTgzPath = path.join(dist, `${base}-linux.tar.gz`);
const sumsPath = path.join(dist, "SHA256SUMS.txt");
const notesPath = path.join(dist, `release-notes-${tag}.md`);
if (dryRun) {
  console.log(JSON.stringify({ version, tag, pluginRel, tagExists, ghFound, zipPath, tgzPath, winZipPath, macTgzPath, linuxTgzPath, sumsPath, notesPath, checks: skipTests ? "skipped" : "passed" }, null, 2));
  console.log("DRY-RUN-OK");
  process.exit(0);
}
if (!tagExists) {
  run("git", ["tag", "-a", tag, "-m", `${tag}: dsh-genie release`], { cwd: gitRoot });
  console.log(`tagged ${tag}`);
}
mkdirSync(dist, { recursive: true });
run("git", ["archive", "--format=zip", `--prefix=dsh-genie/`, "-o", zipPath, `${tag}:${pluginRel}`], { cwd: gitRoot });
run("git", ["archive", "--format=tar.gz", `--prefix=dsh-genie/`, "-o", tgzPath, `${tag}:${pluginRel}`], { cwd: gitRoot });
// 平台专用包：内容与通用包一致，文件名直接标明 Windows / macOS / Linux；macOS/Linux tar 保留 .sh 可执行位。
run("git", ["archive", "--format=zip", `--prefix=dsh-genie/`, "-o", winZipPath, `${tag}:${pluginRel}`], { cwd: gitRoot });
run("git", ["archive", "--format=tar.gz", `--prefix=dsh-genie/`, "-o", macTgzPath, `${tag}:${pluginRel}`], { cwd: gitRoot });
run("git", ["archive", "--format=tar.gz", `--prefix=dsh-genie/`, "-o", linuxTgzPath, `${tag}:${pluginRel}`], { cwd: gitRoot });
const checksumFiles = [zipPath, tgzPath, winZipPath, macTgzPath, linuxTgzPath];
const sums = checksumFiles.map((f) => createHash("sha256").update(readFileSync(f)).digest("hex") + "  " + path.basename(f)).join("\n") + "\n";
writeFileSync(sumsPath, sums, "utf8");
const notes = readFileSync(path.join(root, "RELEASE_NOTES.md"), "utf8").split(/\r?\n---\r?\n/)[0].trim() + "\n";
writeFileSync(notesPath, notes, "utf8");
console.log(`assets:\n  ${zipPath}\n  ${tgzPath}\n  ${winZipPath}\n  ${macTgzPath}\n  ${linuxTgzPath}\n  ${sumsPath}\nnotes: ${notesPath}`);
if (publish) {
  run("git", ["push", "origin", "HEAD:main"], { cwd: gitRoot });
  run("git", ["push", "origin", tag], { cwd: gitRoot });
  if (!ghFound) throw new Error("gh CLI not found; tag pushed and assets built, create GitHub Release manually");
  run("gh", ["release", "create", tag, zipPath, tgzPath, winZipPath, macTgzPath, linuxTgzPath, sumsPath, "--title", `${tag} · 破晓引擎（dsh-genie）正式发布`, "--notes-file", notesPath], { cwd: gitRoot });
  console.log(`RELEASE-OK ${tag}`);
} else {
  console.log(`LOCAL-RELEASE-READY ${tag} (run with --publish to push + create GitHub Release)`);
}

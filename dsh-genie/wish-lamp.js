/**
 * wish-lamp.js — "wish keeper"：把生成的插件源码写成可永久安装的 DeepSeek Harness bundle。
 * 移植自 swaylq/dsh-genie（MIT），并修复：事务式创建/更新（先校验再原子替换，失败回滚）、
 * 按 profile 独立软链 + 共享链接引用计数撤销、export 判定改用真实 node --check 探测、
 * 更新时清理不再提供的 client.js、allowUpdate 校验统一由调用方入口执行。
 */
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync,
  renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

export const WISH_DIR = "genie";
export const WISH_PREFIX = "dsh-wish-";
const WISH_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
const NAME_MAX = 40;

export function dshHome() {
  const configured = process.env.DSH_HOME;
  return configured !== undefined && configured.trim() !== ""
    ? resolve(configured.trim())
    : join(homedir(), ".dsh");
}

export function wishRoot(home = dshHome()) {
  return join(home, WISH_DIR);
}

export function fallbackModules(home = dshHome()) {
  return join(home, "profiles", "node_modules");
}

export function packageNameOf(name) {
  if (typeof name !== "string" || !WISH_NAME.test(name)) {
    throw new Error(
      'dsh-genie: invalid wish name ' + JSON.stringify(name) +
      ' — use lowercase letters, digits and single hyphens, e.g. "commit-on-done"',
    );
  }
  if (name.length > NAME_MAX) {
    throw new Error("dsh-genie: wish name is " + name.length + " characters; the limit is " + NAME_MAX);
  }
  return WISH_PREFIX + name;
}

function isLink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new Error("dsh-genie: cannot read " + path + ": " + (error instanceof Error ? error.message : String(error)));
  }
}

function writeJsonAtomic(path, value) {
  const tmp = path + ".tmp-" + process.pid + "-" + randomBytes(4).toString("hex");
  writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n", "utf8");
  renameSync(tmp, path);
}

function readProfile(profileDir) {
  const manifestPath = join(profileDir, "package.json");
  if (!existsSync(manifestPath)) {
    throw new Error("dsh-genie: " + profileDir + " is not a profile (no package.json)");
  }
  return readJson(manifestPath);
}

function ensureSymlink(link, target) {
  if (existsSync(link) || isLink(link)) {
    if (isLink(link)) {
      let cur = "";
      try { cur = readlinkSync(link); } catch { cur = ""; }
      if (cur && resolve(cur) === resolve(target)) return false;
      unlinkSync(link);
    } else {
      throw new Error("dsh-genie: " + link + " exists and is not a symlink; refusing to replace it");
    }
  }
  mkdirSync(dirname(link), { recursive: true });
  // Windows 非管理员/未开开发者模式时 symlink 目录会报 EPERM；junction 无需特权
  symlinkSync(target, link, process.platform === "win32" ? "junction" : "dir");
  return true;
}

function removeLinkIfTargets(link, target) {
  if (!isLink(link)) return false;
  let cur = "";
  try { cur = readlinkSync(link); } catch { return false; }
  if (resolve(cur) !== resolve(target)) return false;
  unlinkSync(link);
  return true;
}

function linkWishModules(home) {
  try {
    const root = wishRoot(home);
    mkdirSync(root, { recursive: true });
    const modules = fallbackModules(home);
    mkdirSync(modules, { recursive: true });
    ensureSymlink(join(root, "node_modules"), modules);
  } catch {
    // 非致命：wish 目录自己会通过 profiles 兜底解析，node_modules 软链失败只影响 wish 导入内置包
  }
}

/** 用真实 `node --check` 解析检查一段源码（作为 ESM）。不执行代码。 */
function parsesAsModule(text) {
  const tmp = join(tmpdir(), "dsh-genie-parse-" + process.pid + "-" + randomBytes(4).toString("hex") + ".mjs");
  try {
    writeFileSync(tmp, text, "utf8");
    execFileSync(process.execPath, ["--check", tmp], { stdio: ["ignore", "pipe", "pipe"] });
    return { ok: true, error: "" };
  } catch (error) {
    const detail = String((error && (error.stderr || error.message)) || error)
      .split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 6).join(" | ");
    return { ok: false, error: detail };
  } finally {
    try { unlinkSync(tmp); } catch { /* ignore */ }
  }
}

function assertParsesFile(file) {
  try {
    execFileSync(process.execPath, ["--check", file], { stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    const detail = String((error && (error.stderr || error.message)) || error)
      .split("\n").filter((line) => line.trim() !== "").slice(0, 8).join("\n");
    throw new Error("dsh-genie: the wish does not parse, nothing was installed:\n" + detail);
  }
}

/**
 * 把 cordis_define 的 host 半端（函数体）或整段 ES 模块变成可被 loader 导入的 ESM。
 * `export{name,apply}` 这种紧凑写法也能识别（先按模块试解析，失败再按函数体包裹）。
 */
export function toPluginModule(host) {
  const source = String(host).trim();
  const looksModule = /(^|\n)\s*export(\s|\{|\*)/.test(source);
  const asModule = source + "\n";
  const wrapped = [
    "// Generated by dsh-genie (wish keeper) from a runtime plugin body.",
    "// The body below is kept verbatim; it returns the plugin object.",
    "const factory = async () => {",
    source,
    "};",
    "",
    "export default await factory();",
    "",
  ].join("\n");
  if (looksModule) return asModule;
  const w = parsesAsModule(wrapped);
  if (w.ok) return wrapped;
  const m = parsesAsModule(asModule);
  if (m.ok) return asModule;
  throw new Error(
    "dsh-genie: wish source parses neither as a plugin module nor as a function body:\n" +
    [w.error, m.error].filter(Boolean).join(" || "),
  );
}

function listBundle(profileDir, packageName) {
  const manifest = readProfile(profileDir);
  const bundles = Array.isArray(manifest.dsh?.profile?.bundles) ? manifest.dsh.profile.bundles : [];
  if (bundles.includes(packageName)) return false;
  const next = [...bundles, packageName];
  manifest.dsh = { ...manifest.dsh, profile: { ...manifest.dsh?.profile, bundles: next } };
  writeJsonAtomic(join(profileDir, "package.json"), manifest);
  return true;
}

function unlistBundle(profileDir, packageName) {
  const manifest = readProfile(profileDir);
  const bundles = Array.isArray(manifest.dsh?.profile?.bundles) ? manifest.dsh.profile.bundles : [];
  const at = bundles.indexOf(packageName);
  if (at === -1) return false;
  const next = bundles.filter((b) => b !== packageName);
  manifest.dsh = { ...manifest.dsh, profile: { ...manifest.dsh?.profile, bundles: next } };
  writeJsonAtomic(join(profileDir, "package.json"), manifest);
  return true;
}

/** 除 givenProfileDir 之外，是否还有别的 profile 引用了这个包（bundles 或 deps）。 */
function otherProfileReferencing(home, packageName, givenProfileDir) {
  const profRoot = join(home, "profiles");
  let ents = [];
  try { ents = readdirSync(profRoot, { withFileTypes: true }); } catch { return null; }
  for (const ent of ents) {
    if (!ent.isDirectory() || ent.name === "node_modules") continue;
    const dir = join(profRoot, ent.name);
    if (resolve(dir) === resolve(givenProfileDir)) continue;
    const pj = join(dir, "package.json");
    if (!existsSync(pj)) continue;
    try {
      const j = JSON.parse(readFileSync(pj, "utf8").replace(/^\uFEFF/, ""));
      const bundles = j?.dsh?.profile?.bundles;
      const deps = { ...(j?.dependencies || {}), ...(j?.devDependencies || {}), ...(j?.peerDependencies || {}) };
      if ((Array.isArray(bundles) && bundles.includes(packageName)) || Object.prototype.hasOwnProperty.call(deps, packageName)) {
        return dir;
      }
    } catch { /* skip */ }
  }
  return null;
}

export function grantWish({
  profileDir, name, purpose, host, client, mode = "create", origin = "wish", home = dshHome(),
}) {
  const packageName = packageNameOf(name);
  if (typeof host !== "string" || host.trim() === "") {
    throw new Error("dsh-genie: a wish needs host code — the plugin source that returns or exports a plugin");
  }
  if (typeof purpose !== "string" || purpose.trim() === "") {
    throw new Error("dsh-genie: a wish needs a purpose — one line the user will read in nv_wish_list");
  }
  readProfile(profileDir);
  const root = wishRoot(home);
  const dir = join(root, packageName);
  const existed = existsSync(dir);
  if (existed && mode !== "update") {
    throw new Error(
      'dsh-genie: wish "' + name + '" already exists at ' + dir +
      ' — pass mode "update" to rewrite it, or pick another name',
    );
  }
  // 先解析校验源码，任何失败都不能碰到已有目录
  const moduleText = toPluginModule(host);
  mkdirSync(root, { recursive: true });
  const tmpDir = join(root, ".tmp-" + packageName + "-" + process.pid + "-" + randomBytes(4).toString("hex"));
  let backupDir = null;
  let swapped = false;
  let listed = false;
  try {
    mkdirSync(tmpDir, { recursive: true });
    writeFileSync(join(tmpDir, "package.json"), JSON.stringify({
      name: packageName,
      version: "0.1.0",
      private: true,
      type: "module",
      main: "index.js",
      description: purpose.trim(),
      keywords: ["dsh-plugin", "dsh-wish"],
      dsh: { bundle: { patch: "./cordis.patch.yml" } },
    }, null, 2) + "\n", "utf8");
    writeFileSync(join(tmpDir, "cordis.patch.yml"), [
      '# Layer contributed by the wish "' + name + '".',
      "# Edit freely: this file is yours now, and the wish keeper never rewrites it after the grant.",
      "- insert:",
      "    - id: wish-" + name,
      "      name: " + packageName,
      "",
    ].join("\n"), "utf8");
    const entry = join(tmpDir, "index.js");
    writeFileSync(entry, moduleText, "utf8");
    assertParsesFile(entry);
    // client：只有本次显式提供才写入；更新时不再提供的 client.js 自然被替换掉（旧文件不残留）
    if (typeof client === "string" && client.trim() !== "") {
      writeFileSync(join(tmpDir, "client.js"), client.trim() + "\n", "utf8");
    }
    writeFileSync(join(tmpDir, "genie.json"), JSON.stringify({
      wish: name, purpose: purpose.trim(), origin,
      grantedAt: new Date().toISOString(), profile: basename(profileDir),
    }, null, 2) + "\n", "utf8");

    if (existed) {
      backupDir = join(root, ".bak-" + packageName + "-" + Date.now() + "-" + process.pid);
      renameSync(dir, backupDir);
    }
    renameSync(tmpDir, dir);
    swapped = true;

    linkWishModules(home);
    ensureSymlink(join(profileDir, "node_modules", packageName), dir);
    ensureSymlink(join(fallbackModules(home), packageName), dir);
    listed = listBundle(profileDir, packageName);
    if (backupDir) {
      try { rmSync(backupDir, { recursive: true, force: true }); } catch { /* ignore */ }
      backupDir = null;
    }
  } catch (error) {
    try { if (existsSync(tmpDir)) rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
    if (swapped) {
      try { if (existsSync(dir)) rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
      if (backupDir && existsSync(backupDir)) {
        try { renameSync(backupDir, dir); } catch { /* ignore */ }
      }
    }
    throw error;
  }
  return {
    wish: name, packageName, dir, entry: join(dir, "index.js"),
    profile: basename(profileDir), created: !existed, listed, restartRequired: true,
  };
}

export function revokeWish({ profileDir, name, deleteSource = false, home = dshHome() }) {
  const packageName = packageNameOf(name);
  const unlisted = unlistBundle(profileDir, packageName);
  const dir = join(wishRoot(home), packageName);
  const unlinkedProfile = removeLinkIfTargets(join(profileDir, "node_modules", packageName), dir);
  const otherProfile = otherProfileReferencing(home, packageName, profileDir);
  const unlinkedShared = otherProfile ? false : removeLinkIfTargets(join(fallbackModules(home), packageName), dir);
  const deleted = deleteSource && existsSync(dir);
  if (deleted) rmSync(dir, { recursive: true, force: true });
  if (!unlisted && !unlinkedProfile && !unlinkedShared && !deleted) {
    throw new Error('dsh-genie: no wish named "' + name + '" is installed in profile ' + basename(profileDir));
  }
  return {
    wish: name, packageName, unlisted, unlinked: unlinkedProfile || unlinkedShared,
    unlinkedProfile, unlinkedShared, sharedLinkKept: Boolean(otherProfile),
    deleted, dir, restartRequired: true,
  };
}

export function listWishes({ profileDir, home = dshHome() }) {
  const root = wishRoot(home);
  if (!existsSync(root)) return [];
  const bundles = new Set(readProfile(profileDir).dsh?.profile?.bundles ?? []);
  const rows = [];
  for (const packageName of readdirSync(root).sort()) {
    if (!packageName.startsWith(WISH_PREFIX)) continue;
    const dir = join(root, packageName);
    const manifestPath = join(dir, "package.json");
    if (!existsSync(manifestPath)) continue;
    let meta = {};
    const metaPath = join(dir, "genie.json");
    if (existsSync(metaPath)) {
      try { meta = JSON.parse(readFileSync(metaPath, "utf8")); } catch { meta = {}; }
    }
    let description = "";
    try { description = readJson(manifestPath).description || ""; } catch { description = ""; }
    const listed = bundles.has(packageName);
    const linkedProfile = isLink(join(profileDir, "node_modules", packageName));
    const linkedShared = isLink(join(fallbackModules(home), packageName));
    rows.push({
      wish: packageName.slice(WISH_PREFIX.length),
      packageName,
      purpose: meta.purpose ?? description,
      origin: meta.origin ?? "unknown",
      grantedAt: meta.grantedAt ?? null,
      dir,
      listed,
      linked: linkedProfile || linkedShared,
      linkedProfile,
      linkedShared,
      active: listed && (linkedProfile || linkedShared),
    });
  }
  return rows;
}

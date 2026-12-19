// skill-bundle.js — v3.5.0：把 dsh-genie/skills/ 下的精选技能注册到 DSH skills 服务。
// 借鉴 dsh-remotion 的便携 skill-bundle 契约：name 必须 kebab-case，description 非空，正文非空。
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// v3.7.0：DSH skill-catalog 每个模型调用都注入全部技能 description；默认截到 120 字符（正文/引用完整保留）。
// 设 GEN4_SKILL_DESC_MAX=0 可恢复完整描述；自定义上限用正整数。
const SKILL_DESC_MAX = (() => {
  const raw = process.env.GEN4_SKILL_DESC_MAX;
  if (raw === undefined || raw === "") return 120;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 120;
})();
function displayDescription(desc) {
  const text = String(desc || "");
  if (SKILL_DESC_MAX <= 0 || text.length <= SKILL_DESC_MAX) return text;
  return text.slice(0, Math.max(1, SKILL_DESC_MAX - 1)).trimEnd() + "…";
}

export function bundledSkillsDir() {
  return fileURLToPath(new URL("../skills/", import.meta.url));
}

function parseFrontmatter(raw) {
  const text = String(raw || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const m = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text);
  if (!m) return { name: "", description: "", content: text.trimStart(), error: "missing frontmatter" };
  const fields = {};
  for (const line of m[1].split("\n")) {
    const mm = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (!mm) continue;
    let val = mm[2].trim();
    if (val.startsWith('"') && val.endsWith('"')) { try { val = JSON.parse(val); } catch { /* keep raw */ } }
    else if (val.startsWith("'") && val.endsWith("'")) val = val.slice(1, -1).replace(/''/g, "'");
    fields[mm[1]] = val;
  }
  const name = String(fields.name || "").trim();
  const description = String(fields.description || "").replace(/\s+/g, " ").trim();
  const content = text.slice(m[0].length).trimStart();
  return { name, description, content };
}

// v3.6.8：按 SKILL.md 的 mtimeMs+size 缓存解析结果；nv_verify / 重复注册只做 stat，不重复读取 194 个文件内容。
const SKILL_READ_CACHE = new Map();
const SKILL_DIR_CACHE = new Map();
export function clearSkillCache() { SKILL_READ_CACHE.clear(); SKILL_DIR_CACHE.clear(); }

export function inspectSkillDirectory(dirName, directory = bundledSkillsDir()) {
  const dir = path.join(directory, dirName);
  const file = path.join(dir, "SKILL.md");
  let st;
  try { st = statSync(file); }
  catch { SKILL_READ_CACHE.delete(file); return { ok: false, name: dirName, file, code: "missing", detail: "SKILL.md missing" }; }
  const stamp = st.mtimeMs + ":" + st.size;
  const cached = SKILL_READ_CACHE.get(file);
  if (cached && cached.stamp === stamp) return cached.result;
  let parsed;
  try { parsed = parseFrontmatter(readFileSync(file, "utf8")); }
  catch (e) { return { ok: false, name: dirName, file, code: "unreadable", detail: String(e && e.message || e) }; }
  if (!SKILL_NAME_RE.test(parsed.name)) return { ok: false, name: dirName, file, code: "invalid-name", detail: parsed.name || "(empty)" };
  if (parsed.name !== dirName) return { ok: false, name: dirName, file, code: "name-mismatch", detail: parsed.name };
  if (!parsed.description) return { ok: false, name: dirName, file, code: "invalid-description", detail: "description empty" };
  if (!parsed.content.trim()) return { ok: false, name: dirName, file, code: "empty-body", detail: "body empty" };
  const result = {
    ok: true, name: dirName, file,
    definition: { name: parsed.name, description: displayDescription(parsed.description), content: parsed.content, resourceBase: { kind: "directory", path: path.resolve(dir) }, source: "runtime" },
  };
  SKILL_READ_CACHE.set(file, { stamp, result });
  return result;
}

function cachedSkillDirs(directory) {
  let st;
  try { st = statSync(directory); } catch { SKILL_DIR_CACHE.delete(directory); return []; }
  const stamp = st.mtimeMs + ":" + st.size;
  const hit = SKILL_DIR_CACHE.get(directory);
  if (hit && hit.stamp === stamp) return hit.names;
  try {
    const names = readdirSync(directory, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
    SKILL_DIR_CACHE.set(directory, { stamp, names });
    return names;
  } catch { return []; }
}

export function listBundledSkills(directory = bundledSkillsDir()) {
  return cachedSkillDirs(directory).map((name) => inspectSkillDirectory(name, directory));
}

/** 在具备 ctx.skills.register 的宿主里注册全部技能；返回 disposer/统计，不抛出单个技能错误。 */
export function getSkillsService(ctx) {
  if (!ctx) return undefined;
  // Cordis service getters throw outside an injected scope ("cannot get property skills without inject")；
  // 先走 ctx.get("skills")，再在 try/catch 中尝试直接属性，兼容单测 mock 与已注入的 scoped ctx。
  let service;
  try { if (typeof ctx.get === "function") service = ctx.get("skills"); } catch { /* service not ready yet */ }
  if (!service) { try { service = ctx.skills; } catch { /* Cordis inject gate */ } }
  return service;
}

export function registerBundledSkills(ctx, { trace = null, directory = bundledSkillsDir() } = {}) {
  const result = { total: 0, registered: 0, failed: 0, errors: [], dispose: () => {} };
  const service = getSkillsService(ctx);
  if (!service || typeof service.register !== "function") { result.skipped = "skills service unavailable"; return result; }
  const disposers = [];
  for (const item of listBundledSkills(directory)) {
    result.total += 1;
    if (!item.ok) { result.failed += 1; result.errors.push(item.name + ": " + item.code + " " + item.detail); continue; }
    try {
      // 每次注册传一份浅拷贝，避免宿主 registry 修改缓存对象。
      const def = { ...item.definition, resourceBase: { ...item.definition.resourceBase } };
      const remove = service.register(def);
      if (typeof remove !== "function") throw new Error("skills.register returned no disposer");
      disposers.push(remove);
      result.registered += 1;
    } catch (e) {
      result.failed += 1;
      const msg = item.name + ": " + String(e && e.message || e);
      result.errors.push(msg);
      if (trace) { try { trace("skills", msg); } catch { /* ignore */ } }
    }
  }
  result.dispose = () => {
    for (const d of disposers.splice(0).reverse()) { try { d(); } catch { /* ignore */ } }
  };
  return result;
}

// test_skills_bundle.mjs — v3.5.0 回归：125 个精选技能 SKILL.md 合法、注册/释放正常
import { listBundledSkills, registerBundledSkills, bundledSkillsDir } from "../lib/skill-bundle.js";

const list = listBundledSkills();
const bad = list.filter((x) => !x.ok);
const names = list.map((x) => x.name);
const rows = [];
const check = (name, ok, detail = "") => rows.push({ name, ok: Boolean(ok), detail });
check("194 skills present", list.length === 194, `count=${list.length} dir=${bundledSkillsDir()}`);
check("all SKILL.md valid (kebab name, description, body)", bad.length === 0, bad.slice(0, 3).map((b) => `${b.name}:${b.code}`).join(","));
check("names unique", new Set(names).size === names.length, `unique=${new Set(names).size}`);
check("priority skills included", ["hunt-mcp-security","hunt-http-smuggling","hunt-race-condition","hack-skills-api-auth-and-jwt-abuse","agentic-bug-hunter","mcp-server-audit","agent-skills-security","a1-copilot","a2-cloudflare","windows-kernel","macos-reverse","browser-exploitation-v8","active-directory-certificate-services","github-actions-cache-poisoning","aflpp"].every((n) => names.includes(n)));
const registered = [];
const mock = { skills: { register(d) { registered.push(d.name); return () => { const i = registered.indexOf(d.name); if (i >= 0) registered.splice(i, 1); }; } } };
const r = registerBundledSkills(mock);
check("registerBundledSkills registers all 194", r.total === 194 && r.registered === 194 && r.failed === 0 && registered.length === 194, `registered=${r.registered} failed=${r.failed}`);
check("dispose unregisters all", (() => { r.dispose(); return registered.length === 0; })(), `remaining=${registered.length}`);
const mockLate = { get(k) { return k === "skills" ? mock.skills : undefined; } };
check("supports ctx.get('skills') late service", registerBundledSkills(mockLate).registered === 194);
check("missing service returns skipped", registerBundledSkills({}).skipped === "skills service unavailable");

{
  // v3.5.2：Cordis 未注入时直接访问 ctx.skills 会抛 "cannot get property skills without inject"；必须优先 ctx.get("skills")
  const throwingCtx = { get skills() { throw new Error('cannot get property "skills" without inject'); }, get(k) { return k === 'skills' ? mock.skills : undefined; } };
  check("skills service resolved via ctx.get before direct property (Cordis inject-safe)", registerBundledSkills(throwingCtx).registered === 194);
}

for (const x of rows) console.log(`${x.ok ? "PASS" : "FAIL"}  ${x.name}${x.detail ? "  [" + x.detail + "]" : ""}`);
const failed = rows.filter((x) => !x.ok).length;
if (failed) { console.log(`SKILLS-BUNDLE-TESTS-FAIL (${failed})`); process.exit(1); }
console.log(`SKILLS-BUNDLE-TESTS-OK (${rows.length})`);

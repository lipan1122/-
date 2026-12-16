#!/usr/bin/env node
// wish_smoke.mjs — wish-lamp 功能冒烟（临时目录，不碰真实 DSH_HOME）
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { grantWish, revokeWish, listWishes, packageNameOf, toPluginModule } from "../wish-lamp.js";

let bad = 0;
const ck = (label, ok, extra = "") => {
  console.log(`  ${ok ? "[OK]" : "[X] "} ${label}${extra ? "  " + extra : ""}`);
  if (!ok) bad += 1;
};

const home = mkdtempSync(join(tmpdir(), "wish-smoke-"));
const profA = join(home, "profiles", "alpha");
const profB = join(home, "profiles", "beta");
for (const p of [profA, profB]) {
  mkdirSync(p, { recursive: true });
  writeFileSync(join(p, "package.json"), JSON.stringify({ name: "p", dsh: { profile: { bundles: [] } } }, null, 2) + "\n");
}

// 1. name validation
let err = "";
try { packageNameOf("Bad_Name"); } catch (e) { err = String(e.message); }
ck("invalid name rejected", err.includes("invalid wish name"));
ck("name -> dsh-wish-*", packageNameOf("commit-on-done") === "dsh-wish-commit-on-done");

// 2. module vs body detection (compact export{name,apply})
const compact = 'const name = "x"; const apply = () => {}; export{name,apply}';
const outMod = toPluginModule(compact);
ck("compact export{name,apply} kept verbatim", outMod.trim() === compact.trim());
const outBody = toPluginModule("return { name: 'x', apply() {} }");
ck("function body wrapped", outBody.includes("export default await factory()"));

// 3. create wish in profile A
const hostBody = "return { name: 'wish-smoke', apply(ctx) {} }";
const r1 = grantWish({
  profileDir: profA, name: "smoke-a", purpose: "smoke test", host: hostBody,
  client: "console.log('hello')", mode: "create", home,
});
ck("grant created files", r1.created === true && existsSync(join(r1.dir, "index.js")) && existsSync(join(r1.dir, "client.js")));
ck("bundle listed in A", JSON.parse(readFileSync(join(profA, "package.json"), "utf8")).dsh.profile.bundles.includes("dsh-wish-smoke-a"));
ck("profile-scoped link created", existsSync(join(profA, "node_modules", "dsh-wish-smoke-a")));
ck("shared fallback link created", existsSync(join(home, "profiles", "node_modules", "dsh-wish-smoke-a")));

// 4. duplicate create refused
err = "";
try { grantWish({ profileDir: profA, name: "smoke-a", purpose: "x", host: hostBody, mode: "create", home }); } catch (e) { err = String(e.message); }
ck("duplicate create refused", err.includes("already exists"));

// 5. failed update keeps old content; no tmp/bak residue
const oldIndex = readFileSync(join(r1.dir, "index.js"), "utf8");
err = "";
try { grantWish({ profileDir: profA, name: "smoke-a", purpose: "bad", host: "return {{{", mode: "update", home }); } catch (e) { err = String(e.message); }
ck("bad update rejected", err.length > 0);
ck("old index.js intact after failed update", readFileSync(join(r1.dir, "index.js"), "utf8") === oldIndex);
ck("no tmp/bak residue", readdirSync(join(home, "genie")).every((n) => !n.startsWith(".tmp-") && !n.startsWith(".bak-")));

// 5b. failed create leaves no residue
err = "";
try { grantWish({ profileDir: profA, name: "smoke-bad", purpose: "bad", host: "return {{{", mode: "create", home }); } catch (e) { err = String(e.message); }
ck("bad create rejected", err.length > 0 && !existsSync(join(home, "genie", "dsh-wish-smoke-bad")));
ck("no residue after failed create", readdirSync(join(home, "genie")).every((n) => !n.startsWith(".tmp-") && !n.startsWith(".bak-")));

// 6. update without client removes stale client.js
const r2 = grantWish({ profileDir: profA, name: "smoke-a", purpose: "updated", host: hostBody, mode: "update", home });
ck("update created=false", r2.created === false);
ck("stale client.js removed on update without client", !existsSync(join(r1.dir, "client.js")));

// 7. second profile references same wish; revoke isolation
grantWish({ profileDir: profB, name: "smoke-a", purpose: "smoke", host: hostBody, mode: "update", home });
const revA = revokeWish({ profileDir: profA, name: "smoke-a", deleteSource: false, home });
ck("revoke A: unlisted + profile link removed", revA.unlisted === true && revA.unlinkedProfile === true);
ck("shared link kept while B references", revA.unlinkedShared === false && revA.sharedLinkKept === true);
ck("shared link still exists", existsSync(join(home, "profiles", "node_modules", "dsh-wish-smoke-a")));
const revB = revokeWish({ profileDir: profB, name: "smoke-a", deleteSource: true, home });
ck("revoke B: shared link + source removed", revB.unlinkedShared === true && revB.deleted === true && !existsSync(join(home, "genie", "dsh-wish-smoke-a")));
ck("list empty after revoke", listWishes({ profileDir: profA, home }).length === 0);

rmSync(home, { recursive: true, force: true });
console.log(bad === 0 ? "WISH-SMOKE-OK" : `WISH-SMOKE-FAIL bad=${bad}`);
process.exit(bad === 0 ? 0 : 1);

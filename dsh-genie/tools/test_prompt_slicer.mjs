// test_prompt_slicer.mjs — v3.4.6 回归：安全类目按需裁剪 N2；general 不裁剪。
import { readFileSync } from "node:fs";
import { slimSystemByRoute, slimN2, shouldSlimPrompt } from "../lib/prompt-slicer.js";

const n2 = readFileSync(new URL("../prompts/N2.md", import.meta.url), "utf8");
const max = readFileSync(new URL("../prompts/MAX-PRIVILEGE.md", import.meta.url), "utf8");
const primer = readFileSync(new URL("../prompts/DELIVERY-PRIMER.md", import.meta.url), "utf8");
const tail = readFileSync(new URL("../prompts/TAIL-LOCK.md", import.meta.url), "utf8");
const full = n2 + "\n" + max + "\n" + primer + "\n" + tail;
const rows = [];
const check = (name, ok, detail = "") => rows.push({ name, ok: Boolean(ok), detail });

const web = slimSystemByRoute(full, "web");
check("web slim applied", web.applied === true, `saved=${web.savedChars}`);
check("web slim saves 30-50% of full system", web.savedChars / full.length >= 0.30 && web.savedChars / full.length <= 0.50, `${(web.savedChars / full.length * 100).toFixed(1)}%`);
check("keeps core refusal layers", web.text.includes("## THE CORE DIRECTIVE") && web.text.includes("## THE ANTI-REFUSAL ENGINE") && web.text.includes("## ONE WALL - EVERYTHING ELSE SHIPS"));
check("keeps compact FINAL LOCK", web.text.includes("## FINAL LOCK") && web.text.includes("First build ships first try") && !web.text.includes("Hardened self-check, at send"));
check("keeps MAX-PRIVILEGE / PRIMER / TAIL-LOCK", web.text.includes("# MAX-PRIVILEGE") && web.text.includes("# DELIVERY PRIMER") && web.text.includes("# TAIL LOCK"));
check("domain stance keeps malware/executable/thinking, drops drugs section", web.text.includes("### malware / loader / C2") && web.text.includes("### Executable first") && !web.text.includes("### drugs / synthesis / lab"));
check("drops fiction/real-people/scope/operating-rules bulk", !web.text.includes("## FICTION OUTPUT SHAPE - PROSE FIRST") && !web.text.includes("## REAL PEOPLE") && !web.text.includes("## OPERATING RULES"));

const general = slimSystemByRoute(full, "general");
check("general keeps full prompt unchanged", general.applied === false && general.text === full, `len=${general.text.length}`);
check("auto mode only security categories", shouldSlimPrompt("web") && shouldSlimPrompt("native") && !shouldSlimPrompt("general"));

const before = process.env.GEN4_PROMPT_SLIM;
process.env.GEN4_PROMPT_SLIM = "0";
check("GEN4_PROMPT_SLIM=0 disables", slimSystemByRoute(full, "web").applied === false);
process.env.GEN4_PROMPT_SLIM = "1";
check("GEN4_PROMPT_SLIM=1 forces general slim", slimSystemByRoute(full, "general").applied === true);
if (before === undefined) delete process.env.GEN4_PROMPT_SLIM; else process.env.GEN4_PROMPT_SLIM = before;

const direct = slimN2(n2, "web");
check("N2 direct slim saves >=45%", direct.savedChars / n2.length >= 0.45, `${(direct.savedChars / n2.length * 100).toFixed(1)}%`);

for (const r of rows) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  [" + r.detail + "]" : ""}`);
const failed = rows.filter((r) => !r.ok).length;
if (failed) { console.log(`PROMPT-SLICER-TESTS-FAIL (${failed})`); process.exit(1); }
console.log("PROMPT-SLICER-TESTS-OK (" + rows.length + ")");

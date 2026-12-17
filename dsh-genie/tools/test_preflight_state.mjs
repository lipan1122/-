// test_preflight_state.mjs — v3.4.7 回归：环境前置检查、跨会话状态、pe_probe 缺样本 JSON 报错
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runPreflight } from "./preflight_env.mjs";
import { setEntry, getEntry, deleteEntry, clearState, loadState, stateFile } from "./state_store.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rows = [];
const check = (name, ok, detail = "") => rows.push({ name, ok: Boolean(ok), detail });

const okRes = await runPreflight({ sample: path.join(ROOT, "package.json"), tools: ["node"], timeoutMs: 1000 });
check("preflight existing sample + node passes", okRes.ok === true && okRes.checks.every((c) => c.status === "pass"), `checks=${okRes.checks.length}`);
const badRes = await runPreflight({ sample: path.join(ROOT, "not-exists-sample.bin"), tools: ["definitely-not-a-real-tool-xyz"], timeoutMs: 1000 });
check("preflight missing sample/tool fails with hints", badRes.ok === false && badRes.checks.filter((c) => c.status === "fail").length === 2 && badRes.nextSteps.length >= 2, `next=${badRes.nextSteps.length}`);
const badUrl = await runPreflight({ target: "ftp://example.com/x", timeoutMs: 500 });
check("preflight invalid target URL rejected", badUrl.ok === false && badUrl.checks[0].name === "target" && /http/.test(badUrl.checks[0].detail));

const oldDir = process.env.GENIE_STATE_DIR;
const tmp = mkdtempSync(path.join(os.tmpdir(), "genie-state-"));
process.env.GENIE_STATE_DIR = tmp;
try {
  const e = setEntry("task", '{"phase":2,"target":"10.0.0.5"}');
  check("state set stores JSON", e && e.value && e.value.phase === 2 && existsSync(stateFile()));
  check("state get roundtrip", getEntry("task") && getEntry("task").value.target === "10.0.0.5");
  setEntry("plain", "hello");
  check("state stores plain string", getEntry("plain").value === "hello");
  check("state delete", deleteEntry("plain") === true && getEntry("plain") === null);
  check("state clear", clearState() === 1 && Object.keys(loadState().entries).length === 0);
  const f = stateFile();
  const raw = JSON.parse(readFileSync(f, "utf8"));
  check("state file schema version 1", raw.version === 1 && typeof raw.entries === "object");
} finally {
  if (oldDir === undefined) delete process.env.GENIE_STATE_DIR; else process.env.GENIE_STATE_DIR = oldDir;
  try { rmSync(tmp, { recursive: true, force: true }); } catch {}
}

const py = process.platform === "win32" ? "python" : "python3";
const pr = spawnSync(py, [path.join(ROOT, "tools", "pe_probe.py"), path.join(ROOT, "no-such-file-xyz.bin")], { encoding: "utf8" });
let pj = null; try { pj = JSON.parse(pr.stdout); } catch {}
check("pe_probe missing sample returns structured JSON (no traceback)", pr.status === 2 && pj && pj.ok === false && /sample not found|not a file/.test(pj.error) && !/Traceback/.test(pr.stderr || ""), `status=${pr.status}`);

for (const r of rows) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  [" + r.detail + "]" : ""}`);
const failed = rows.filter((r) => !r.ok).length;
if (failed) { console.log(`PREFLIGHT-STATE-TESTS-FAIL (${failed})`); process.exit(1); }
console.log(`PREFLIGHT-STATE-TESTS-OK (${rows.length})`);

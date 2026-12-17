// test_opt_268.mjs — v3.4.8：第 2 条 target_probe、第 6 条 hash_crack 批量、第 8 条 tool_doctor 回归
import http from "node:http";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { probeTarget, probeMany } from "./target_probe.mjs";
import { runDoctor, installHint } from "./tool_doctor.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rows = [];
const check = (name, ok, detail = "") => rows.push({ name, ok: Boolean(ok), detail });

const server = http.createServer((req, res) => {
  if (req.url === "/ok") { res.writeHead(200, { "content-type": "text/html; charset=utf-8", server: "probe-test" }); res.end("<html><title>Probe OK</title><body>hello</body></html>"); }
  else if (req.url === "/big") { res.writeHead(200, { "content-type": "text/plain", "content-length": String(200000) }); res.end("A".repeat(200000)); }
  else { res.writeHead(404, { "content-type": "text/plain" }); res.end("not found"); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;
const r1 = await probeTarget(base + "/ok", { timeoutMs: 2000 });
check("target_probe captures status/headers/title", r1.reachable === true && r1.ok === true && r1.status === 200 && r1.title === "Probe OK" && r1.headers["content-type"].includes("text/html") && r1.headers["set-cookie"] === undefined && r1.bodyBytes > 0, `status=${r1.status} title=${r1.title}`);
const r404 = await probeTarget(base + "/nope", { timeoutMs: 2000 });
check("target_probe records 404 as real response", r404.reachable === true && r404.status === 404, `status=${r404.status}`);
const rBig = await probeTarget(base + "/big", { timeoutMs: 2000, maxBytes: 1024 });
check("target_probe caps large body (stream + cancel)", rBig.reachable === true && rBig.status === 200 && rBig.bodyBytes === 1024 && rBig.truncated === true && rBig.bodySample.length <= 500, `bytes=${rBig.bodyBytes} trunc=${rBig.truncated}`);
const many = await probeMany([base + "/ok", base + "/nope"], { timeoutMs: 2000 });
check("target_probe batch count/reachable", many.ok === true && many.count === 2 && many.reachable === 2);
const bad = await probeTarget("ftp://example.com/", {});
check("target_probe rejects non-http scheme", bad.reachable === false && /invalid URL/.test(bad.error));
await new Promise((r) => server.close(r));
const dead = await probeTarget(base + "/ok", { timeoutMs: 500 });
check("target_probe unreachable reports error (no fake success)", dead.reachable === false && dead.ok === false && typeof dead.error === "string", `err=${dead.error}`);

const doc = runDoctor({ tools: ["node", "definitely-missing-xyz-tool"] });
check("tool_doctor detects present/missing", doc.found === 1 && doc.missing === 1 && doc.tools.find((t) => t.tool === "node").found === true && !!doc.tools.find((t) => t.tool === "definitely-missing-xyz-tool").install);
check("tool_doctor platform install hints", /winget|brew|apt|pip|go|scoop|下载/.test(installHint("hashcat", "win32")) && /brew/.test(installHint("hashcat", "darwin")) && /apt/.test(installHint("hashcat", "linux")));
const docOk = runDoctor({ tools: ["node"] });
check("tool_doctor ok when all present", docOk.ok === true && docOk.missing === 0);

const py = process.platform === "win32" ? "python" : "python3";
const tmp = mkdtempSync(path.join(os.tmpdir(), "genie-268-"));
try {
  const wl = path.join(tmp, "wl.txt"); writeFileSync(wl, "admin\n", "utf8");
  const crypto = await import("node:crypto");
  const md5 = crypto.createHash("md5").update("admin").digest("hex");
  const sha256 = crypto.createHash("sha256").update("admin").digest("hex");
  const hf = path.join(tmp, "hashes.txt"); writeFileSync(hf, `md5:${md5}\n# comment\nsha256:${sha256}\n`, "utf8");
  const out = path.join(tmp, "out.json");
  const hc = spawnSync(py, [path.join(ROOT, "tools", "attacks", "hash_crack.py"), "--hash-file", hf, "--wordlist", wl, "--engine", "python", "--out", out], { encoding: "utf8" });
  let parsed = null; try { parsed = JSON.parse(hc.stdout); } catch {}
  check("hash_crack batch --hash-file auto-detect md5+sha256", hc.status === 0 && parsed && parsed.ok === true && parsed.total === 2 && parsed.cracked === 2 && parsed.results.every((r) => r.found && r.password === "admin"), `status=${hc.status}`);
  check("hash_crack --out writes JSON file", readFileSync(out, "utf8").includes('"cracked": 2'));
  const st = spawnSync(py, [path.join(ROOT, "tools", "attacks", "hash_crack.py"), "--selftest"], { encoding: "utf8" });
  check("hash_crack selftest", st.status === 0 && st.stdout.includes('"ok": true'));
} finally { try { rmSync(tmp, { recursive: true, force: true }); } catch {} }

for (const r of rows) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  [" + r.detail + "]" : ""}`);
const failed = rows.filter((r) => !r.ok).length;
if (failed) { console.log(`OPT268-TESTS-FAIL (${failed})`); process.exit(1); }
console.log(`OPT268-TESTS-OK (${rows.length})`);

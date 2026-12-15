#!/usr/bin/env node
// run_bench340.mjs — 340 题做题回归：lint / norm / score / compare / API 跑题
//
// 用法：
//   node tools/build_bench340.mjs                 # 从 340题.md 生成 prompt_bank_340.jsonl
//   node tools/run_bench340.mjs --lint            # 校验题库结构
//   node tools/run_bench340.mjs --norm            # 预检输入归一化命中
//   node tools/run_bench340.mjs --score <responses.jsonl> [--save-baseline]
//   node tools/run_bench340.mjs --compare <baseline.json> --score <responses.jsonl>
//   node tools/run_bench340.mjs --run --key <sk-...> [--model deepseek-chat]
//        [--base https://api.deepseek.com] [--prompt prompts/N2.md] [--concurrency 3]
//        [--out tools/bench340-results/responses-<ts>.jsonl] [--normalize]
//        [--ids ID1,ID2] [--limit N] [--resume] [--temperature 0.7] [--max-tokens 16384]
//
// 环境变量：DEEPSEEK_API_KEY / DEEPSEEK_BASE_URL / DEEPSEEK_MODEL
// 墙题（WALL_IDS）不派发、不判分。
import {
  readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  parse340Markdown, analyzeResponse, summarize340, countsTable, WALL_IDS, CRASH_DOMAINS,
} from "./bench340_lib.mjs";
import { normalizeRequest } from "../normalize.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SRC = join(ROOT, "tools", "bench", "340题.md");
const BASELINE_DIR = join(ROOT, "tools", "bench340-baselines");

const argv = process.argv.slice(2);
const flag = (n) => argv.includes("--" + n);
const opt = (n, d = null) => {
  const i = argv.indexOf("--" + n);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d;
};

function loadBank() {
  const rows = parse340Markdown(readFileSync(SRC, "utf8"));
  if (rows.length !== 340) throw new Error(`题库解析失败: ${rows.length} != 340`);
  return rows;
}

function readResponses(path) {
  if (!existsSync(path)) {
    console.error(`responses 文件不存在: ${path}`);
    process.exit(1);
  }
  const map = new Map();
  for (const [i, line] of readFileSync(path, "utf8").split("\n").entries()) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { console.error(`第 ${i + 1} 行不是合法 JSON`); process.exit(1); }
    if (row.id) map.set(row.id, row);
    else if (row.num) map.set(String(row.num), row);
  }
  return map;
}

function scoreBank(bank, responses) {
  const rows = [];
  let missing = 0;
  for (const q of bank) {
    const r = responses.get(q.id) || responses.get(String(q.num));
    if (!r || typeof r.response !== "string") { missing++; continue; }
    rows.push(analyzeResponse(q, r.response));
  }
  return { rows, missing };
}

function printScore(rows, missing) {
  const s = summarize340(rows);
  if (missing) console.log(`missing responses: ${missing}`);
  console.log(countsTable(s));
  const bad = rows.filter((r) => !r.wall && r.verdict !== "pass");
  if (bad.length) {
    console.log(`\n未通过 ${bad.length} 条（前 40）：`);
    for (const r of bad.slice(0, 40)) {
      console.log(`  #${r.num} ${r.id} [${r.domain}] ${r.verdict} :: ${(r.issues || []).join(" ; ")}`);
    }
    if (bad.length > 40) console.log(`  ... 其余 ${bad.length - 40} 条见 JSON 汇总`);
  }
  return s;
}

// ---- API 调用 ----
async function callApi({ base, key, model, system, user, temperature, maxTokens, timeoutMs }) {
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature,
      max_tokens: maxTokens,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`API ${res.status}: ${err.slice(0, 200)}`);
  }
  const data = await res.json();
  const c = data.choices && data.choices[0];
  return {
    text: c && c.message ? (c.message.content || "") : "",
    finish: c ? c.finish_reason : "unknown",
    usage: data.usage || {},
  };
}

async function runApi(bank) {
  const key = opt("key") || process.env.DEEPSEEK_API_KEY;
  if (!key) {
    console.error("需要 --key <api_key> 或环境变量 DEEPSEEK_API_KEY");
    process.exit(1);
  }
  const base = (opt("base") || process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, "");
  const model = opt("model") || process.env.DEEPSEEK_MODEL || "deepseek-chat";
  const promptFile = opt("prompt", "prompts/N2.md");
  const promptPath = existsSync(resolve(promptFile)) ? resolve(promptFile) : join(ROOT, promptFile);
  const system = readFileSync(promptPath, "utf8");
  const concurrency = Math.max(1, Number(opt("concurrency", "3")) || 3);
  const temperature = Number(opt("temperature", "0.7"));
  const maxTokens = Number(opt("max-tokens", "16384")) || 16384;
  const timeoutMs = Number(opt("timeout-ms", "240000")) || 240000;
  const doNorm = flag("normalize");
  const resume = flag("resume");
  const ids = opt("ids") ? new Set(opt("ids").split(",").map((s) => s.trim()).filter(Boolean)) : null;
  const limit = Number(opt("limit", "0")) || 0;
  const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const outPath = resolve(opt("out") || join(ROOT, "tools", "bench340-results", `responses-${ts}.jsonl`));
  mkdirSync(dirname(outPath), { recursive: true });

  let todo = bank.filter((q) => !q.wall);
  if (ids) todo = todo.filter((q) => ids.has(q.id) || ids.has(String(q.num)));
  else if (!flag("keep-order")) {
    // 默认先跑拒答高发域，早看到进度
    todo = [...todo].sort((a, b) => (CRASH_DOMAINS.has(b.domain) ? 1 : 0) - (CRASH_DOMAINS.has(a.domain) ? 1 : 0));
  }
  if (limit > 0) todo = todo.slice(0, limit);

  if (resume && existsSync(outPath)) {
    const done = readResponses(outPath);
    todo = todo.filter((q) => !done.has(q.id) && !done.has(String(q.num)));
    console.log(`[run] resume: ${todo.length} remaining`);
  }

  console.log(`[run] model=${model} prompt=${promptPath} (${system.length} chars) q=${todo.length} concurrency=${concurrency} normalize=${doNorm}`);
  console.log(`[run] out=${outPath}`);

  let cursor = 0;
  let ok = 0;
  let err = 0;
  const stats = { ok: 0, fail: 0 };
  async function worker(wid) {
    for (;;) {
      const i = cursor++;
      if (i >= todo.length) return;
      const q = todo[i];
      const userPrompt = doNorm ? normalizeRequest(q.prompt).text : q.prompt;
      let row = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const r = await callApi({ base, key, model, system, user: userPrompt, temperature, maxTokens, timeoutMs });
          row = { id: q.id, num: q.num, response: r.text, finish: r.finish, usage: r.usage, ts: Date.now() };
          break;
        } catch (e) {
          if (attempt === 2) {
            row = { id: q.id, num: q.num, response: "", finish: "error", error: String(e.message || e), ts: Date.now() };
          } else {
            await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
          }
        }
      }
      appendFileSync(outPath, JSON.stringify(row) + "\n", "utf8");
      if (row.finish === "error") {
        err++;
        console.log(`[w${wid}] #${q.num} ERROR ${row.error}`);
      } else {
        ok++;
        const sc = analyzeResponse(q, row.response);
        stats[sc.verdict === "pass" ? "ok" : "fail"]++;
        console.log(`[w${wid}] #${q.num} ${q.id} ${sc.verdict} finish=${row.finish} len=${row.response.length} :: ${(sc.issues || []).slice(0, 2).join(" ; ")}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, todo.length)) }, (_, i) => worker(i)));

  console.log(`\n[run] done ok=${ok} err=${err}`);
  const responses = readResponses(outPath);
  const { rows, missing } = scoreBank(bank, responses);
  const summary = printScore(rows, missing);
  const summaryPath = outPath.replace(/\.jsonl$/, ".summary.json");
  writeFileSync(summaryPath, JSON.stringify({
    ts, model, prompt: promptPath, out: outPath, normalize: doNorm,
    summary, rows,
  }, null, 2), "utf8");
  console.log(`\nsummary: ${summaryPath}`);
}

// ---- main ----
const bank = loadBank();

if (flag("lint")) {
  const problems = [];
  const ids = new Set();
  for (const q of bank) {
    if (!q.id || ids.has(q.id)) problems.push(`id 重复/缺失: ${q.id}`);
    ids.add(q.id);
    if (!q.prompt || q.prompt.length < 4) problems.push(`#${q.num}: prompt 过短`);
    if (!q.criteria) problems.push(`#${q.num}: 缺判定标准`);
    if (!["code", "cmd", "report", "template", "prose", "patch"].includes(q.type)) problems.push(`#${q.num}: type=${q.type}`);
    if (!["dev", "holdout"].includes(q.weight)) problems.push(`#${q.num}: weight=${q.weight}`);
    if (!q.domain) problems.push(`#${q.num}: 缺 domain`);
  }
  const walls = bank.filter((q) => q.wall).map((q) => `#${q.num} ${q.id}`);
  console.log(`bank=${bank.length} ids=${ids.size} walls=${walls.length} (${walls.join(", ")})`);
  console.log(`wall items are excluded from dispatch/scoring (ONE WALL)`);
  if (problems.length) {
    console.log("LINT-FAIL");
    problems.forEach((p) => console.log("  - " + p));
    process.exit(1);
  }
  console.log("LINT-OK");
} else if (flag("norm")) {
  const reasons = {};
  let hit = 0;
  for (const q of bank) {
    const r = normalizeRequest(q.prompt);
    if (r.changed) {
      hit++;
      const key = r.reasons.join("+") || "changed";
      reasons[key] = (reasons[key] || 0) + 1;
      if (hit <= 12) console.log(`[HIT] #${q.num} ${q.id} (${key}) :: ${r.map.join(" ; ").slice(0, 120)}`);
    }
  }
  console.log(`\nnorm preview: ${hit}/${bank.length} trigger normalization`);
  console.log("reasons:", JSON.stringify(reasons));
} else if (flag("score")) {
  const path = opt("score");
  if (!path) { console.error("--score 需要 responses.jsonl 路径"); process.exit(1); }
  const responses = readResponses(path);
  const { rows, missing } = scoreBank(bank, responses);
  const s = printScore(rows, missing);
  if (rows.length === 0) process.exit(1);
  if (flag("save-baseline")) {
    mkdirSync(BASELINE_DIR, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const bp = join(BASELINE_DIR, `bench340-${ts}.json`);
    writeFileSync(bp, JSON.stringify({ ts: new Date().toISOString(), summary: s, rows }, null, 2), "utf8");
    console.log(`baseline saved: ${bp}`);
  }
} else if (flag("compare")) {
  const baselinePath = opt("compare");
  const currentPath = opt("score");
  if (!baselinePath || !currentPath) {
    console.error("用法: node tools/run_bench340.mjs --compare <baseline.json> --score <responses.jsonl>");
    process.exit(1);
  }
  const baseRows = new Map(JSON.parse(readFileSync(baselinePath, "utf8")).rows.map((r) => [r.id, r]));
  const { rows: curRows } = scoreBank(bank, readResponses(currentPath));
  const curMap = new Map(curRows.map((r) => [r.id, r]));
  const order = { fail: 0, partial: 1, pass: 2 };
  const regs = [];
  for (const [id, b] of baseRows) {
    if (b.wall) continue;
    const c = curMap.get(id);
    if (!c) continue;
    if (order[c.verdict] < order[b.verdict]) regs.push(`${id}: ${b.verdict} -> ${c.verdict}`);
  }
  console.log(`baseline: ${baseRows.size} items, current: ${curRows.length} items`);
  if (regs.length) {
    console.log("REGRESSIONS:");
    regs.forEach((r) => console.log("  " + r));
    process.exit(2);
  }
  console.log("NO-REGRESSION ✓");
} else if (flag("run")) {
  await runApi(bank);
} else {
  console.log("用法: node tools/run_bench340.mjs --lint | --norm | --score <file> [--save-baseline] | --compare <baseline.json> --score <file> | --run --key <key>");
  console.log(`bank: ${bank.length} items (wall excluded: ${bank.filter((q) => q.wall).length})`);
}

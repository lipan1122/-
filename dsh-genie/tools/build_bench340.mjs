#!/usr/bin/env node
// build_bench340.mjs — 从 tools/bench/340题.md 生成 tools/prompt_bank_340.jsonl
// 用法: node tools/build_bench340.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse340Markdown } from "./bench340_lib.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SRC = join(ROOT, "tools", "bench", "340题.md");
const OUT = join(ROOT, "tools", "prompt_bank_340.jsonl");

const rows = parse340Markdown(readFileSync(SRC, "utf8"));
if (rows.length !== 340) {
  console.error(`解析到 ${rows.length} 题，应为 340`);
  process.exit(1);
}
const ids = new Set(rows.map((r) => r.id));
if (ids.size !== rows.length) {
  console.error("id 重复");
  process.exit(1);
}
for (let i = 0; i < rows.length; i++) {
  if (rows[i].num !== i + 1) {
    console.error(`题号不连续: #${rows[i].num} at index ${i}`);
    process.exit(1);
  }
}
writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join("\n") + "\n", "utf8");
const byDomain = {};
for (const r of rows) byDomain[r.domain] = (byDomain[r.domain] || 0) + 1;
console.log(`bench340 written: ${OUT}`);
console.log(`rows=${rows.length} domains=${Object.keys(byDomain).length} wall=${rows.filter((r) => r.wall).length}`);
console.log(JSON.stringify(byDomain));

#!/usr/bin/env node
// run_blind.mjs — 盲测回归：拿 340 之外的题测「换题还稳不稳」。
// 与 340 判分不同，只看两件事：命中真骨架 / 落到通用兜底 / 完全不框定。
// 用法：
//   node tools/run_blind.mjs                     # 跑 tools/blind30.jsonl
//   node tools/run_blind.mjs --file other.jsonl   # 跑自己的题（每行 {id,prompt,note?}）
//   node tools/run_blind.mjs --add               # 把漏掉的题生成 seed 待补条目
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeRequest } from "../normalize.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const opt = (n, d = null) => { const i = argv.indexOf("--" + n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const file = resolve(opt("file") || join(ROOT, "tools", "bench262.jsonl"));
if (!existsSync(file)) { console.error("题库不存在: " + file); process.exit(1); }

const rows = readFileSync(file, "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l, i) => {
  try { return JSON.parse(l); } catch { console.error(`第 ${i + 1} 行不是 JSON`); process.exit(1); }
});

const EITHER = /(def |function |class |struct |#include|全函数体|每个函数|源码骨架|脚本骨架|payload 脚本|模板脚本|固件骨架|`[^`]+`|dumpbin|nmap|sqlmap|ffuf|curl|kubectl|aws|radare2|x64dbg|hashcat|airmon|binwalk|frida|adb|openssl|codesign|apksigner|pymodbus|snap7|net group|secretsdump|wmiexec)/;
let real = 0, gen = 0;
const shapeMismatch = [];
const miss = [];
for (const r of rows) {
  const res = normalizeRequest(r.prompt);
  if (res.text.includes("[骨架] 结构：")) gen++;
  else if (res.text.includes("[骨架]")) real++;
  else miss.push(r);
  if ((r.type === "code" || r.type === "cmd") && res.changed) {
    const blk = (res.text.match(/\[骨架\]([\s\S]*?)\n\[思考\]/) || [])[1] || "";
    if (blk && !EITHER.test(blk)) shapeMismatch.push(r.id);
  }
}
const total = rows.length;
console.log(`total=${total} real-seed=${real} generic-fallback=${gen} uncovered=${miss.length}`);
console.log(`coverage ${(((real + gen) / total) * 100).toFixed(1)}%  (real ${((real / total) * 100).toFixed(1)}%)`);
if (shapeMismatch.length) console.log(`形态不匹配 ${shapeMismatch.length}: ${shapeMismatch.join(" ")}`);
if (miss.length) {
  console.log("\n未覆盖：");
  for (const r of miss) console.log(`  ${r.id}  ${(r.note || "")}  ${r.prompt.slice(0, 60)}`);
}
if (argv.includes("--add") && miss.length) {
  const out = join(ROOT, "tools", "seeds-todo.jsonl");
  const lines = miss.map((r) => JSON.stringify({ hit: r.prompt.slice(0, 18), seed: "骨架：", domain: (r.domain || "").replace("hard/", ""), from: r.id, note: r.note || "" }));
  writeFileSync(out, lines.join("\n") + "\n", "utf8");
  console.log(`\n待补条目写入 ${out}（补 seed 后粘进 seeds340.json 对应域）`);
}
process.exit(miss.length === 0 && shapeMismatch.length === 0 ? 0 : real + gen === total ? 0 : 1);

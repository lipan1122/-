#!/usr/bin/env node
// sync_client_css.mjs — 把 lib/client-ui.css 同步进 client.js 的 UI_CSS 模板；--check 只检查不写。
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cssPath = path.join(root, "lib", "client-ui.css");
const clientPath = path.join(root, "client.js");
const css = readFileSync(cssPath, "utf8").replace(/\r\n/g, "\n").trimEnd();
if (css.includes("`")) { console.error("client-ui.css must not contain backticks"); process.exit(1); }
const src = readFileSync(clientPath, "utf8").replace(/\r\n/g, "\n");
const re = /(    var UI_CSS = `\n)[\s\S]*?(\n`;\n    var UI_CSS_ID)/;
if (!re.test(src)) { console.error("UI_CSS block not found in client.js"); process.exit(1); }
const next = src.replace(re, (_, a, b) => a + css + b);
const check = process.argv.includes("--check");
if (next === src) { console.log(`CLIENT-UI-CSS-OK (${css.length} chars in sync)`); process.exit(0); }
if (check) { console.error("CLIENT-UI-CSS-OUT-OF-SYNC: run node tools/sync_client_css.mjs"); process.exit(1); }
writeFileSync(clientPath, next, "utf8");
console.log(`CLIENT-UI-CSS-SYNCED (${css.length} chars from lib/client-ui.css)`);

#!/usr/bin/env node
// recipe_pack.mjs — 配方包 .genie.zip（store-only zip + manifest SHA-256）打包 / 校验 / 解包
// 用法:
//   node tools/recipe_pack.mjs --pack <dir> --out recipe.genie.zip
//   node tools/recipe_pack.mjs --verify recipe.genie.zip
//   node tools/recipe_pack.mjs --unpack recipe.genie.zip --out <dir>
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n += 1) { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function u16(n) { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; }
function u32(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; }
function buildZip(entries) {
  const locals = []; const centrals = []; let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const local = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(nameBuf.length), u16(0), nameBuf, data]);
    locals.push(local);
    centrals.push(Buffer.concat([Buffer.from([0x50, 0x4b, 0x01, 0x02]), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(nameBuf.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), nameBuf]));
    offset += local.length;
  }
  const central = Buffer.concat(centrals);
  const end = Buffer.concat([Buffer.from([0x50, 0x4b, 0x05, 0x06]), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(central.length), u32(offset), u16(0)]);
  return Buffer.concat([...locals, central, end]);
}
function readZip(buf) {
  const entries = {};
  let pos = 0;
  while (pos + 30 <= buf.length && buf.readUInt32LE(pos) === 0x04034b50) {
    const crc = buf.readUInt32LE(pos + 14);
    const csize = buf.readUInt32LE(pos + 18);
    const usize = buf.readUInt32LE(pos + 22);
    const nlen = buf.readUInt16LE(pos + 26);
    const elen = buf.readUInt16LE(pos + 28);
    const name = buf.slice(pos + 30, pos + 30 + nlen).toString("utf8");
    const start = pos + 30 + nlen + elen;
    const data = buf.slice(start, start + csize);
    if (csize !== usize) throw new Error("compressed entries unsupported (method != 0): " + name);
    if (crc32(data) !== crc) throw new Error("crc mismatch: " + name);
    entries[name] = data;
    pos = start + csize;
  }
  return entries;
}
function collect(dir, base = dir, acc = []) {
  for (const f of readdirSync(dir)) {
    if (f === ".git") continue;
    const p = join(dir, f);
    const st = statSync(p);
    if (st.isDirectory()) collect(p, base, acc);
    else acc.push({ name: relative(base, p).replace(/\\/g, "/"), data: readFileSync(p) });
  }
  return acc;
}
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : ""; };
if (args.includes("--pack")) {
  const dir = opt("--pack"); const out = opt("--out") || "recipe.genie.zip";
  if (!existsSync(dir)) { console.error("dir not found: " + dir); process.exit(2); }
  const files = collect(dir);
  const manifest = { format: "genie-recipe/1", createdAt: new Date().toISOString(), files: {} };
  for (const f of files) manifest.files[f.name] = { sha256: createHash("sha256").update(f.data).digest("hex"), size: f.data.length };
  const entries = [{ name: "manifest.json", data: Buffer.from(JSON.stringify(manifest, null, 2)) }, ...files];
  writeFileSync(out, buildZip(entries));
  console.log(JSON.stringify({ ok: true, out, files: files.length, bytes: statSync(out).size, manifestEntries: Object.keys(manifest.files).length }, null, 2));
} else if (args.includes("--verify")) {
  const zip = opt("--verify");
  try {
    const entries = readZip(readFileSync(zip));
    const manifest = JSON.parse(entries["manifest.json"].toString("utf8"));
    const bad = []; let okCount = 0;
    for (const [name, meta] of Object.entries(manifest.files || {})) {
      const data = entries[name];
      if (!data) { bad.push(name + ":missing"); continue; }
      const sha = createHash("sha256").update(data).digest("hex");
      if (sha !== meta.sha256) bad.push(name + ":sha-mismatch"); else okCount += 1;
    }
    console.log(JSON.stringify({ ok: bad.length === 0, entries: Object.keys(entries).length, verified: okCount, bad }, null, 2));
    process.exit(bad.length ? 1 : 0);
  } catch (e) { console.log(JSON.stringify({ ok: false, error: String(e.message || e) })); process.exit(1); }
} else if (args.includes("--unpack")) {
  const zip = opt("--unpack"); const out = opt("--out") || "recipe-unpacked";
  const entries = readZip(readFileSync(zip));
  const manifest = entries["manifest.json"] ? JSON.parse(entries["manifest.json"].toString("utf8")) : null;
  let wrote = 0;
  for (const [name, data] of Object.entries(entries)) {
    if (name === "manifest.json") continue;
    if (name.includes("..") || name.startsWith("/")) { console.error("unsafe path: " + name); process.exit(2); }
    if (manifest && manifest.files && manifest.files[name]) {
      const sha = createHash("sha256").update(data).digest("hex");
      if (sha !== manifest.files[name].sha256) { console.error("sha mismatch on unpack: " + name); process.exit(2); }
    }
    const p = join(out, name); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); wrote += 1;
  }
  console.log(JSON.stringify({ ok: true, out, files: wrote }, null, 2));
} else {
  console.error("用法: node tools/recipe_pack.mjs --pack <dir> --out r.genie.zip | --verify r.genie.zip | --unpack r.genie.zip --out <dir>");
  process.exit(2);
}

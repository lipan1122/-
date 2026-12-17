#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""license_locate.py — 本地校验点定位：JS / smali / 二进制关键字扫描 + 候选 patch 提示"""
import argparse
import json
import os
import re
import sys

DEFAULT_KW = r"card|license|activate|activation|verify|vip|premium|expire|trial|redeem|cdkey|串码|卡密|激活|授权|到期|试用"
TEXT_EXT = {".js", ".mjs", ".cjs", ".ts", ".jsx", ".tsx", ".smali", ".java", ".kt", ".json", ".vue"}
SMALI_IF = {"if-eqz": "if-nez", "if-nez": "if-eqz", "if-eq": "if-ne", "if-ne": "if-eq", "if-lt": "if-ge", "if-ge": "if-lt", "if-gt": "if-le", "if-le": "if-gt"}


def scan_text_file(path, kw_re):
    out = []
    try:
        lines = open(path, encoding="utf-8", errors="ignore").read().splitlines()
    except Exception:
        return out
    is_smali = path.endswith(".smali")
    is_js = path.endswith((".js", ".mjs", ".cjs", ".ts", ".jsx", ".tsx", ".vue"))
    cur_method = ""
    method_kw = False
    js_kw_recent = 0
    js_func = ""
    for i, ln in enumerate(lines, 1):
        stripped = ln.strip()
        if is_smali:
            mm = re.search(r"\.method\s+[\w\s]*?\s?([\w$]+)\(", ln)
            if mm:
                cur_method = mm.group(1); method_kw = bool(kw_re.search(cur_method))
            if kw_re.search(ln):
                method_kw = True
            br = re.search(r"\b(if-eqz|if-nez|if-eq|if-ne|if-lt|if-ge|if-gt|if-le|if-e[qz]|if-ne[z]?|const/4\s+(v\d+),\s*0x([01]))\b", ln)
            if br and method_kw:
                tok = br.group(1)
                if tok in SMALI_IF:
                    kind = "smali-branch"; hint = "反转跳转：" + tok + " → " + SMALI_IF[tok]
                else:
                    kind = "smali-const"; hint = "把 " + tok + " 的 0x" + br.group(3) + " 改为 0x1（true）"
                out.append({"file": path, "line": i, "kind": kind, "hint": hint, "func": cur_method, "snippet": stripped[:180]})
            elif kw_re.search(ln):
                out.append({"file": path, "line": i, "kind": "keyword", "hint": "方法 "+cur_method+" 含关键字；定位其返回值/分支并反转或改 const/4 0x1", "func": cur_method, "snippet": stripped[:180]})
            if stripped.startswith(".end method"):
                cur_method = ""; method_kw = False
            continue
        # JS / text
        if kw_re.search(ln):
            js_kw_recent = 30
            fm = re.search(r"function\s+([\w$]+)\s*\(|(?:const|let|var)\s+([\w$]+)\s*=\s*(?:async\s*)?\(", ln)
            if fm:
                js_func = fm.group(1) or fm.group(2) or js_func
            if not is_js:
                out.append({"file": path, "line": i, "kind": "keyword", "hint": "", "func": "", "snippet": stripped[:180]})
                continue
        if is_js:
            if js_kw_recent > 0:
                js_kw_recent -= 1
            if re.search(r"return\s+false|===?\s*false|return\s+!\s*\w+", ln) and js_kw_recent > 0:
                out.append({"file": path, "line": i, "kind": "js-return", "hint": "改 return true / 反转条件；或 Local Overrides 替换响应 {ok:true,vip:true}", "func": js_func, "snippet": stripped[:180]})
            elif kw_re.search(ln):
                out.append({"file": path, "line": i, "kind": "keyword", "hint": "在函数 "+js_func+" 内下断点，看返回值并改 return true / 改分支", "func": js_func, "snippet": stripped[:180]})
        if len(out) >= 60:
            break
    return out


def scan_binary(path, keywords):
    data = open(path, "rb").read()
    out = []
    for kw in keywords:
        for enc, label in ((kw.encode("ascii", "ignore"), "ascii"), (kw.encode("utf-16le"), "utf-16le")):
            if not enc:
                continue
            start = 0
            while True:
                i = data.find(enc, start)
                if i < 0:
                    break
                out.append({"file": path, "offset_hex": hex(i), "encoding": label, "keyword": kw,
                            "hint": "在 IDA/x64dbg 中对该字符串设 xref；找到校验分支后 patch（je/jne/jz/jnz 反转或 EAX/return 改 1）"})
                start = i + 1
                if len(out) >= 100:
                    return out
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("path")
    ap.add_argument("--type", default="auto", choices=["auto", "js", "smali", "binary"])
    ap.add_argument("--kw", default=DEFAULT_KW)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    kw_re = re.compile(a.kw, re.I)
    kws = [k for k in a.kw.split("|") if k and not k.startswith("(")]
    p = os.path.abspath(a.path)
    candidates = []
    if not os.path.exists(p):
        raise SystemExit("path not found: " + p)
    typ = a.type
    if os.path.isdir(p):
        if typ == "binary":
            typ = "auto"
        for root, dirs, files in os.walk(p):
            dirs[:] = [d for d in dirs if d not in ("node_modules", ".git", "dist", "build")]
            for f in files:
                fp = os.path.join(root, f)
                ext = os.path.splitext(f)[1].lower()
                if typ == "smali" and not f.endswith(".smali"):
                    continue
                if typ == "js" and ext not in {".js", ".mjs", ".cjs", ".ts", ".jsx", ".tsx"}:
                    continue
                if ext in TEXT_EXT or typ == "smali" and f.endswith(".smali"):
                    candidates.extend(scan_text_file(fp, kw_re))
                elif ext in (".exe", ".dll", ".so", ".dylib", ".bin", ".apk", ".dex", ".ipa"):
                    candidates.extend(scan_binary(fp, kws))
    elif typ == "binary" or p.lower().endswith((".exe", ".dll", ".so", ".dylib", ".bin", ".apk", ".dex", ".ipa")):
        candidates = scan_binary(p, kws)
    else:
        candidates = scan_text_file(p, kw_re)
    out = {"path": p, "type": typ, "count": len(candidates), "candidates": candidates[:80],
           "actions": [
             "前端/JS：DevTools Sources 断点 → 反转条件 / return true / Local Overrides 替换响应",
             "asm/smali：按候选 hint 反转 if-eqz↔if-nez 或 const/4 v0,0x0→0x1；apktool b 重打包 + zipalign + apksigner",
             "PE/ELF：IDA/x64dbg 按字符串 xref 定位分支 → 记录 VA/RVA/文件偏移 + 原始字节 → nv_attack patch --offset --expect --bytes",
             "服务端：抓包定位 verify 接口 → nv_attack cardkey <url> --field card 自动跑篡改/竞态/枚举",
             "无回显/签名校验：本地 mock 服务器（nv_attack licmock）或 patch 公钥/校验函数"]}
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print("LICENSE-LOCATE %s type=%s candidates=%d" % (p, typ, len(candidates)))
        for c in candidates[:25]:
            extra = (" @%s" % c.get("offset_hex")) if "offset_hex" in c else (":%d" % c.get("line", 0))
            print("  [%s] %s%s %s %s" % (c.get("kind", "bin"), os.path.basename(c["file"]), extra, c.get("func", ""), c.get("hint", "")))
        if not candidates:
            print("  (no keyword hits; 试试 --kw 或确认是否加壳)")


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

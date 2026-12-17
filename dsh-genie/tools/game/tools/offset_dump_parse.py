#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""offset_dump_parse.py — 解析 Il2CppDumper dump.cs / CppSDK dump 文件，提取类字段偏移与方法 RVA → JSON
用法:
    python offset_dump_parse.py dump.cs --out offsets.json [--class Player,Entity]
    python offset_dump_parse.py dump.cs --json
"""
import argparse
import json
import re
import sys

CLASS_RE = re.compile(r'^\s*(?:public|private|internal|protected|static|sealed|abstract|\s)*(?:class|struct)\s+([A-Za-z_][\w`<>]*)')
FIELD_IL2CPP = re.compile(r'^\s*(?:public|private|protected|internal)?\s*(?:static\s+)?([\w<>\[\],.]+)\s+([A-Za-z_]\w*)\s*;\s*//\s*(0x[0-9A-Fa-f]+)')
FIELD_CPP = re.compile(r'^\s*(?:[\w:<>*]+\s+)+([A-Za-z_]\w*)\s*(?:\[(0x[0-9A-Fa-f]+|\d+)\])?\s*;\s*(?://\s*(0x[0-9A-Fa-f]+))?')
PAD_CPP = re.compile(r'^\s*(?:char|uint8_t|unsigned char)\s+pad_\w*\[(0x[0-9A-Fa-f]+|\d+)\]\s*;')
METHOD_RE = re.compile(r'^\s*(?:public|private|protected|internal|static|\s)+[\w<>\[\],.]+\s+([A-Za-z_]\w*)\s*\([^)]*\)\s*(?:{\s*})?\s*//\s*(?:RVA:\s*(0x[0-9A-Fa-f]+))?.*?(?:Offset:\s*(0x[0-9A-Fa-f]+))?')


def parse_dump(text, want_classes=None):
    classes = {}
    cur = None
    cpp_running = 0
    for raw in text.splitlines():
        line = raw.rstrip()
        cm = CLASS_RE.match(line)
        if cm:
            name = cm.group(1).split("<")[0]
            cur = name
            classes.setdefault(cur, {"fields": {}, "methods": {}})
            cpp_running = 0
            continue
        if cur is None:
            continue
        if want_classes and cur not in want_classes:
            continue
        # CppSDK padding
        pm = PAD_CPP.match(line)
        if pm:
            try:
                cpp_running += int(pm.group(1), 0)
            except ValueError:
                pass
            continue
        fm = FIELD_IL2CPP.match(line)
        if fm:
            typ, name, off = fm.group(1), fm.group(2), fm.group(3)
            classes[cur]["fields"][name] = {"offset": off, "type": typ}
            try:
                cpp_running = int(off, 16) + 8
            except ValueError:
                pass
            continue
        # CppSDK no-comment fields: accumulate when explicit comment offset exists
        if "// 0x" in line:
            fm2 = FIELD_CPP.match(line)
            if fm2 and fm2.group(1) and not line.strip().startswith("//"):
                name = fm2.group(1)
                off = fm2.group(3) or hex(cpp_running)
                classes[cur]["fields"][name] = {"offset": off, "type": line.strip().split(name)[0].strip() or "field"}
                try:
                    cpp_running = int(off, 16) + 8
                except ValueError:
                    pass
        mm = METHOD_RE.match(line)
        if mm and "//" in line:
            mname = mm.group(1)
            rva = mm.group(2)
            off = mm.group(3)
            rec = {}
            if rva:
                rec["rva"] = rva
            if off:
                rec["offset"] = off
            if rec:
                classes[cur]["methods"][mname] = rec
    return classes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dump", help="dump.cs 路径（Il2CppDumper 或 CppSDK）")
    ap.add_argument("--out", default="", help="输出 offsets JSON")
    ap.add_argument("--class", dest="class_filter", default="", help="仅保留指定类（逗号分隔）")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    try:
        text = open(a.dump, encoding="utf-8", errors="ignore").read()
    except Exception as e:
        raise SystemExit("read failed: %s" % e)
    want = set(x.strip() for x in a.class_filter.split(",") if x.strip()) if a.class_filter else None
    classes = parse_dump(text, want)
    if want:
        classes = {k: v for k, v in classes.items() if k in want}
    out = {"ok": True, "dump": a.dump, "classes": len(classes), "parsed": classes}
    if a.out:
        open(a.out, "w", encoding="utf-8").write(json.dumps(out, ensure_ascii=False, indent=2))
    if a.json or not a.out:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print("[+] classes=%d out=%s" % (len(classes), a.out))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

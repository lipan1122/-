#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""bin_patch.py — 按文件偏移写补丁字节（可选 expect 校验 / 自动备份 .bak / 输出 before/after）"""
import argparse
import json
import shutil
import sys


def hex_bytes(s):
    s = s.replace("\\x", " ").replace("0x", " ").replace(",", " ")
    parts = [p for p in s.replace("\n", " ").split(" ") if p]
    return bytes(int(p, 16) for p in parts)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--offset", required=True, help="file offset, e.g. 0x1A2 or 418")
    ap.add_argument("--bytes", required=True, help="new bytes hex, e.g. \"EB 0E\" or 90,90")
    ap.add_argument("--expect", default="", help="expected current bytes (hex)")
    ap.add_argument("--out", default="", help="write patched copy to this path instead of in-place")
    ap.add_argument("--no-backup", action="store_true")
    a = ap.parse_args()
    off = int(a.offset, 0)
    data = bytearray(open(a.file, "rb").read())
    new = hex_bytes(a.bytes)
    if off < 0 or off + len(new) > len(data):
        raise SystemExit("offset out of range: %d+%d > %d" % (off, len(new), len(data)))
    before = bytes(data[off:off + len(new)])
    if a.expect:
        exp = hex_bytes(a.expect)
        if before != exp:
            raise SystemExit("expect mismatch at 0x%X: found %s expected %s" % (off, before.hex(" ").upper(), exp.hex(" ").upper()))
    data[off:off + len(new)] = new
    backup = ""
    if a.out:
        open(a.out, "wb").write(data)
        dest = a.out
    else:
        if not a.no_backup:
            backup = a.file + ".bak"
            shutil.copy2(a.file, backup)
        open(a.file, "wb").write(data)
        dest = a.file
    print(json.dumps({
        "file": dest, "offset": "0x%X" % off, "size": len(data),
        "before": before.hex(" ").upper(), "after": new.hex(" ").upper(),
        "backup": backup, "verified": bytes(data[off:off + len(new)]) == new,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""shellcode_xor.py — 把 shellcode 二进制 XOR 编码成 C 数组（可选输出解码函数）"""
import argparse
import hashlib
import json
import sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("--key", default="0x5A")
    ap.add_argument("--out", default="")
    ap.add_argument("--name", default="shellcode")
    a = ap.parse_args()
    key = int(a.key, 0) & 0xFF
    data = open(a.input, "rb").read()
    enc = bytes(b ^ key for b in data)
    dec = bytes(b ^ key for b in enc)
    if dec != data:
        raise SystemExit("self-check failed")
    rows = []
    for i in range(0, len(enc), 16):
        rows.append("    " + ", ".join("0x%02X" % b for b in enc[i:i + 16]) + ",")
    lines = [
        "// XOR-encoded shellcode (key=0x%02X), decoded at runtime" % key,
        "#include <stddef.h>",
        "unsigned char %s[] = {" % a.name,
        *rows,
        "};",
        "size_t %s_len = sizeof(%s);" % (a.name, a.name),
        "",
        "static void xor_decode(unsigned char *buf, size_t len) {",
        "    for (size_t i = 0; i < len; i++) buf[i] ^= 0x%02X;" % key,
        "}",
        "",
    ]
    ccode = "\n".join(lines)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(ccode)
    print(json.dumps({
        "input": a.input, "input_len": len(data), "key": "0x%02X" % key,
        "encoded_sha256": hashlib.sha256(enc).hexdigest(),
        "roundtrip_ok": dec == data,
        "out": a.out, "bytes": len(ccode.encode("utf-8")),
        "preview": ccode[:300],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

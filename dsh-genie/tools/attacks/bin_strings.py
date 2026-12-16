#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""bin_strings.py — 二进制字符串提取（ASCII + UTF-16LE）与授权关键词命中"""
import argparse
import json
import re
import sys

KEYWORDS = [
    "license", "serial", "trial", "expire", "activate", "activation", "vip", "premium",
    "register", "regist", "keygen", "machine", "hwid", "卡密", "序列号", "注册码", "授权", "试用", "激活",
]


def extract(data, minlen):
    ascii_rows = [m.decode("latin-1") for m in re.findall(rb"[\x20-\x7e]{%d,}" % minlen, data)]
    wide_rows = [m.decode("utf-16le", "ignore").rstrip("\x00") for m in re.findall(rb"(?:[\x20-\x7e]\x00){%d,}" % minlen, data)]
    # 整段按 UTF-16LE 解码，捕获含中文（CJK）的宽字符串
    wide_all = data.decode("utf-16le", "ignore")
    cjk_rows = re.findall(r"[\u4e00-\u9fff\u3400-\u4dbf][\u4e00-\u9fff\u3400-\u4dbf\x20-\x7e]{2,}", wide_all)
    return ascii_rows, wide_rows + cjk_rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--min", type=int, default=5)
    ap.add_argument("--kw", action="store_true", help="only keyword hits")
    ap.add_argument("--all", action="store_true", help="dump all strings")
    ap.add_argument("--limit", type=int, default=500)
    ap.add_argument("--out")
    a = ap.parse_args()
    data = open(a.file, "rb").read()
    ascii_rows, wide_rows = extract(data, max(3, a.min))
    all_rows = ascii_rows + wide_rows
    hits = {}
    for k in KEYWORDS:
        found = [s for s in all_rows if k.lower() in s.lower()]
        if found:
            hits[k] = found[:10]
    out = {
        "file": a.file,
        "size": len(data),
        "ascii_count": len(ascii_rows),
        "wide_count": len(wide_rows),
        "keyword_hits": hits,
    }
    if a.all:
        out["strings"] = all_rows[:a.limit]
    elif not a.kw:
        out["sample"] = all_rows[:a.limit]
    text = json.dumps(out, ensure_ascii=False, indent=2)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(text + "\n")
    print(text)


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

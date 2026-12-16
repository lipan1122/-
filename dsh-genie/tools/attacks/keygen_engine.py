#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""keygen_engine.py — 可配置序列号生成器（name+salt → hash → 指定字符集/分组格式）"""
import argparse
import hashlib
import json
import sys

CHARSETS = {
    "base32": "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
    "hex": "0123456789ABCDEF",
    "hexlower": "0123456789abcdef",
    "base36": "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    "alnum": "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
}


def derive(name, salt, algo, charset, total):
    h = hashlib.new(algo)
    h.update((name + salt).encode("utf-8"))
    digest = h.digest()
    while len(digest) < total:
        h = hashlib.new(algo)
        h.update(digest)
        digest += h.digest()
    return "".join(charset[digest[i] % len(charset)] for i in range(total))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", required=True)
    ap.add_argument("--salt", default="")
    ap.add_argument("--algo", default="sha256", choices=["md5", "sha1", "sha256", "sha512"])
    ap.add_argument("--charset", default="alnum", choices=list(CHARSETS.keys()))
    ap.add_argument("--groups", type=int, default=4)
    ap.add_argument("--group-len", type=int, default=4)
    ap.add_argument("--sep", default="-")
    a = ap.parse_args()
    total = max(1, a.groups) * max(1, a.group_len)
    chars = CHARSETS[a.charset]
    raw = derive(a.name, a.salt, a.algo, chars, total)
    key = a.sep.join(raw[i:i + a.group_len] for i in range(0, total, a.group_len))
    print(json.dumps({
        "name": a.name, "salt": a.salt, "algo": a.algo, "charset": a.charset,
        "groups": a.groups, "groupLen": a.group_len, "key": key,
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

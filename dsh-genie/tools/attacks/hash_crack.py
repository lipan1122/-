#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""hash_crack.py — 字典 + 规则哈希破解（md5 / sha1 / sha256 / sha512）"""
import argparse
import hashlib
import json
import sys

ALGOS = {"md5": hashlib.md5, "sha1": hashlib.sha1, "sha256": hashlib.sha256, "sha512": hashlib.sha512}
SUFFIX = ["", "1", "123", "123456", "!", "@", "2024", "2025", "2026", "#"]
BUILTIN = ["123456", "password", "admin", "admin123", "12345678", "qwerty", "letmein", "root", "toor", "changeme", "secret"]


def auto_algo(h):
    n = len(h.strip())
    return {32: "md5", 40: "sha1", 64: "sha256", 128: "sha512"}.get(n, "")


def variants(word, rules):
    yield word
    if not rules:
        return
    for suf in SUFFIX:
        yield word + suf
    for v in (word.capitalize(), word.upper()):
        yield v
        for suf in SUFFIX:
            yield v + suf


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("hash")
    ap.add_argument("--type", default="")
    ap.add_argument("--wordlist", default="")
    ap.add_argument("--rules", action="store_true")
    a = ap.parse_args()
    target = a.hash.strip().lower()
    algo = (a.type or auto_algo(target)).lower()
    if algo not in ALGOS:
        raise SystemExit("unknown hash type; use --type md5|sha1|sha256|sha512")
    words = BUILTIN
    if a.wordlist:
        words = [w.rstrip("\r\n") for w in open(a.wordlist, "r", encoding="utf-8", errors="ignore") if w.strip()]
    tried = 0
    found = ""
    for w in words:
        for v in variants(w, a.rules):
            tried += 1
            if ALGOS[algo](v.encode("utf-8")).hexdigest() == target:
                found = v
                break
        if found:
            break
    print(json.dumps({"hash": target, "algo": algo, "found": bool(found), "password": found, "tried": tried}, ensure_ascii=False, indent=2))
    sys.exit(0 if found else 1)


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

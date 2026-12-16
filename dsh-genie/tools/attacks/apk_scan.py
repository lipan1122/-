#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""apk_scan.py — APK 静态扫描（零依赖）：dex/native libs/加壳特征/权限关键词/URL/签名文件"""
import json
import os
import re
import sys
import zipfile

PACKERS = [
    "libjiagu", "libshell", "libsecshell", "libdexhelper", "libmobisec", "libnesec",
    "libtup", "libsgmain", "libmtguard", "libchaosvmp", "libkwscmm", "libkwscr",
    "libedog", "libmigu", "libnsa", "libexec",
]
KEYWORDS = [
    "isVip", "isPro", "isPremium", "isValid", "license", "activate", "premium",
    "trial", "expire", "checkLicense", "verifyLicense", "vip", "pay", "purchase",
]


def scan(path):
    out = {
        "file": os.path.abspath(path), "size": os.path.getsize(path),
        "entry_count": 0, "dex": [], "native_libs": [], "packer_hints": [],
        "keywords": {}, "urls": [], "signature_files": [],
    }
    if not zipfile.is_zipfile(path):
        raise SystemExit("not a zip/apk: " + path)
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        out["entry_count"] = len(names)
        for n in names:
            if re.match(r"classes\d*\.dex$", n):
                out["dex"].append(n)
            if n.startswith("lib/") and n.endswith(".so"):
                out["native_libs"].append(n)
            if n.startswith("META-INF/") and re.search(r"\.(RSA|DSA|EC|SF|MF)$", n, re.I):
                out["signature_files"].append(n)
        blob = b""
        for n in names:
            if re.match(r"classes\d*\.dex$", n) or n.endswith((".xml", ".json", ".so")):
                try:
                    info = z.getinfo(n)
                    if info.file_size <= 30 * 1024 * 1024:
                        blob += z.read(n)
                except Exception:
                    pass
        text = blob.decode("latin-1", "ignore")
        for kw in KEYWORDS:
            c = len(re.findall(re.escape(kw), text, re.I))
            if c:
                out["keywords"][kw] = c
        urls = sorted(set(re.findall(r"https?://[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]{4,120}", text)))
        out["urls"] = urls[:60]
        hits = []
        for n in names:
            base = os.path.basename(n).lower()
            for p in PACKERS:
                if p in base:
                    hits.append(n)
                    break
        out["packer_hints"] = sorted(set(hits))
        out["has_dex"] = bool(out["dex"])
    return out


def main():
    if len(sys.argv) < 2:
        print("usage: python apk_scan.py <app.apk>")
        sys.exit(2)
    print(json.dumps(scan(sys.argv[1]), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

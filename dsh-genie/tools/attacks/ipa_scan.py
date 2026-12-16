#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ipa_scan.py — IPA 静态扫描（零依赖）：Info.plist、Mach-O 加密标志 cryptid、URL scheme、关键词、Frameworks"""
import json
import os
import plistlib
import re
import struct
import sys
import zipfile

KEYWORDS = ["vip", "license", "activate", "premium", "expire", "trial", "purchase", "isVip", "checkLicense"]


def parse_macho_enc(data):
    if len(data) < 32:
        return None
    magic = struct.unpack_from("<I", data, 0)[0]
    if magic not in (0xFEEDFACF, 0xFEEDFACE, 0xCFFAEDFE, 0xCEFAEDFE):
        return None
    le = magic in (0xFEEDFACF, 0xFEEDFACE)
    is64 = magic in (0xFEEDFACF, 0xCFFAEDFE)
    hdr = 32 if is64 else 28
    ncmds = struct.unpack_from("<I" if le else ">I", data, 16)[0]
    off = hdr
    for _ in range(ncmds):
        if off + 8 > len(data):
            break
        cmd, cmdsize = struct.unpack_from("<II" if le else ">II", data, off)
        if cmd == 0x2C and is64 and off + 24 <= len(data):
            cryptoff, cryptsize, cryptid = struct.unpack_from("<III" if le else ">III", data, off + 8)
            return {"lc": "LC_ENCRYPTION_INFO_64", "cryptoff": cryptoff, "cryptsize": cryptsize, "cryptid": cryptid}
        if cmd == 0x21 and not is64 and off + 20 <= len(data):
            cryptoff, cryptsize, cryptid = struct.unpack_from("<III" if le else ">III", data, off + 8)
            return {"lc": "LC_ENCRYPTION_INFO", "cryptoff": cryptoff, "cryptsize": cryptsize, "cryptid": cryptid}
        if cmdsize < 8:
            break
        off += cmdsize
    return None


def scan(path):
    out = {"file": os.path.abspath(path), "size": os.path.getsize(path)}
    if not zipfile.is_zipfile(path):
        raise SystemExit("not a zip/ipa: " + path)
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        out["entry_count"] = len(names)
        info_plist = next((n for n in names if re.match(r"Payload/[^/]+\.app/Info\.plist$", n)), None)
        if not info_plist:
            raise SystemExit("not an IPA (Payload/*.app/Info.plist not found)")
        app_dir = info_plist.rsplit("/", 1)[0]
        try:
            pl = plistlib.loads(z.read(info_plist))
            out["plist"] = {
                k: pl.get(k) for k in [
                    "CFBundleIdentifier", "CFBundleName", "CFBundleShortVersionString",
                    "CFBundleVersion", "MinimumOSVersion", "CFBundleExecutable", "UIDeviceFamily",
                ] if k in pl
            }
            schemes = pl.get("CFBundleURLTypes") or []
            out["url_schemes"] = [s for t in schemes for s in (t.get("CFBundleURLSchemes") or [])]
        except Exception as e:
            out["plist_error"] = str(e)
        exe = (out.get("plist") or {}).get("CFBundleExecutable") or app_dir.split("/")[-1].replace(".app", "")
        exe_path = app_dir + "/" + exe
        if exe_path not in names:
            depth = app_dir.count("/") + 1
            cands = [n for n in names if n.startswith(app_dir + "/") and n.count("/") == depth and not n.endswith(".dylib")]
            if cands:
                exe_path = cands[0]
        out["executable"] = exe_path
        if exe_path in names:
            data = z.read(exe_path)
            enc = parse_macho_enc(data[:65536])
            out["encryption"] = enc
            out["decrypted"] = bool(enc and enc.get("cryptid") == 0)
            txt = data.decode("latin-1", "ignore")
            hits = {}
            for k in KEYWORDS:
                c = len(re.findall(re.escape(k), txt, re.I))
                if c:
                    hits[k] = c
            out["keyword_hits"] = hits
            out["urls"] = sorted(set(re.findall(r"https?://[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%-]{4,120}", txt)))[:40]
        prefix = app_dir + "/Frameworks/"
        fw = sorted(set(n[len(prefix):].split("/")[0] for n in names if n.startswith(prefix) and len(n) > len(prefix)))
        out["frameworks"] = fw[:60]
    return out


def main():
    if len(sys.argv) < 2:
        print("usage: python ipa_scan.py <app.ipa>")
        sys.exit(2)
    print(json.dumps(scan(sys.argv[1]), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

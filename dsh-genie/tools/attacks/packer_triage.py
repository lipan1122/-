#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""packer_triage.py — 加壳识别 + UPX 自动脱壳 + OEP/IAT 下一步指引（PE）"""
import argparse
import json
import math
import os
import shutil
import struct
import subprocess
import sys
from collections import Counter


def entropy(b):
    if not b:
        return 0.0
    c = Counter(b)
    n = len(b)
    return round(-sum((v / n) * math.log2(v / n) for v in c.values()), 2)


def parse(path):
    b = open(path, "rb").read()
    out = {"file": os.path.abspath(path), "size": len(b)}
    if b[:2] != b"MZ":
        raise SystemExit("not MZ")
    pe = struct.unpack_from("<I", b, 0x3C)[0]
    if b[pe:pe + 4] != b"PE\x00\x00":
        raise SystemExit("not PE")
    machine, nsec = struct.unpack_from("<HH", b, pe + 4)[:2]
    optsize = struct.unpack_from("<H", b, pe + 20)[0]
    opt = pe + 24
    magic = struct.unpack_from("<H", b, opt)[0]
    ep = struct.unpack_from("<I", b, opt + 16)[0]
    imagebase = struct.unpack_from("<Q", b, opt + 24)[0] if magic == 0x20B else struct.unpack_from("<I", b, opt + 28)[0]
    out.update({"machine": hex(machine), "magic": hex(magic), "entry_rva": hex(ep),
                "entry_va": hex(imagebase + ep), "image_base": hex(imagebase)})
    secs = []
    off = opt + optsize
    hints = []
    for i in range(nsec):
        o = off + i * 40
        if o + 40 > len(b):
            break
        name = b[o:o + 8].rstrip(b"\x00").decode("latin-1")
        vsz, va, rsz, rptr = struct.unpack_from("<IIII", b, o + 8)
        data = b[rptr:rptr + rsz] if rsz and rptr < len(b) else b""
        e = entropy(data)
        secs.append({"name": name, "vsize": vsz, "vaddr": hex(va), "rawsize": rsz, "rawptr": hex(rptr), "entropy": e})
        up = name.upper()
        if up.startswith("UPX") or up == "UPX0" or up == "UPX1":
            hints.append("upx-section:" + name)
        if any(k in up for k in (".VMP", ".THEMIDA", "VMProtect".upper(), "ASPack".upper(), "ENIGMA", "OBSIDIUM")):
            hints.append("commercial-paker-section:" + name)
        if e > 7.2:
            hints.append("high-entropy:" + name)
    out["sections"] = secs
    # import directory presence
    dd = opt + (112 if magic == 0x20B else 96)
    imp_rva, imp_size = struct.unpack_from("<II", b, dd + 8)
    out["import_dir"] = {"rva": hex(imp_rva), "size": imp_size}
    if not imp_rva:
        hints.append("no-import-table(possible packer)")
    out["packer_hints"] = hints
    out["packer"] = "upx" if any(h.startswith("upx") for h in hints) else ("unknown/none" if not hints else "suspected")
    return out, b


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--try-upx", action="store_true", help="若检测到 UPX 且系统有 upx，则执行 upx -d 输出 <file>.unpacked")
    a = ap.parse_args()
    info, _ = parse(a.file)
    upx = shutil.which("upx")
    info["upx_installed"] = bool(upx)
    if a.try_upx and info["packer"] == "upx" and upx:
        out = a.file + ".unpacked"
        r = subprocess.run([upx, "-d", a.file, "-o", out], capture_output=True, text=True)
        info["upx_done"] = r.returncode == 0
        info["upx_out"] = out if info["upx_done"] else None
        info["upx_stderr"] = (r.stderr or "").strip()[:200]
    else:
        info["upx_done"] = False
    steps = []
    if info["packer"] == "upx":
        steps.append("upx -d <file> -o <out>（如未安装 upx: winget/brew/apt install upx）")
    elif info["packer"] != "none":
        steps.append("x64dbg 载入 → 断 VirtualProtect/GetProcAddress → 找 OEP（.text 执行断点或栈回溯）→ Scylla dump → IAT Autosearch/Get Imports/Fix Dump")
    steps.append("dump 后核对：entry_va=%s，检查各节 rawptr/virtualaddr 对齐，objdump -p 看导入表完整性" % info["entry_va"])
    info["next_steps"] = steps
    print(json.dumps(info, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

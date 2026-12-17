#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""pe_probe.py — PE 静态探针：节区/熵/导入表/壳线索（零第三方依赖）

用法:
    python tools/pe_probe.py sample.exe [--json]
"""
import json, math, os, struct, sys
from collections import Counter


def u16(b, o):
    return struct.unpack_from("<H", b, o)[0]


def u32(b, o):
    return struct.unpack_from("<I", b, o)[0]


def u64(b, o):
    return struct.unpack_from("<Q", b, o)[0]


def entropy(data):
    if not data:
        return 0.0
    c = Counter(data)
    n = len(data)
    return round(-sum((v / n) * math.log2(v / n) for v in c.values()), 2)


def cstr(b, o, maxlen=256):
    if o is None or o < 0 or o >= len(b):
        return "?"
    e = b.find(b"\x00", o)
    if e < 0 or e - o > maxlen:
        e = min(len(b), o + maxlen)
    return b[o:e].decode("ascii", "replace")


def parse(path):
    b = open(path, "rb").read()
    out = {"file": os.path.abspath(path), "size": len(b)}
    if b[:2] != b"MZ":
        raise SystemExit("not MZ")
    pe = u32(b, 0x3C)
    if b[pe:pe + 4] != b"PE\x00\x00":
        raise SystemExit("not PE")
    machine = u16(b, pe + 4)
    nsec = u16(b, pe + 6)
    optsize = u16(b, pe + 20)
    chars = u16(b, pe + 22)
    opt = pe + 24
    magic = u16(b, opt)
    entry = u32(b, opt + 16)
    imagebase = u64(b, opt + 24) if magic == 0x20B else u32(b, opt + 28)
    out.update({
        "machine": hex(machine), "magic": hex(magic), "sections": nsec,
        "entry_rva": hex(entry), "image_base": hex(imagebase),
        "characteristics": hex(chars),
    })
    sec_off = opt + optsize
    secs, hints = [], []
    for i in range(nsec):
        o = sec_off + i * 40
        if o + 40 > len(b):
            break
        name = b[o:o + 8].rstrip(b"\x00").decode("ascii", "replace")
        vsize, vaddr = u32(b, o + 8), u32(b, o + 12)
        rsize, rptr = u32(b, o + 16), u32(b, o + 20)
        data = b[rptr:rptr + rsize] if rsize and rptr < len(b) else b""
        e = entropy(data)
        secs.append({"name": name, "vsize": vsize, "vaddr": hex(vaddr),
                     "rawsize": rsize, "rawptr": hex(rptr), "entropy": e})
        upper = name.upper()
        if upper.startswith(("UPX", ".VMP", ".THEMIDA", ".ASPACK", ".ENIGMA", ".OBSIDIUM")):
            hints.append("packer-section:" + name)
        if e > 7.2:
            hints.append("high-entropy:" + name)
    out["sections_detail"] = secs

    def rva2off(rva):
        if not rva:
            return None
        for s in secs:
            va = int(s["vaddr"], 16)
            span = max(s["vsize"], s["rawsize"])
            if va <= rva < va + span:
                off = int(s["rawptr"], 16) + (rva - va)
                return off if off < len(b) else None
        return None

    dd = opt + (112 if magic == 0x20B else 96)
    imp_rva, imp_size = u32(b, dd + 8), u32(b, dd + 12)
    imports = []
    if imp_rva:
        o = rva2off(imp_rva)
        if o is not None:
            for _ in range(200):
                try:
                    orig, name_rva, ft = u32(b, o), u32(b, o + 12), u32(b, o + 16)
                except struct.error:
                    break
                if not (orig or name_rva or ft):
                    break
                no = rva2off(name_rva)
                dll = cstr(b, no) if no is not None else "?"
                funcs = 0
                t = rva2off(orig or ft)
                if t is not None and t < len(b):
                    step = 8 if magic == 0x20B else 4
                    thunk = u64 if step == 8 else u32
                    while t + step <= len(b) and funcs < 5000:
                        try:
                            v = thunk(b, t)
                        except struct.error:
                            break
                        if v == 0:
                            break
                        funcs += 1
                        t += step
                imports.append({"dll": dll, "functions": max(0, funcs - 1) if funcs else 0})
                o += 20
    out["imports"] = imports
    out["import_dlls"] = len(imports)
    if not imports:
        hints.append("no-imports(possible packer)")
    out["hints"] = hints
    return out


def main():
    if len(sys.argv) < 2:
        print("usage: python tools/pe_probe.py <file.exe|dll> [--json]")
        sys.exit(2)
    path = sys.argv[1]
    if not os.path.isfile(path):
        print(json.dumps({"ok": False, "error": "sample not found or not a file", "path": os.path.abspath(path)}, ensure_ascii=False, indent=2))
        sys.exit(2)
    try:
        res = parse(path)
    except SystemExit as e:
        print(json.dumps({"ok": False, "error": str(e), "path": os.path.abspath(path)}, ensure_ascii=False, indent=2))
        sys.exit(2)
    print(json.dumps(res, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

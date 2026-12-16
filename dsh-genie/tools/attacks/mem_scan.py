#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""mem_scan.py — 进程内存扫描：字节模式 / 字符串 / int32（Windows ctypes；Linux /proc/pid/mem）"""
import argparse
import json
import os
import subprocess
import sys


def find_pid(name):
    if sys.platform == "win32":
        out = subprocess.run(["tasklist", "/FO", "CSV", "/NH"], capture_output=True, text=True).stdout
        want = name.lower() if name.lower().endswith(".exe") else name.lower() + ".exe"
        for ln in out.splitlines():
            parts = [p.strip('"') for p in ln.split('","')]
            if len(parts) >= 2 and parts[0].lower() == want and parts[1].isdigit():
                return int(parts[1])
        return None
    out = subprocess.run(["pgrep", "-f", name], capture_output=True, text=True).stdout.split()
    return int(out[0]) if out else None


def scan_windows(pid, patterns, max_region):
    import ctypes
    from ctypes import wintypes
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.OpenProcess.restype = ctypes.c_void_p
    k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    PROCESS_QUERY_INFORMATION = 0x0400
    PROCESS_VM_READ = 0x0010
    handle = k32.OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, False, pid)
    if not handle:
        raise SystemExit("OpenProcess failed: err=%d" % ctypes.get_last_error())

    class MBI(ctypes.Structure):
        _fields_ = [
            ("BaseAddress", ctypes.c_void_p), ("AllocationBase", ctypes.c_void_p),
            ("AllocationProtect", wintypes.DWORD), ("PartitionId", wintypes.WORD),
            ("RegionSize", ctypes.c_size_t), ("State", wintypes.DWORD),
            ("Protect", wintypes.DWORD), ("Type", wintypes.DWORD),
        ]

    MEM_COMMIT = 0x1000
    PAGE_GUARD = 0x100
    PAGE_NOACCESS = 0x01
    k32.VirtualQueryEx.restype = ctypes.c_size_t
    k32.VirtualQueryEx.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t]
    k32.ReadProcessMemory.restype = wintypes.BOOL
    k32.ReadProcessMemory.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.POINTER(ctypes.c_size_t)]
    k32.CloseHandle.restype = wintypes.BOOL
    k32.CloseHandle.argtypes = [ctypes.c_void_p]
    addr = 0
    hits = []
    scanned = 0
    regions = 0
    mbi = MBI()
    while k32.VirtualQueryEx(handle, ctypes.c_void_p(addr), ctypes.byref(mbi), ctypes.sizeof(mbi)):
        base_addr = int(mbi.BaseAddress or 0)
        size = int(mbi.RegionSize or 0)
        if size <= 0:
            break
        if base_addr > 0 and mbi.State == MEM_COMMIT and not (mbi.Protect & (PAGE_GUARD | PAGE_NOACCESS)) and size <= max_region:
            regions += 1
            buf = ctypes.create_string_buffer(size)
            read = ctypes.c_size_t(0)
            if k32.ReadProcessMemory(handle, ctypes.c_void_p(base_addr), buf, size, ctypes.byref(read)):
                data = buf.raw[:read.value]
                scanned += len(data)
                for name, pat in patterns:
                    pos = 0
                    while len(hits) < 200:
                        i = data.find(pat, pos)
                        if i < 0:
                            break
                        hits.append({"pattern": name, "address": "0x%X" % (base_addr + i)})
                        pos = i + 1
        nxt = base_addr + size
        if nxt <= addr:
            break
        addr = nxt
        if addr >= 0x7FFFFFFFFFFF:
            break
    k32.CloseHandle(handle)
    return scanned, regions, hits


def scan_linux(pid, patterns, max_region):
    hits = []
    scanned = 0
    regions = 0
    try:
        maps = open("/proc/%d/maps" % pid).read().splitlines()
        mem = open("/proc/%d/mem" % pid, "rb", 0)
    except OSError as e:
        raise SystemExit("open /proc/%d/mem failed: %s" % (pid, e))
    for ln in maps:
        parts = ln.split()
        if "r" not in parts[1] or "w" not in parts[1]:
            if "r" not in parts[1]:
                continue
        if len(parts) < 2 or "-" not in parts[0]:
            continue
        lo, hi = [int(x, 16) for x in parts[0].split("-")]
        size = hi - lo
        if size <= 0 or size > max_region:
            continue
        regions += 1
        try:
            mem.seek(lo)
            data = mem.read(size)
        except Exception:
            continue
        scanned += len(data)
        for name, pat in patterns:
            pos = 0
            while len(hits) < 200:
                i = data.find(pat, pos)
                if i < 0:
                    break
                hits.append({"pattern": name, "address": "0x%X" % (lo + i)})
                pos = i + 1
    return scanned, regions, hits


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pid", type=int, default=0)
    ap.add_argument("--name", default="")
    ap.add_argument("--pattern", default="", help="hex bytes, e.g. \"48 8B 05 ?? ?? ?? ??\"")
    ap.add_argument("--string", default="", help="search ASCII/UTF-8 string")
    ap.add_argument("--int32", type=int, default=None, help="search little-endian int32")
    ap.add_argument("--max-region-mb", type=int, default=128)
    ap.add_argument("--out", default="")
    a = ap.parse_args()
    pid = a.pid
    if not pid:
        if not a.name:
            raise SystemExit("need --pid or --name")
        pid = find_pid(a.name)
        if not pid:
            raise SystemExit("process not found: " + a.name)
    patterns = []
    if a.pattern:
        parts = a.pattern.replace("\\x", " ").replace("0x", " ").replace(",", " ").split()
        if any(p == "??" for p in parts):
            # 通配：拆成固定前缀段搜索（简化：取第一段连续已知字节）
            fixed = []
            for p in parts:
                if p == "??":
                    break
                fixed.append(p)
            if not fixed:
                raise SystemExit("pattern must start with at least one fixed byte before ??")
            raw = bytes(int(x, 16) for x in fixed)
            patterns.append(("hex-prefix:" + raw.hex(), raw))
        else:
            raw = bytes(int(p, 16) for p in parts)
            patterns.append(("hex:" + raw.hex(" "), raw))
    if a.string:
        patterns.append(("str:" + a.string, a.string.encode("utf-8")))
    if a.int32 is not None:
        import struct
        raw = struct.pack("<i", a.int32)
        patterns.append(("int32:" + str(a.int32), raw))
    if not patterns:
        raise SystemExit("need --pattern / --string / --int32")
    max_region = a.max_region_mb * 1024 * 1024
    if sys.platform == "win32":
        scanned, regions, hits = scan_windows(pid, patterns, max_region)
    else:
        scanned, regions, hits = scan_linux(pid, patterns, max_region)
    out = {"pid": pid, "platform": sys.platform, "regions": regions, "scanned_bytes": scanned, "hits": hits,
           "count": len(hits)}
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

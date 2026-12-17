#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""pattern_scan.py — 在目标进程模块内扫描特征码（支持 ?? 通配），输出模块偏移与绝对地址
用法:
    python pattern_scan.py --name DemoGame.exe --module DemoGame.exe --pattern "48 8B 05 ?? ?? ?? ?? 48 8B 88"
    python pattern_scan.py --pid 1234 --pattern "F3 0F 10 05 ?? ?? ?? ??" --max-results 16 --json
"""
import argparse
import ctypes
import ctypes.wintypes as wt
import json
import os
import struct
import sys

PROCESS_VM_READ = 0x0010
TH32CS_SNAPPROCESS = 0x00000002
TH32CS_SNAPMODULE = 0x00000008
TH32CS_SNAPMODULE32 = 0x00000010


def parse_pattern(text):
    out = []
    for tok in text.replace(",", " ").split():
        if tok in ("??", "?", "**"):
            out.append(None)
        else:
            try:
                out.append(int(tok, 16) & 0xFF)
            except ValueError:
                raise SystemExit("bad pattern token: %r" % tok)
    if not out:
        raise SystemExit("empty pattern")
    return out


def find_pid_by_name(name):
    if os.name != "nt":
        return 0
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    snap = k32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
    if snap == wt.HANDLE(-1).value or not snap:
        return 0

    class PROCESSENTRY32W(ctypes.Structure):
        _fields_ = [("dwSize", wt.DWORD), ("cntUsage", wt.DWORD), ("th32ProcessID", wt.DWORD),
                    ("th32DefaultHeapID", ctypes.c_void_p), ("th32ModuleID", wt.DWORD), ("cntThreads", wt.DWORD),
                    ("th32ParentProcessID", wt.DWORD), ("pcPriClassBase", wt.LONG), ("dwFlags", wt.DWORD),
                    ("szExeFile", wt.WCHAR * 260)]

    pe = PROCESSENTRY32W(); pe.dwSize = ctypes.sizeof(pe)
    pid = 0
    if k32.Process32FirstW(snap, ctypes.byref(pe)):
        while True:
            if pe.szExeFile.lower() == name.lower():
                pid = pe.th32ProcessID; break
            if not k32.Process32NextW(snap, ctypes.byref(pe)):
                break
    k32.CloseHandle(snap)
    return pid


def get_module_info(pid, module_name=""):
    if os.name != "nt":
        return 0, 0, ""
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    snap = k32.CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid)
    if snap == wt.HANDLE(-1).value or not snap:
        return 0, 0, ""

    class MODULEENTRY32W(ctypes.Structure):
        _fields_ = [("dwSize", wt.DWORD), ("th32ModuleID", wt.DWORD), ("th32ProcessID", wt.DWORD),
                    ("GlblcntUsage", wt.DWORD), ("ProccntUsage", wt.DWORD), ("modBaseAddr", ctypes.c_void_p),
                    ("modBaseSize", wt.DWORD), ("hModule", wt.HMODULE), ("szModule", wt.WCHAR * 256),
                    ("szExePath", wt.WCHAR * 260)]

    me = MODULEENTRY32W(); me.dwSize = ctypes.sizeof(me)
    res = (0, 0, "")
    if k32.Module32FirstW(snap, ctypes.byref(me)):
        while True:
            if (not module_name) or me.szModule.lower() == module_name.lower():
                res = (me.modBaseAddr or 0, me.modBaseSize, me.szModule)
                break
            if not k32.Module32NextW(snap, ctypes.byref(me)):
                break
    k32.CloseHandle(snap)
    return res


def scan(pid, base, size, pattern, max_results=32, chunk=0x10000):
    if os.name != "nt":
        return []
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    k32.OpenProcess.restype = ctypes.c_void_p
    h = k32.OpenProcess(PROCESS_VM_READ, False, pid)
    if not h:
        raise SystemExit("OpenProcess failed (err=%d)" % ctypes.get_last_error())
    k32.ReadProcessMemory.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.POINTER(ctypes.c_size_t)]
    plen = len(pattern)
    overlap = plen - 1
    hits = []
    pos = 0
    buf = (ctypes.c_ubyte * (chunk + overlap))()
    while pos < size and len(hits) < max_results:
        want = min(chunk + overlap, size - pos)
        got = ctypes.c_size_t(0)
        ok = k32.ReadProcessMemory(h, ctypes.c_void_p(base + pos), buf, want, ctypes.byref(got))
        if not ok or got.value < plen:
            pos += chunk
            continue
        data = bytes(buf[:got.value])
        # wildcard-aware scan
        i = 0
        limit = len(data) - plen + 1
        while i < limit and len(hits) < max_results:
            okp = True
            for j, b in enumerate(pattern):
                if b is not None and data[i + j] != b:
                    okp = False
                    break
            if okp:
                hits.append(base + pos + i)
                i += plen
            else:
                i += 1
        if got.value < chunk + overlap:
            break
        pos += chunk
    k32.CloseHandle(h)
    return hits


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pid", type=int, default=0)
    ap.add_argument("--name", default="")
    ap.add_argument("--module", default="")
    ap.add_argument("--pattern", required=True)
    ap.add_argument("--max-results", type=int, default=32)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    pat = parse_pattern(a.pattern)
    if os.name != "nt":
        out = {"ok": False, "error": "pattern_scan requires Windows", "hits": []}
        print(json.dumps(out, ensure_ascii=False))
        return 1
    pid = a.pid or find_pid_by_name(a.name)
    if pid and a.pid:
        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        k32.OpenProcess.restype = ctypes.c_void_p
        hq = k32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not hq:
            pid = 0
        else:
            k32.CloseHandle(hq)
    if not pid:
        out = {"ok": False, "error": "process not found", "hits": []}
        print(json.dumps(out, ensure_ascii=False))
        return 2
    base, msize, mname = get_module_info(pid, a.module or a.name)
    if not base or not msize:
        out = {"ok": False, "error": "module not found", "hits": []}
        print(json.dumps(out, ensure_ascii=False))
        return 3
    addresses = scan(pid, base, msize, pat, a.max_results)
    out = {"ok": True, "pid": pid, "module": mname, "base": hex(base), "size": hex(msize),
           "pattern": a.pattern, "count": len(addresses), "hits": [
               {"address": hex(x), "offset": hex(x - base)} for x in addresses]}
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print("PATTERN-SCAN pid=%d module=%s base=0x%x size=0x%x hits=%d" % (pid, mname, base, msize, len(addresses)))
        for h in out["hits"]:
            print("  addr=%s offset=%s" % (h["address"], h["offset"]))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    sys.exit(main())

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""inject_dll.py — 经典 DLL 注入（CreateRemoteThread + LoadLibraryW），Windows ctypes；--dry-run 只校验参数"""
import argparse
import json
import os
import subprocess
import sys


def find_pid(name):
    out = subprocess.run(["tasklist", "/FO", "CSV", "/NH"], capture_output=True, text=True).stdout
    want = name.lower() if name.lower().endswith(".exe") else name.lower() + ".exe"
    for ln in out.splitlines():
        parts = [p.strip('"') for p in ln.split('","')]
        if len(parts) >= 2 and parts[0].lower() == want and parts[1].isdigit():
            return int(parts[1])
    return None


def inject(pid, dll_path):
    import ctypes
    from ctypes import wintypes
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    PROCESS_ALL_ACCESS = 0x1F0FFF
    MEM_COMMIT_RESERVE = 0x3000
    PAGE_READWRITE = 0x04
    handle = k32.OpenProcess(PROCESS_ALL_ACCESS, False, pid)
    if not handle:
        raise SystemExit("OpenProcess failed: err=%d" % ctypes.get_last_error())
    path_bytes = (dll_path + "\x00").encode("utf-16le")
    size = len(path_bytes)
    k32.VirtualAllocEx.restype = ctypes.c_void_p
    k32.VirtualAllocEx.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, wintypes.DWORD, wintypes.DWORD]
    remote = k32.VirtualAllocEx(ctypes.c_void_p(handle), None, size, MEM_COMMIT_RESERVE, PAGE_READWRITE)
    if not remote:
        raise SystemExit("VirtualAllocEx failed: err=%d" % ctypes.get_last_error())
    written = ctypes.c_size_t(0)
    k32.WriteProcessMemory.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t, ctypes.POINTER(ctypes.c_size_t)]
    if not k32.WriteProcessMemory(ctypes.c_void_p(handle), ctypes.c_void_p(remote), path_bytes, size, ctypes.byref(written)):
        raise SystemExit("WriteProcessMemory failed: err=%d" % ctypes.get_last_error())
    k32.GetModuleHandleW.restype = ctypes.c_void_p
    k32.GetModuleHandleW.argtypes = [wintypes.LPCWSTR]
    k32.GetProcAddress.restype = ctypes.c_void_p
    k32.GetProcAddress.argtypes = [ctypes.c_void_p, ctypes.c_char_p]
    mod = k32.GetModuleHandleW("kernel32.dll")
    load_lib = k32.GetProcAddress(ctypes.c_void_p(mod), b"LoadLibraryW")
    k32.CreateRemoteThread.restype = ctypes.c_void_p
    k32.CreateRemoteThread.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(wintypes.DWORD)]
    tid = wintypes.DWORD(0)
    th = k32.CreateRemoteThread(ctypes.c_void_p(handle), None, 0, ctypes.c_void_p(load_lib), ctypes.c_void_p(remote), 0, ctypes.byref(tid))
    if not th:
        raise SystemExit("CreateRemoteThread failed: err=%d" % ctypes.get_last_error())
    k32.WaitForSingleObject(ctypes.c_void_p(th), 5000)
    k32.CloseHandle(ctypes.c_void_p(th))
    k32.CloseHandle(ctypes.c_void_p(handle))
    return {"pid": pid, "dll": dll_path, "threadId": tid.value, "method": "CreateRemoteThread+LoadLibraryW"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pid", type=int, default=0)
    ap.add_argument("--name", default="")
    ap.add_argument("--dll", required=True)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    if a.dry_run:
        dll_abs = os.path.abspath(a.dll)
        pid = a.pid or (find_pid(a.name) if a.name else 0)
        print(json.dumps({"dryRun": True, "pid": pid, "dll": dll_abs, "dllExists": os.path.isfile(dll_abs),
                          "platform": sys.platform, "wouldCall": ["OpenProcess", "VirtualAllocEx", "WriteProcessMemory", "CreateRemoteThread(LoadLibraryW)"]}, ensure_ascii=False, indent=2))
        return
    if sys.platform != "win32":
        raise SystemExit("inject_dll.py supports Windows only (use frida/lldb on other platforms)")
    pid = a.pid or find_pid(a.name)
    if not pid:
        raise SystemExit("process not found: " + a.name)
    dll_abs = os.path.abspath(a.dll)
    if not os.path.isfile(dll_abs):
        raise SystemExit("dll not found: " + dll_abs)
    print(json.dumps(inject(pid, dll_abs), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

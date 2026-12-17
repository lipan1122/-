#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""wxpack.py — 微信小程序 wxapkg 检测/解包（调用 unveilr / wxapkg；缺失时给安装与命令）"""
import argparse
import json
import os
import shutil
import subprocess
import sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("file", nargs="?", default="")
    ap.add_argument("--out", default="")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    tools = {t: bool(shutil.which(t)) for t in ("unveilr", "wxapkg", "node")}
    out = {"ok": True, "file": a.file, "tools": tools, "magic": None, "size": 0, "command": "", "result": None, "hint": ""}
    if a.file and os.path.isfile(a.file):
        data = open(a.file, "rb").read(16)
        out["missing"] = False
        out["size"] = os.path.getsize(a.file)
        out["magic"] = data[:4].hex()
        # wxapkg magic: 0xBE first byte; encryption marker 0xED
        out["likelyWxapkg"] = data[:1] == b"\xbe"
    else:
        out["missing"] = True
    if tools["unveilr"]:
        out["command"] = "unveilr " + (a.file or "<input.wxapkg>") + (" -o " + a.out if a.out else "")
    elif tools["wxapkg"]:
        out["command"] = "wxapkg -u " + (a.file or "<input.wxapkg>")
    else:
        out["hint"] = "安装: npm i -g unveilr && unveilr <app.wxapkg> -o out（或下载 wxapkg 工具）；解包后用微信开发者工具导入，在验证处断点改 Page.data / hook wx.request"
    if a.file and not a.dry_run and not out["missing"] and (tools["unveilr"] or tools["wxapkg"]):
        cmd = out["command"].split()
        try:
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
            out["result"] = {"exit": r.returncode, "stdout": (r.stdout or "")[-500:], "stderr": (r.stderr or "")[-300:]}
        except Exception as e:
            out["result"] = {"error": str(e)}
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print("WXPACK %s size=%s magic=%s likely=%s" % (a.file or "-", out["size"], out["magic"], out.get("likelyWxapkg")))
        if out["command"]:
            print("  $ " + out["command"])
        if out["hint"]:
            print("  " + out["hint"])


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

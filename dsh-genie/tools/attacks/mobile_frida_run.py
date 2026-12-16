#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""mobile_frida_run.py — 移动端 Frida 动态运行编排：检查 frida/adb，生成并执行 frida -U -f <pkg> -l <script> 命令"""
import argparse
import json
import os
import shutil
import subprocess
import sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--package", default="", help="Android 包名（-f spawn）")
    ap.add_argument("--name", default="", help="已运行进程名（-n attach）")
    ap.add_argument("--script", default="", help="Frida 脚本路径（默认 frida_ssl_bypass.js）")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--timeout", type=int, default=30)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    here = os.path.dirname(os.path.abspath(__file__))
    script = a.script or os.path.join(here, "frida_ssl_bypass.js")
    if not os.path.isfile(script):
        raise SystemExit("script not found: " + script)
    tools = {t: bool(shutil.which(t)) for t in ("frida", "adb", "frida-ps")}
    if a.name:
        cmd = ["frida", "-U", "-n", a.name, "-l", script]
    elif a.package:
        cmd = ["frida", "-U", "-f", a.package, "-l", script, "--no-pause"]
    else:
        raise SystemExit("need --package or --name")
    # frida 在 Windows 上是 frida.cmd，subprocess 需 shell 或找 .cmd；用 shutil.which 校验
    out = {"ok": True, "tools": tools, "command": " ".join(cmd), "dryRun": bool(a.dry_run), "script": script}
    if not a.dry_run:
        if not tools["frida"]:
            out["ok"] = False
            out["error"] = "frida CLI not found (pip install frida-tools)"
        else:
            try:
                r = subprocess.run(cmd, capture_output=True, text=True, timeout=a.timeout)
                out["exit"] = r.returncode
                out["stdout"] = (r.stdout or "")[-2000:]
                out["stderr"] = (r.stderr or "")[-1000:]
            except Exception as e:
                out["ok"] = False
                out["error"] = str(e)
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print("MOBILE-FRIDA " + ("dry-run " if a.dry_run else "") + out["command"])
        if out.get("error"):
            print("ERROR:", out["error"])
        elif out.get("stdout"):
            print(out["stdout"][-500:])


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

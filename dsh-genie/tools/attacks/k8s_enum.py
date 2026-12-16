#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""k8s_enum.py — Kubernetes 枚举（kubectl 存在时执行，否则输出应执行的命令）"""
import argparse
import json
import shutil
import subprocess
import sys

CMDS = [
    ["kubectl", "auth", "can-i", "--list"],
    ["kubectl", "get", "pods", "-A", "-o", "wide"],
    ["kubectl", "get", "secrets", "-A"],
    ["kubectl", "get", "nodes", "-o", "wide"],
    ["kubectl", "get", "deploy,sts,ds", "-A"],
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kubeconfig", default="")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    kc = ["--kubeconfig", a.kubeconfig] if a.kubeconfig else []
    cmds = [c + kc for c in CMDS]
    available = bool(shutil.which("kubectl"))
    out = {"available": available, "dryRun": bool(a.dry_run), "commands": [" ".join(c) for c in cmds], "results": {}}
    if not a.dry_run and available:
        for c in cmds:
            try:
                r = subprocess.run(c, capture_output=True, text=True, timeout=60)
                out["results"][" ".join(c[:4])] = {"exit": r.returncode, "stdout": (r.stdout or "")[:3000], "stderr": (r.stderr or "")[:500]}
            except Exception as e:
                out["results"][" ".join(c[:4])] = {"error": str(e)}
    elif not a.dry_run and not available:
        out["hint"] = "kubectl not installed; install kubectl and run the listed commands"
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print("K8S-ENUM available=%s%s" % (available, " (dry-run)" if a.dry_run else ""))
        for c in out["commands"]:
            print("  " + c)
        for k, v in out["results"].items():
            print("---", k, "exit=", v.get("exit"), (v.get("stdout") or v.get("error") or "")[:300])


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

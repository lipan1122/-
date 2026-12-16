#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""apk_repack.py — APK 解包 / 重打包 / 对齐 / 签名 / 验签 全流程编排（apktool + zipalign + apksigner）"""
import argparse
import json
import os
import shlex
import shutil
import subprocess
import sys


def run(cmd, dry, quiet=False):
    if not quiet:
        print("$ " + " ".join(shlex.quote(c) for c in cmd))
    if dry:
        return {"cmd": cmd, "dryRun": True}
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        return {"cmd": cmd, "exit": r.returncode, "stdout": (r.stdout or "")[-800:], "stderr": (r.stderr or "")[-500:]}
    except FileNotFoundError:
        return {"cmd": cmd, "error": "not found"}
    except Exception as e:
        return {"cmd": cmd, "error": str(e)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("apk")
    ap.add_argument("--out", default="")
    ap.add_argument("--ks", default="")
    ap.add_argument("--ks-pass", default="pass:android")
    ap.add_argument("--ks-key-alias", default="androiddebugkey")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    apk = os.path.abspath(a.apk)
    if not os.path.isfile(apk):
        raise SystemExit("apk not found: " + apk)
    outdir = a.out or (os.path.splitext(apk)[0] + "_apktool")
    patched = os.path.splitext(apk)[0] + "_patched.apk"
    aligned = os.path.splitext(apk)[0] + "_aligned.apk"
    signed = os.path.splitext(apk)[0] + "_signed.apk"
    ks = a.ks or os.path.join(os.path.dirname(apk), "debug.keystore")
    steps = [
        ["apktool", "d", apk, "-o", outdir, "-f"],
        ["apktool", "b", outdir, "-o", patched],
        ["zipalign", "-p", "4", patched, aligned],
        ["apksigner", "sign", "--ks", ks, "--ks-pass", a.ks_pass, "--ks-key-alias", a.ks_key_alias, "--out", signed, aligned],
        ["apksigner", "verify", "--verbose", signed],
    ]
    missing = [t for t in ("apktool", "zipalign", "apksigner") if not shutil.which(t)]
    results = []
    if a.dry_run or not missing:
        for s in steps:
            results.append(run(s, a.dry_run, a.json))
    out = {
        "apk": apk, "outDir": outdir, "signed": signed,
        "tools": {t: bool(shutil.which(t)) for t in ("apktool", "zipalign", "apksigner", "keytool")},
        "missingTools": missing,
        "commands": [" ".join(shlex.quote(x) for x in s) for s in steps],
        "dryRun": bool(a.dry_run), "results": results,
        "hint": "缺工具: apt/brew install apktool zipalign apksigner (Android build-tools)；签名后 adb install -r " + signed
    }
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print("APK-REPACK " + apk + " missing=" + (",".join(missing) if missing else "none"))
        for c in out["commands"]:
            print("  " + c)
        if a.dry_run:
            print("  (dry-run，未执行)")
    if not a.dry_run and missing:
        sys.exit(0)


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

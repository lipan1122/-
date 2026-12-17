#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""apk_lic_patch.py — APK 卡密校验自动定位 + smali patch + 重打包签名闭环"""
import argparse
import json
import os
import re
import shlex
import shutil
import subprocess
import sys

KW = re.compile(r"card|license|activate|activation|verify|vip|premium|expire|trial|redeem|卡密|激活|授权|到期|试用", re.I)
BRANCH = {"if-eqz": "if-nez", "if-nez": "if-eqz", "if-eq": "if-ne", "if-ne": "if-eq", "if-lt": "if-ge", "if-ge": "if-lt", "if-gt": "if-le", "if-le": "if-gt"}


def patch_smali_dir(smali_dir, apply=False):
    changes = []
    for root, dirs, files in os.walk(smali_dir):
        for fn in files:
            if not fn.endswith(".smali"):
                continue
            p = os.path.join(root, fn)
            try:
                lines = open(p, encoding="utf-8", errors="ignore").read().splitlines()
            except Exception:
                continue
            cur_method = ""
            method_kw = False
            modified = False
            for i, ln in enumerate(lines):
                m = re.search(r"\.method\s+[\w\s]*?\s?([\w$]+)\(", ln)
                if m:
                    cur_method = m.group(1)
                    method_kw = bool(KW.search(cur_method))
                if KW.search(ln):
                    method_kw = True
                if method_kw and not ln.strip().startswith("#"):
                    bm = re.search(r"\b(if-eqz|if-nez|if-eq|if-ne|if-lt|if-ge|if-gt|if-le)\b", ln)
                    cm = re.search(r"(const/4\s+v\d+,\s*)0x0\b", ln)
                    if bm and bm.group(1) in BRANCH:
                        old = bm.group(1); new = BRANCH[old]
                        changes.append({"file": p, "line": i + 1, "method": cur_method, "kind": "branch", "from": old, "to": new, "snippet": ln.strip()[:160]})
                        if apply:
                            lines[i] = ln.replace(old, new, 1); modified = True
                    elif cm:
                        changes.append({"file": p, "line": i + 1, "method": cur_method, "kind": "const4", "from": "0x0", "to": "0x1", "snippet": ln.strip()[:160]})
                        if apply:
                            lines[i] = re.sub(r"(const/4\s+v\d+,\s*)0x0\b", r"\g<1>0x1", ln); modified = True
                if ln.strip().startswith(".end method"):
                    cur_method = ""; method_kw = False
            if modified:
                open(p, "w", encoding="utf-8", newline="\n").write("\n".join(lines) + "\n")
    return changes


def cmd_chain(apk, outdir, signed, ks):
    base = os.path.splitext(apk)[0]
    return [
        ["apktool", "d", apk, "-o", outdir, "-f"],
        ["apktool", "b", outdir, "-o", base + "_patched.apk"],
        ["zipalign", "-p", "4", base + "_patched.apk", base + "_aligned.apk"],
        ["apksigner", "sign", "--ks", ks, "--ks-pass", "pass:android", "--ks-key-alias", "androiddebugkey", "--out", signed, base + "_aligned.apk"],
        ["apksigner", "verify", "--verbose", signed],
    ]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("apk", nargs="?", default="", help="APK 路径；或用 --smali-dir 只补丁 smali")
    ap.add_argument("--smali-dir", default="", help="已解包的 smali 目录（直接打补丁）")
    ap.add_argument("--apply", action="store_true", help="真正写入 smali 补丁（默认只报告候选）")
    ap.add_argument("--dry-run", action="store_true", help="只输出命令与候选，不执行")
    ap.add_argument("--outdir", default="")
    ap.add_argument("--ks", default="debug.keystore")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    out = {"ok": True, "smaliDir": "", "changes": [], "commands": [], "executed": [], "missingTools": []}
    if a.smali_dir:
        out["smaliDir"] = a.smali_dir
        out["changes"] = patch_smali_dir(a.smali_dir, apply=(a.apply and not a.dry_run))
        out["note"] = "已应用 %d 处补丁" % len(out["changes"]) if (a.apply and not a.dry_run) else "仅报告候选（加 --apply 写入）"
    elif a.apk:
        apk = os.path.abspath(a.apk)
        if not os.path.isfile(apk):
            raise SystemExit("apk not found: " + apk)
        outdir = a.outdir or (os.path.splitext(apk)[0] + "_apktool")
        signed = os.path.splitext(apk)[0] + "_signed.apk"
        missing = [t for t in ("apktool", "zipalign", "apksigner") if not shutil.which(t)]
        out["missingTools"] = missing
        cmds = cmd_chain(apk, outdir, signed, a.ks)
        out["commands"] = [" ".join(shlex.quote(x) for x in c) for c in cmds]
        if a.dry_run or missing:
            out["note"] = "dry-run 或缺工具（%s）；仅输出命令" % (",".join(missing) or "none")
        else:
            r = subprocess.run(cmds[0], capture_output=True, text=True, timeout=300)
            out["executed"].append({"cmd": out["commands"][0], "exit": r.returncode, "stderr": (r.stderr or "")[-300:]})
            out["changes"] = patch_smali_dir(outdir, apply=True)
            for c, s in zip(cmds[1:], out["commands"][1:]):
                rr = subprocess.run(c, capture_output=True, text=True, timeout=300)
                out["executed"].append({"cmd": s, "exit": rr.returncode, "stderr": (rr.stderr or "")[-300:]})
            out["signed"] = signed if os.path.exists(signed) else None
    else:
        raise SystemExit("need apk or --smali-dir")
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print("APK-LIC smali=%s changes=%d" % (out["smaliDir"], len(out["changes"])))
        for c in out["changes"][:20]:
            print("  %s:%d [%s] %s → %s (%s)" % (os.path.basename(c["file"]), c["line"], c["kind"], c["from"], c["to"], c["method"]))
        for c in out["commands"]:
            print("  $ " + c)
        if out.get("note"):
            print("  " + out["note"])


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

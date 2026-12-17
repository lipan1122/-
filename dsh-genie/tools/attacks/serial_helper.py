#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""serial_helper.py — 卡密/序列号格式分析、校验位推断、候选生成（辅助 keygen 算法还原）"""
import argparse
import json
import random
import re
import sys


def luhn_check_digit(body):
    total = 0
    for i, ch in enumerate(reversed(body)):
        d = ord(ch) - 48
        if i % 2 == 0:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return str((10 - total % 10) % 10)


def analyze(keys):
    rows = []
    for k in keys:
        groups = k.split("-")
        chars = re.sub(r"[^A-Za-z0-9]", "", k)
        rows.append({
            "key": k, "length": len(k), "groups": len(groups), "groupLens": [len(g) for g in groups],
            "hasDigits": bool(re.search(r"\d", chars)), "hasUpper": bool(re.search(r"[A-Z]", chars)),
            "hasLower": bool(re.search(r"[a-z]", chars)), "charset": sorted(set(re.findall(r"[A-Za-z0-9]", chars)))[:64],
            "digitSumMod10": sum(ord(c) for c in chars) % 10,
            "lastChar": k[-1] if k else "",
        })
    common_len = rows[0]["length"] if rows and all(r["length"] == rows[0]["length"] for r in rows) else None
    common_gl = rows[0]["groupLens"] if rows and all(r["groupLens"] == rows[0]["groupLens"] for r in rows) else None
    return {"count": len(rows), "commonLength": common_len, "commonGroupLens": common_gl, "keys": rows}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--analyze", default="", help="逗号分隔的样本卡密")
    ap.add_argument("--file", default="", help="每行一个样本卡密")
    ap.add_argument("--gen-prefix", default="", help="生成候选的前缀，例如 ABCD")
    ap.add_argument("--len", type=int, default=4, help="中间体长度")
    ap.add_argument("--charset", default="digits", choices=["digits", "alnum", "upper", "hex"])
    ap.add_argument("--check", default="sum10", choices=["sum10", "luhn", "none"])
    ap.add_argument("--count", type=int, default=10)
    ap.add_argument("--verify", default="", help="校验样本末尾校验位：逗号分隔 key（配合 --check）")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    keys = []
    if a.analyze:
        keys += [x.strip() for x in a.analyze.split(",") if x.strip()]
    if a.file:
        keys += [x.strip() for x in open(a.file, encoding="utf-8") if x.strip()]
    out = {}
    if keys:
        out["analysis"] = analyze(keys)
    if a.verify:
        chk = []
        for k in [x.strip() for x in a.verify.split(",") if x.strip()]:
            body, last = k[:-1], k[-1:]
            ok = (last == luhn_check_digit(body)) if a.check == "luhn" else (last == str(sum(ord(c) for c in body) % 10))
            chk.append({"key": k, "check": a.check, "computed": luhn_check_digit(body) if a.check == "luhn" else str(sum(ord(c) for c in body) % 10), "valid": ok})
        out["verify"] = chk
    if a.gen_prefix:
        pool = {"digits": "0123456789", "alnum": "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ", "upper": "ABCDEFGHJKLMNPQRSTUVWXYZ", "hex": "0123456789ABCDEF"}[a.charset]
        cands = []
        for _ in range(max(1, a.count)):
            body = "".join(random.choice(pool) for _ in range(max(1, a.len)))
            prefix = a.gen_prefix
            if a.check == "sum10":
                chk = str(sum(ord(c) for c in prefix + body) % 10)
                cand = prefix + body + chk
            elif a.check == "luhn":
                cand = prefix + body + luhn_check_digit(prefix + body)
            else:
                cand = prefix + body
            cands.append(cand)
        out["generated"] = {"prefix": a.gen_prefix, "count": len(cands), "check": a.check, "candidates": cands}
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        if "analysis" in out:
            an = out["analysis"]
            print("SERIAL-ANALYZE count=%d commonLength=%s groupLens=%s" % (an["count"], an["commonLength"], an["commonGroupLens"]))
            for r in an["keys"][:10]:
                print("  %s len=%d groups=%d digitSumMod10=%d" % (r["key"], r["length"], r["groups"], r["digitSumMod10"]))
        if "verify" in out:
            for r in out["verify"]:
                print("SERIAL-VERIFY %s check=%s computed=%s valid=%s" % (r["key"], r["check"], r["computed"], r["valid"]))
        if "generated" in out:
            print("SERIAL-GEN prefix=%s check=%s n=%d" % (a.gen_prefix, a.check, out["generated"]["count"]))
            for c in out["generated"]["candidates"][:20]:
                print("  " + c)


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

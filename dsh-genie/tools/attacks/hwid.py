#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""hwid.py — HWID 采集 / 伪造（MAC）/ 本地 license 缓存读写（试用期重置、状态字段改写）"""
import argparse
import json
import os
import platform
import subprocess
import sys
import uuid


def run(cmd):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=8)
        return (r.stdout or "").strip()
    except Exception:
        return ""


def read_license(path):
    if not os.path.isfile(path):
        return {"exists": False}
    try:
        if path.lower().endswith(".json"):
            return {"exists": True, "format": "json", "data": json.load(open(path, encoding="utf-8-sig"))}
        txt = open(path, encoding="utf-8", errors="ignore").read()
        return {"exists": True, "format": "text", "text": txt[:2000], "lines": len(txt.splitlines())}
    except Exception as e:
        return {"exists": True, "error": str(e)}


def write_license(path, field, value):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    if path.lower().endswith(".json"):
        try:
            data = json.load(open(path, encoding="utf-8-sig")) if os.path.exists(path) else {}
        except Exception:
            data = {}
        cur = data
        parts = field.split(".")
        for p in parts[:-1]:
            if not isinstance(cur.get(p), dict):
                cur[p] = {}
            cur = cur[p]
        # 类型推断
        val = value
        if value.lower() in ("true", "false"):
            val = value.lower() == "true"
        elif value.lstrip("-").isdigit():
            val = int(value)
        cur[parts[-1]] = val
        json.dump(data, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
        return {"ok": True, "path": path, "field": field, "value": val, "keys": list(data.keys())}
    # text key=value or append
    lines = open(path, encoding="utf-8", errors="ignore").read().splitlines() if os.path.exists(path) else []
    found = False
    for i, ln in enumerate(lines):
        if "=" in ln and ln.split("=", 1)[0].strip() == field:
            lines[i] = field + "=" + value
            found = True
            break
    if not found:
        lines.append(field + "=" + value)
    open(path, "w", encoding="utf-8").write("\n".join(lines) + "\n")
    return {"ok": True, "path": path, "field": field, "value": value, "replaced": found}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--read-license", default="", help="读取 license 缓存（json 或 text）")
    ap.add_argument("--write-license", default="", help="改写 license 缓存字段（配合 --field --value）")
    ap.add_argument("--field", default="")
    ap.add_argument("--value", default="")
    ap.add_argument("--fake-mac", default="", help="伪造 MAC（输出，不修改系统）")
    ap.add_argument("--machine-id-file", default="", help="自定义 machine-id 文件路径")
    a = ap.parse_args()
    out = {"platform": platform.system(), "release": platform.release(), "hostname": platform.node(), "os_uuid": str(uuid.getnode()), "mac": ":".join(("%012X" % uuid.getnode())[i:i+2] for i in range(0, 12, 2))}
    if a.fake_mac:
        parts = [p.zfill(2)[-2:] for p in a.fake_mac.replace("-", ":").split(":") if p]
        if len(parts) == 6:
            out["mac_original"] = out["mac"]
            out["mac"] = ":".join(parts).upper()
            out["mac_fake"] = out["mac"]
    if a.machine_id_file and os.path.isfile(a.machine_id_file):
        out["machine_id"] = open(a.machine_id_file, encoding="utf-8", errors="ignore").read().strip()[:128]
    if platform.system() == "Windows":
        uuid_s = run(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_ComputerSystemProduct).UUID"])
        disk_s = run(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_DiskDrive | Select-Object -First 1).SerialNumber"])
        cpu_s = run(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_Processor | Select-Object -First 1).ProcessorId"])
        out.update({"motherboardUuid": uuid_s[:80], "diskSerial": disk_s[:80], "cpuId": cpu_s[:80]})
    else:
        for path, key in [("/etc/machine-id", "machineId"), ("/sys/class/dmi/id/product_uuid", "motherboardUuid")]:
            try:
                out[key] = open(path, encoding="utf-8", errors="ignore").read().strip()[:128]
            except Exception:
                out[key] = ""
    if a.read_license:
        out["license"] = read_license(a.read_license)
    if a.write_license:
        if not a.field:
            raise SystemExit("--write-license requires --field and --value")
        out["write"] = write_license(a.write_license, a.field, a.value)
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        for k in ("platform", "hostname", "mac", "motherboardUuid", "diskSerial", "cpuId"):
            if k in out: print(f"{k}: {out[k]}")
        if "license" in out: print("license:", json.dumps(out["license"], ensure_ascii=False)[:300])
        if "write" in out: print("write:", json.dumps(out["write"], ensure_ascii=False))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

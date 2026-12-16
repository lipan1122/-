#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""tcp_scan.py — TCP 端口扫描（零依赖，线程并发）：connect 扫描 + 可选 banner"""
import argparse
import json
import socket
import sys
from concurrent.futures import ThreadPoolExecutor

DEFAULT_PORTS = [
    21, 22, 23, 25, 53, 80, 110, 135, 139, 143, 443, 445, 993, 995, 1433, 1521, 2049,
    2375, 3000, 3306, 3389, 5000, 5432, 5900, 5985, 6379, 7001, 8000, 8080, 8443,
    8888, 9090, 9200, 11211, 27017,
]


def parse_ports(spec):
    ports = []
    for part in spec.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            a, b = part.split("-", 1)
            ports.extend(range(int(a), int(b) + 1))
        else:
            ports.append(int(part))
    return sorted(set(p for p in ports if 0 < p < 65536))


def probe(host, port, timeout, banner):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(timeout)
    try:
        if s.connect_ex((host, port)) != 0:
            return None
        b = ""
        if banner:
            try:
                s.settimeout(0.4)
                b = s.recv(128).decode("latin-1", "ignore").strip().replace("\r", "").replace("\n", " ")
            except Exception:
                b = ""
        return {"port": port, "open": True, "banner": b[:80]}
    except Exception:
        return None
    finally:
        try:
            s.close()
        except Exception:
            pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("host")
    ap.add_argument("--ports", default="")
    ap.add_argument("--timeout", type=float, default=0.5)
    ap.add_argument("--threads", type=int, default=200)
    ap.add_argument("--banner", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    ports = parse_ports(a.ports) if a.ports else DEFAULT_PORTS
    n = max(1, min(a.threads, 500))
    with ThreadPoolExecutor(max_workers=n) as ex:
        rows = [r for r in ex.map(lambda p: probe(a.host, p, a.timeout, a.banner), ports) if r]
    rows.sort(key=lambda r: r["port"])
    if a.json:
        print(json.dumps({"host": a.host, "scanned": len(ports), "open": rows}, ensure_ascii=False, indent=2))
    else:
        for r in rows:
            print("OPEN %s:%d%s" % (a.host, r["port"], ("  " + r["banner"]) if r.get("banner") else ""))
        print("TCP-SCAN-DONE host=%s scanned=%d open=%d" % (a.host, len(ports), len(rows)))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

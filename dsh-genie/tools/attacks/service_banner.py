#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""service_banner.py — 端口服务 banner 抓取（可选 HTTP HEAD 探测）"""
import argparse
import json
import socket
import sys

DEFAULT_PORTS = [21, 22, 23, 25, 80, 110, 143, 443, 445, 3306, 3389, 5432, 6379, 8080, 8443]


def grab(host, port, timeout, http_mode):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(timeout)
    try:
        if s.connect_ex((host, port)) != 0:
            return None
        banner = ""
        if http_mode and port in (80, 443, 8080, 8443):
            try:
                s.sendall(b"HEAD / HTTP/1.0\r\nHost: " + host.encode() + b"\r\n\r\n")
            except Exception:
                pass
        try:
            s.settimeout(max(0.5, timeout))
            data = s.recv(512)
            banner = data.decode("latin-1", "ignore").strip().replace("\r", "").replace("\n", " | ")[:200]
        except Exception:
            banner = ""
        return {"port": port, "banner": banner}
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
    ap.add_argument("--timeout", type=float, default=1.0)
    ap.add_argument("--http", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    ports = [int(x) for x in a.ports.split(",") if x.strip()] if a.ports else DEFAULT_PORTS
    rows = []
    for p in ports:
        r = grab(a.host, p, a.timeout, a.http)
        if r:
            rows.append(r)
    out = {"host": a.host, "probed": ports, "open": rows}
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        for r in rows:
            print("OPEN %s:%d  %s" % (a.host, r["port"], r["banner"] or "(no banner)"))
        print("BANNER-DONE host=%s open=%d" % (a.host, len(rows)))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

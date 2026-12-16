#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""subnet_sweep.py — 网段主机存活扫描（TCP connect，发往指定端口）"""
import argparse
import ipaddress
import json
import socket
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed


def probe(ip, ports, timeout):
    open_ports = []
    for p in ports:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        s.settimeout(timeout)
        try:
            if s.connect_ex((ip, p)) == 0:
                open_ports.append(p)
        except Exception:
            pass
        finally:
            try:
                s.close()
            except Exception:
                pass
        if open_ports:
            break
    return (ip, open_ports)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cidr", help="e.g. 192.168.1.0/24 or 10.0.0.1-10.0.0.50")
    ap.add_argument("--ports", default="80,443,445,22,3389")
    ap.add_argument("--timeout", type=float, default=0.3)
    ap.add_argument("--threads", type=int, default=200)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    ports = [int(x) for x in a.ports.split(",") if x.strip()]
    if "-" in a.cidr and "/" not in a.cidr:
        a1, a2 = a.cidr.split("-", 1)
        start = int(ipaddress.IPv4Address(a1))
        end = int(ipaddress.IPv4Address(a2 if "." in a2 else a1.rsplit(".", 1)[0] + "." + a2))
        hosts = [str(ipaddress.IPv4Address(i)) for i in range(start, end + 1)]
    else:
        net = ipaddress.ip_network(a.cidr, strict=False)
        hosts = [str(h) for h in net.hosts()] or [str(net.network_address)]
    alive = []
    with ThreadPoolExecutor(max_workers=max(1, min(a.threads, 500))) as ex:
        futs = [ex.submit(probe, ip, ports, a.timeout) for ip in hosts]
        for f in as_completed(futs):
            ip, op = f.result()
            if op:
                alive.append({"ip": ip, "ports": op})
    alive.sort(key=lambda x: ipaddress.IPv4Address(x["ip"]))
    out = {"cidr": a.cidr, "scanned": len(hosts), "portsProbed": ports, "alive": alive, "count": len(alive)}
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        for row in alive:
            print("ALIVE %-16s ports=%s" % (row["ip"], ",".join(str(p) for p in row["ports"])))
        print("SWEEP-DONE scanned=%d alive=%d" % (len(hosts), len(alive)))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

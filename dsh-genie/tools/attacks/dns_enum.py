#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""dns_enum.py — 子域枚举（socket.getaddrinfo 解析，零依赖）"""
import argparse
import json
import socket
import sys

BUILTIN = [
    "www", "mail", "api", "dev", "staging", "admin", "portal", "beta", "test", "m", "vpn",
    "git", "cdn", "app", "login", "internal", "sso", "auth", "owasp", "bbs", "shop", "pay",
]


def resolve(host):
    try:
        infos = socket.getaddrinfo(host, None)
        ips = sorted(set(i[4][0] for i in infos))
        return ips
    except Exception:
        return []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--domain", required=True)
    ap.add_argument("--wordlist", default="")
    ap.add_argument("--names", default="")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    domain = a.domain.strip().lstrip(".")
    if a.names:
        names = [n.strip() for n in a.names.split(",") if n.strip()]
    elif a.wordlist:
        names = [w.strip() for w in open(a.wordlist, "r", encoding="utf-8", errors="ignore") if w.strip()]
    else:
        names = BUILTIN
    names = list(dict.fromkeys(names))
    found = []
    tried = 0
    for n in names:
        host = domain if n in ("@", "") else n + "." + domain
        tried += 1
        ips = resolve(host)
        if ips:
            found.append({"name": n, "host": host, "ips": ips})
            if not a.json:
                print("FOUND %-30s %s" % (host, ",".join(ips)))
    out = {"domain": domain, "tried": tried, "found": found}
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print("DNS-ENUM-DONE domain=%s tried=%d found=%d" % (domain, tried, len(found)))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

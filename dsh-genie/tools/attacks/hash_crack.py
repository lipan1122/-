#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""hash_crack.py — 多算法字典/规则破解：md5/sha1/sha224/sha256/sha384/sha512/ntlm/bcrypt(可选)/sha512crypt(可选)
支持自动调用本机 hashcat/john（找不到则回退纯 Python）。"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile

ALGOS = ["md5", "sha1", "sha224", "sha256", "sha384", "sha512", "ntlm", "bcrypt", "sha512crypt", "jwt"]
HASHCAT_MODES = {"md5": 0, "sha1": 100, "sha224": 1300, "sha256": 1400, "sha384": 10800, "sha512": 1700, "ntlm": 1000, "bcrypt": 3200, "sha512crypt": 1800}
JOHN_FORMATS = {"md5": "raw-md5", "sha1": "raw-sha1", "sha256": "raw-sha256", "sha512": "raw-sha512", "ntlm": "nt", "bcrypt": "bcrypt", "sha512crypt": "sha512crypt"}
BUILTIN = ["123456", "password", "admin", "admin123", "root", "toor", "qwerty", "letmein", "changeme", "secret", "welcome", "passw0rd", "P@ssw0rd", "12345678", "123456789", "111111", "abc123", "iloveyou", "monkey", "dragon", "master", "sunshine", "princess", "football", "baseball", "shadow", "superman", "michael", "trustno1", "deepseek", "dsh", "genie"]
SUFFIX = ["", "1", "12", "123", "1234", "12345", "123456", "!", "@", "#", "!!", "2020", "2021", "2022", "2023", "2024", "2025", "2026", "2026!", "@123", "#123"]
PREFIX = ["", "!", "@", "1", "123"]
LEET = {"a": "4", "e": "3", "i": "1", "o": "0", "s": "5", "t": "7", "g": "9"}

def md4_pure(data: bytes) -> bytes:
    # RFC 1320 minimal MD4 for NTLM when OpenSSL lacks md4
    def rol(x, n): return ((x << n) | (x >> (32 - n))) & 0xffffffff
    msg = bytearray(data); bitlen = (len(msg) * 8) & 0xffffffffffffffff
    msg.append(0x80)
    while len(msg) % 64 != 56: msg.append(0)
    msg += bitlen.to_bytes(8, "little")
    A, B, C, D = 0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476
    for off in range(0, len(msg), 64):
        X = [int.from_bytes(msg[off+i*4:off+i*4+4], "little") for i in range(16)]
        a, b, c, d = A, B, C, D
        def F(x, y, z): return (x & y) | (~x & z)
        def G(x, y, z): return (x & y) | (x & z) | (y & z)
        def H(x, y, z): return x ^ y ^ z
        for i in range(16):
            k = i; s = [3, 7, 11, 19][i % 4]
            a = rol((a + F(b, c, d) + X[k]) & 0xffffffff, s); a, b, c, d = d, a, b, c
        for i in range(16):
            k = (i % 4) * 4 + i // 4; s = [3, 5, 9, 13][i % 4]
            a = rol((a + G(b, c, d) + X[k] + 0x5a827999) & 0xffffffff, s); a, b, c, d = d, a, b, c
        for i in range(16):
            k = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15][i]; s = [3, 9, 11, 15][i % 4]
            a = rol((a + H(b, c, d) + X[k] + 0x6ed9eba1) & 0xffffffff, s); a, b, c, d = d, a, b, c
        A = (A + a) & 0xffffffff; B = (B + b) & 0xffffffff; C = (C + c) & 0xffffffff; D = (D + d) & 0xffffffff
    return b"".join(x.to_bytes(4, "little") for x in (A, B, C, D))

def ntlm_hash(pw: str) -> str:
    data = pw.encode("utf-16le")
    try:
        return hashlib.new("md4", data).hexdigest()
    except Exception:
        return md4_pure(data).hex()

def digest(algo, s):
    if algo == "ntlm": return ntlm_hash(s)
    if algo == "sha512crypt":
        try:
            import crypt
            return crypt.crypt(s, "rounds=5000$saltsalt$")
        except Exception as e: raise RuntimeError("sha512crypt needs crypt module: " + str(e))
    if algo == "bcrypt":
        try:
            import bcrypt
            return bcrypt.hashpw(s.encode(), bcrypt.gensalt(rounds=4)).decode()
        except Exception as e: raise RuntimeError("bcrypt needs `pip install bcrypt`: " + str(e))
    return hashlib.new(algo, s.encode("utf-8")).hexdigest()

def auto_algo(h):
    h = h.strip()
    if h.startswith("$2a$") or h.startswith("$2b$") or h.startswith("$2y$"): return "bcrypt"
    if h.startswith("$6$"): return "sha512crypt"
    if h.count(".") == 2 and len(h) > 20: return "jwt"
    return {32: "md5", 40: "sha1", 56: "sha224", 64: "sha256", 96: "sha384", 128: "sha512"}.get(len(h), "")

def leet_variants(w):
    out = set()
    cur = w.lower()
    for ch, r in LEET.items():
        if ch in cur:
            out.add(cur.replace(ch, r)); out.add(cur.replace(ch, r).capitalize())
    out.add("".join(LEET.get(c, c) for c in cur))
    return out

def variants(word, rules):
    yield word
    if not rules: return
    bases = {word, word.capitalize(), word.upper(), word.lower()}
    bases |= leet_variants(word)
    seen = set()
    for base in bases:
        for suf in SUFFIX:
            for pre in PREFIX[:2]:
                v = pre + base + suf
                if v not in seen:
                    seen.add(v); yield v

def try_hashcat(hashfile, algo, wordlist, rules):
    mode = HASHCAT_MODES.get(algo)
    if mode is None or not shutil.which("hashcat"): return None
    pot = tempfile.NamedTemporaryFile(prefix="hc_", suffix=".pot", delete=False); pot.close()
    cmd = ["hashcat", "-m", str(mode), "-a", "0", hashfile, wordlist, "--potfile-path", pot.name, "--force", "--quiet", "--status"]
    if rules:
        rp = None
        for cand in ["/usr/share/hashcat/rules/best64.rule", "/opt/homebrew/share/hashcat/rules/best64.rule", r"C:\hashcat\rules\best64.rule"]:
            if os.path.exists(cand): rp = cand; break
        if rp: cmd += ["-r", rp]
    try:
        subprocess.run(cmd, capture_output=True, timeout=300)
        show = subprocess.run(["hashcat", "-m", str(mode), hashfile, "--potfile-path", pot.name, "--show", "--quiet"], capture_output=True, text=True, timeout=60)
        out = show.stdout.strip()
        if out and ":" in out: return {"found": True, "password": out.split(":", 1)[1].strip(), "engine": "hashcat"}
    except Exception:
        return None
    finally:
        try: os.unlink(pot.name)
        except Exception: pass
    return None

def try_john(hashfile, algo, wordlist, rules):
    fmt = JOHN_FORMATS.get(algo)
    if not fmt or not shutil.which("john"): return None
    try:
        cmd = ["john", f"--format={fmt}", f"--wordlist={wordlist}"]
        if rules: cmd.append("--rules")
        subprocess.run(cmd + [hashfile], capture_output=True, timeout=300)
        show = subprocess.run(["john", f"--format={fmt}", "--show", hashfile], capture_output=True, text=True, timeout=60)
        out = show.stdout.strip()
        if out and ":" in out: return {"found": True, "password": out.split(":", 1)[1].split(":", 1)[0], "engine": "john"}
    except Exception:
        return None
    return None

def crack_external(target, algo, wordlist, rules, engine):
    with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as hf:
        hf.write(target + "\n"); hashfile = hf.name
    wl = wordlist; wl_tmp = None
    if not wl:
        wf = tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8")
        wf.write("\n".join(BUILTIN) + "\n"); wf.close(); wl = wf.name; wl_tmp = wf.name
    try:
        res = try_hashcat(hashfile, algo, wl, rules) if engine in ("auto", "hashcat") else None
        if not res and engine in ("auto", "john"): res = try_john(hashfile, algo, wl, rules)
        if res: return {"hash": target, "algo": algo, **res, "tried": 0, "rules": bool(rules)}
        if engine in ("hashcat", "john"):
            return {"hash": target, "algo": algo, "found": False, "error": engine + " not found or failed", "engine": engine}
        return None
    finally:
        for f in (hashfile, wl_tmp):
            if f:
                try: os.unlink(f)
                except Exception: pass

def crack_python(target, algo, words, rules, wl_label):
    found = ""; tried = 0
    try:
        if algo == "bcrypt":
            import bcrypt  # verify each candidate
            hb = target.encode()
            for w in words:
                for v in variants(w, rules):
                    tried += 1
                    if bcrypt.checkpw(v.encode(), hb): found = v; break
                if found: break
        else:
            for w in words:
                for v in variants(w, rules):
                    tried += 1
                    h = digest(algo, v)
                    if algo == "sha512crypt":
                        h = h[:len(target)]
                    if h == target or h.startswith(target): found = v; break
                if found: break
    except Exception as e:
        return {"hash": target, "algo": algo, "found": False, "error": str(e), "engine": "python"}
    return {"hash": target, "algo": algo, "found": bool(found), "password": found, "tried": tried, "engine": "python", "rules": bool(rules), "wordlist": wl_label}

def parse_hash_lines(path, default_type):
    out = []
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        for raw in f:
            line = raw.strip()
            if not line or line.startswith("#"): continue
            left, sep, right = line.partition(":")
            if sep and left.strip().lower() in list(ALGOS) + ["auto", "jwt"]:
                t = left.strip().lower(); h = right.strip()
                out.append((h, "" if t == "auto" else t))
            else:
                out.append((line, default_type))
    return out

def main():
    ap = argparse.ArgumentParser(description="multi-algo hash cracker (pure Python + optional hashcat/john)")
    ap.add_argument("hash", nargs="?"); ap.add_argument("--hash-file", default="", help="每行一个 hash，可写 algo:hash 前缀；# 开头为注释")
    ap.add_argument("--type", default=""); ap.add_argument("--wordlist", default=""); ap.add_argument("--rules", action="store_true")
    ap.add_argument("--engine", default="auto", choices=["auto", "python", "hashcat", "john"]); ap.add_argument("--out", default="")
    ap.add_argument("--list-modes", action="store_true"); ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.list_modes:
        print(json.dumps({"algo": ALGOS, "hashcat": HASHCAT_MODES, "engine": {"hashcat": bool(shutil.which("hashcat")), "john": bool(shutil.which("john"))}}, indent=2)); return
    if a.selftest:
        assert ntlm_hash("password") == "8846f7eaee8fb117ad06bdd830b7586c"
        assert digest("ntlm", "password") == "8846f7eaee8fb117ad06bdd830b7586c"
        assert digest("md5", "admin") == hashlib.md5(b"admin").hexdigest()
        assert auto_algo("8846f7eaee8fb117ad06bdd830b7586c") == "md5"
        assert auto_algo("$6$rounds=5000$saltsalt$abc") == "sha512crypt"
        print(json.dumps({"ok": True, "ntlm_md4": "pass", "algo": ALGOS})); return
    targets = []
    default_type = (a.type or "").strip().lower()
    if default_type == "auto": default_type = ""
    if a.hash: targets.append((a.hash.strip(), default_type))
    if a.hash_file:
        if not os.path.exists(a.hash_file): raise SystemExit("hash file not found: " + a.hash_file)
        targets.extend(parse_hash_lines(a.hash_file, default_type))
    if not targets: raise SystemExit("hash required (or --hash-file / --list-modes / --selftest)")
    wordlist = a.wordlist
    if wordlist and not os.path.exists(wordlist): raise SystemExit("wordlist not found: " + wordlist)
    words = [w.rstrip("\r\n") for w in open(wordlist, "r", encoding="utf-8", errors="ignore") if w.strip()] if wordlist else BUILTIN
    wl_label = wordlist or "builtin:" + str(len(BUILTIN))
    results = []
    for raw_target, typ in targets:
        target = raw_target.strip().lower()
        algo = (typ or auto_algo(target)).lower()
        if not target: continue
        if algo not in ALGOS:
            results.append({"hash": target, "algo": algo, "found": False, "error": "unknown hash type; use --type " + "|".join(ALGOS)}); continue
        if algo == "jwt":
            results.append({"hash": target[:120], "algo": algo, "found": False, "error": "jwt HS256 用 jwt_tool/jwtadv；此脚本只处理口令/哈希"}); continue
        res = None
        if a.engine in ("auto", "hashcat", "john"):
            res = crack_external(target, algo, wordlist, a.rules, a.engine)
        if res is None:
            res = crack_python(target, algo, words, a.rules, wl_label)
        results.append(res)
    if a.hash_file:
        out = {"ok": all(r.get("found") for r in results) if results else False, "total": len(results), "cracked": sum(1 for r in results if r.get("found")), "results": results}
    else:
        out = results[0] if results else {"ok": False, "error": "no valid hash"}
    text = json.dumps(out, ensure_ascii=False, indent=2)
    if a.out:
        try:
            with open(a.out, "w", encoding="utf-8", newline="\n") as f: f.write(text + "\n")
        except Exception as e:
            print(json.dumps({"ok": False, "error": "write out failed: " + str(e)}, ensure_ascii=False)); sys.exit(2)
    print(text)
    found_all = all(r.get("found") for r in results) if results else False
    sys.exit(0 if found_all else 1)

if __name__ == "__main__":
    try: sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception: pass
    main()

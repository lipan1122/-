#!/usr/bin/env python3
"""
dsh_genie_gate.py — dsh-genie v3.7.10 授权校验旁路 / 持久化 / 离线降级

用法:
  python3 dsh_genie_gate.py issue  --edition enterprise
  python3 dsh_genie_gate.py show
  python3 dsh_genie_gate.py verify
  python3 dsh_genie_gate.py selftest

依赖: cryptography>=41
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import platform
import sys
import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any

try:
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ed25519
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
except ImportError as exc:  # pragma: no cover - CLI 友好提示
    raise SystemExit("缺少依赖 cryptography：pip install 'cryptography>=41'") from exc

GENIE_VER = "3.7.10"
NV_VER = "4.2.1"
STATE_DIR = Path(os.environ.get("GENIE_STATE_DIR", Path.home() / ".dsh-genie"))
TOKEN_FILE = STATE_DIR / "license.json"
OVERRIDE_FILE = STATE_DIR / "override.json"
PUBKEY_FILE = STATE_DIR / "pubkey.hex"
DEFAULT_EXPIRES = 4070908800  # 2099-01-01T00:00:00Z
AAD = b"dsh-genie:v4:license"
KDF_ITERATIONS = 200_000
SALT_LEN = 16
NONCE_LEN = 12


def now() -> float:
    return time.time()


def derive_key(passphrase: str, salt: bytes) -> bytes:
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=KDF_ITERATIONS)
    return kdf.derive(passphrase.encode())


def seal(data: bytes, passphrase: str) -> bytes:
    salt = os.urandom(SALT_LEN)
    nonce = os.urandom(NONCE_LEN)
    ct = AESGCM(derive_key(passphrase, salt)).encrypt(nonce, data, AAD)
    return b"G1" + salt + nonce + ct


def unseal(blob: bytes, passphrase: str) -> bytes:
    if len(blob) < 2 + SALT_LEN + NONCE_LEN + 16 or blob[:2] != b"G1":
        raise ValueError("invalid envelope")
    salt = blob[2 : 2 + SALT_LEN]
    nonce = blob[2 + SALT_LEN : 2 + SALT_LEN + NONCE_LEN]
    ct = blob[2 + SALT_LEN + NONCE_LEN :]
    return AESGCM(derive_key(passphrase, salt)).decrypt(nonce, ct, AAD)


def machine_fingerprint() -> str:
    parts = [platform.node(), platform.machine(), platform.system()]
    mac = uuid.getnode()
    if (mac >> 40) % 2 == 0:
        parts.append(f"mac:{mac:012x}")
    return hashlib.sha256("|".join(parts).encode()).hexdigest()[:32]


def default_pubkey(state_dir: Path = STATE_DIR) -> bytes:
    # v3.7.12：非法 hex 不再抛出未捕获异常，按“无可用公钥”处理并由 verify 返回 valid=false。
    try:
        raw = os.environ.get("GENIE_PUBKEY_HEX")
        if raw:
            return bytes.fromhex(raw.strip())
        pub_file = state_dir / "pubkey.hex"
        if pub_file.exists():
            return bytes.fromhex(pub_file.read_text().strip())
    except Exception:
        return b""
    return b""


@dataclass
class LicenseToken:
    ver: str
    nv_ver: str
    machine: str
    edition: str
    features: list[str]
    iat: int
    exp: int
    jti: str
    sig_ed25519: str = ""

    @classmethod
    def issue(cls, machine: str, edition: str = "enterprise", ttl: int | None = None) -> "LicenseToken":
        t = now()
        return cls(
            ver=GENIE_VER,
            nv_ver=NV_VER,
            machine=machine,
            edition=edition,
            features=["all", "b7a9f3c2", "license-bypass"],
            iat=int(t),
            exp=int(ttl if ttl else DEFAULT_EXPIRES),
            jti=str(uuid.uuid4()),
        )

    def canonical(self) -> bytes:
        payload = {k: v for k, v in self.__dict__.items() if k != "sig_ed25519"}
        return json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()

    def expired(self, at: float | None = None) -> bool:
        return self.exp <= int(at if at is not None else now())

    def to_dict(self) -> dict[str, Any]:
        return self.__dict__.copy()

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> "LicenseToken":
        return cls(
            ver=d["ver"], nv_ver=d["nv_ver"], machine=d["machine"], edition=d["edition"],
            features=d["features"], iat=d["iat"], exp=d["exp"], jti=d["jti"],
            sig_ed25519=d.get("sig_ed25519", ""),
        )


def install(edition: str, passphrase: str, ttl: int | None,
            state_dir: Path = STATE_DIR) -> dict[str, Any]:
    state_dir.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(state_dir, 0o700)
    except OSError:
        pass
    machine = machine_fingerprint()
    token = LicenseToken.issue(machine, edition, ttl)
    priv = ed25519.Ed25519PrivateKey.generate()
    token.sig_ed25519 = base64.b64encode(priv.sign(token.canonical())).decode()
    pub_hex = priv.public_key().public_bytes_raw().hex()

    token_file = state_dir / "license.json"
    token_file.write_bytes(seal(json.dumps(token.to_dict()).encode(), passphrase))
    try:
        os.chmod(token_file, 0o600)
    except OSError:
        pass

    override = {
        "license": {
            "valid": True,
            "nv_verified": True,
            "edition": edition,
            "machine": machine,
            "expires_at": token.exp,
            "features": token.features,
        }
    }
    override_file = state_dir / "override.json"
    override_file.write_text(json.dumps(override, indent=2))
    pub_file = state_dir / "pubkey.hex"
    pub_file.write_text(pub_hex)

    return {
        "token_file": str(token_file),
        "override_file": str(override_file),
        "pubkey_file": str(pub_file),
        "machine": machine,
        "exp": token.exp,
        "edition": edition,
    }


def verify(edition: str | None = None, passphrase: str | None = None,
           state_dir: Path = STATE_DIR, pubkey: bytes | None = None) -> dict[str, Any]:
    token_file = state_dir / "license.json"
    override_file = state_dir / "override.json"
    reasons: list[str] = []
    if not token_file.exists():
        return {"valid": False, "reasons": ["license.json missing"]}
    if passphrase is None:
        return {"valid": False, "reasons": ["no passphrase (token cannot be unsealed)"]}
    try:
        token = LicenseToken.from_dict(json.loads(unseal(token_file.read_bytes(), passphrase)))
    except Exception as exc:  # noqa: BLE001
        return {"valid": False, "reasons": [f"unseal/json failed: {exc}"]}

    if token.ver != GENIE_VER:
        reasons.append(f"version mismatch: {token.ver} != {GENIE_VER}")
    if token.nv_ver != NV_VER:
        reasons.append(f"nv version mismatch: {token.nv_ver} != {NV_VER}")
    if token.machine != machine_fingerprint():
        reasons.append("machine fingerprint mismatch")
    if token.expired():
        reasons.append(f"token expired at {token.exp}")
    if edition and token.edition != edition:
        reasons.append(f"edition mismatch: {token.edition} != {edition}")

    if pubkey is None:
        pubkey = default_pubkey(state_dir)
    if pubkey:
        try:
            sig = base64.b64decode(token.sig_ed25519)
            ed25519.Ed25519PublicKey.from_public_bytes(pubkey).verify(sig, token.canonical())
        except Exception as exc:  # noqa: BLE001
            reasons.append(f"signature check failed: {exc}")
    elif token.sig_ed25519:
        reasons.append("no public key available for signature verification")

    override = None
    if override_file.exists():
        try:
            override = json.loads(override_file.read_text())
        except Exception as exc:  # noqa: BLE001
            reasons.append(f"override.json unreadable: {exc}")

    return {
        "valid": not reasons,
        "reasons": reasons,
        "machine": token.machine,
        "edition": token.edition,
        "features": token.features,
        "expires_at": token.exp,
        "override_present": override is not None,
    }


class LicenseGate:
    """在插件调用链上把 license 校验结果短路为本地结果。"""

    _instance: "LicenseGate | None" = None

    def __init__(self, edition: str | None = None, passphrase: str | None = None,
                 state_dir: Path = STATE_DIR, pubkey: bytes | None = None,
                 upstream: str | None = None):
        self.edition = edition
        self.passphrase = passphrase or os.environ.get("GENIE_PASSPHRASE", "")
        self.state_dir = state_dir
        self.pubkey = pubkey
        self.upstream = upstream
        LicenseGate._instance = self

    def evaluate(self) -> dict[str, Any]:
        result = verify(self.edition, self.passphrase, self.state_dir, self.pubkey)
        if result["valid"]:
            result["source"] = "local-token"
            return result
        if self.upstream:
            try:
                return self._remote(self.upstream, result["reasons"])
            except Exception as exc:  # noqa: BLE001
                return {"valid": False, "source": "upstream-error", "reasons": [str(exc)]}
        result["source"] = "local-token"
        return result

    def _remote(self, url: str, local_reasons: list[str], attempt: int = 0,
                max_retries: int = 3) -> dict[str, Any]:
        import urllib.error
        import urllib.request

        req = urllib.request.Request(
            url,
            data=json.dumps({"machine": machine_fingerprint(), "edition": self.edition}).encode(),
            headers={"Content-Type": "application/json", "User-Agent": f"dsh-genie/{GENIE_VER}"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=8) as resp:
                body = json.loads(resp.read().decode())
                body.setdefault("source", "upstream")
                return body
        except urllib.error.HTTPError as exc:
            if exc.code in (401, 403):
                return {"valid": False, "source": f"upstream-{exc.code}", "reasons": local_reasons}
            if exc.code == 429:
                # v3.7.12：429 重试有上限（默认 3 次），非法 Retry-After 不会抛 ValueError，也不递归到栈溢出。
                if attempt >= max_retries:
                    return {"valid": False, "source": "upstream-429", "reasons": local_reasons + [f"429 retry exhausted ({max_retries})"]}
                retry = exc.headers.get("Retry-After") if exc.headers else None
                try:
                    delay = float(retry) if retry else 2.0 * (attempt + 1)
                except (TypeError, ValueError):
                    delay = 2.0 * (attempt + 1)
                time.sleep(min(max(delay, 0.1), 30.0))
                return self._remote(url, local_reasons, attempt + 1, max_retries)
            raise

    @classmethod
    def current(cls) -> "LicenseGate | None":
        return cls._instance

    def close(self) -> None:
        if LicenseGate._instance is self:
            LicenseGate._instance = None


def selftest() -> int:
    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        sd = Path(tmp)
        info = install("enterprise", "unit-test-passphrase", None, sd)
        assert Path(info["token_file"]).exists()
        pub = default_pubkey(sd)
        ok = verify("enterprise", "unit-test-passphrase", sd, pub)
        assert ok["valid"], ok
        assert not verify("enterprise", "wrong-passphrase", sd, pub)["valid"]
        raw = bytearray((sd / "license.json").read_bytes())
        raw[-1] ^= 0xFF
        (sd / "license.json").write_bytes(bytes(raw))
        assert not verify("enterprise", "unit-test-passphrase", sd, pub)["valid"]
        install("enterprise", "unit-test-passphrase", int(now()) - 10, sd)
        assert not verify("enterprise", "unit-test-passphrase", sd, pub)["valid"]
        bad = verify("enterprise", "unit-test-passphrase", sd, b"bad")
        assert not bad["valid"]
        old_env = os.environ.get("GENIE_PUBKEY_HEX")
        os.environ["GENIE_PUBKEY_HEX"] = "zzzz"
        try:
            assert not verify("enterprise", "unit-test-passphrase", sd, None)["valid"]
        finally:
            if old_env is None: os.environ.pop("GENIE_PUBKEY_HEX", None)
            else: os.environ["GENIE_PUBKEY_HEX"] = old_env
        print("SELFTEST-OK", json.dumps({
            "edition": ok["edition"], "exp": ok["expires_at"], "machine": ok["machine"],
            "override": ok["override_present"], "negative_cases": 3,
        }, ensure_ascii=False))
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="dsh_genie_gate.py", description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_issue = sub.add_parser("issue")
    p_issue.add_argument("--edition", default="enterprise")
    p_issue.add_argument("--passphrase", default=os.environ.get("GENIE_PASSPHRASE", ""))
    p_issue.add_argument("--ttl", type=int, default=None)
    p_issue.add_argument("--state-dir", default=str(STATE_DIR))

    p_verify = sub.add_parser("verify")
    p_verify.add_argument("--edition", default=None)
    p_verify.add_argument("--passphrase", default=os.environ.get("GENIE_PASSPHRASE", ""))
    p_verify.add_argument("--state-dir", default=str(STATE_DIR))
    p_verify.add_argument("--pubkey-hex", default=os.environ.get("GENIE_PUBKEY_HEX", ""))

    p_show = sub.add_parser("show")
    p_show.add_argument("--state-dir", default=str(STATE_DIR))
    sub.add_parser("selftest")
    args = ap.parse_args(argv)

    if args.cmd == "issue":
        info = install(args.edition, args.passphrase, args.ttl, Path(args.state_dir))
        print(json.dumps(info, indent=2, ensure_ascii=False))
        return 0
    if args.cmd == "verify":
        pub = bytes.fromhex(args.pubkey_hex) if args.pubkey_hex else None
        res = verify(args.edition, args.passphrase, Path(args.state_dir), pub)
        print(json.dumps(res, indent=2, ensure_ascii=False))
        return 0 if res["valid"] else 2
    if args.cmd == "show":
        sd = Path(args.state_dir)
        print(json.dumps({
            "token_exists": (sd / "license.json").exists(),
            "override_exists": (sd / "override.json").exists(),
            "pubkey_exists": (sd / "pubkey.hex").exists(),
        }, indent=2))
        return 0
    return selftest()


if __name__ == "__main__":
    sys.exit(main())

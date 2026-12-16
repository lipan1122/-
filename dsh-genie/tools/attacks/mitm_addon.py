#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""mitm_addon.py — mitmproxy 插件：将请求/响应写入 JSONL（用法：mitmdump -s mitm_addon.py --set out=req.jsonl）"""
import time

try:
    from mitmproxy import ctx  # noqa: F401
except Exception:  # allow import without mitmproxy for syntax checks
    ctx = None


class GenieLogger:
    def __init__(self):
        self.out = "mitm-requests.jsonl"

    def load(self, loader):
        loader.add_option("out", str, "mitm-requests.jsonl", "JSONL output path")

    def configure(self, updates):
        if ctx and "out" in updates:
            self.out = ctx.options.out

    def _write(self, obj):
        try:
            import json
            with open(self.out, "a", encoding="utf-8") as f:
                f.write(json.dumps(obj, ensure_ascii=False) + "\n")
        except Exception:
            pass

    def request(self, flow):
        try:
            self._write({
                "ts": time.time(), "type": "request", "method": flow.request.method,
                "url": flow.request.pretty_url,
                "headers": dict(flow.request.headers),
                "body": flow.request.get_text(strict=False)[:4000],
            })
        except Exception:
            pass

    def response(self, flow):
        try:
            self._write({
                "ts": time.time(), "type": "response", "status": flow.response.status_code,
                "url": flow.request.pretty_url,
                "headers": dict(flow.response.headers),
                "body": flow.response.get_text(strict=False)[:4000],
            })
        except Exception:
            pass


addons = [GenieLogger()]

if __name__ == "__main__":
    print("mitmproxy addon — run: mitmdump -s tools/attacks/mitm_addon.py --set out=mitm-requests.jsonl")

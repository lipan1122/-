#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""captcha_ocr.py — 验证码识别（ddddocr，可选依赖）：对图片或 base64 做 OCR"""
import argparse
import base64
import json
import os
import sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--image", default="", help="图片路径")
    ap.add_argument("--base64", default="", help="base64 图片字符串")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    data = b""
    if a.image:
        if not os.path.isfile(a.image):
            raise SystemExit("image not found: " + a.image)
        data = open(a.image, "rb").read()
    elif a.base64:
        data = base64.b64decode(a.base64.split(",")[-1])
    else:
        raise SystemExit("need --image or --base64")
    try:
        import ddddocr
    except ImportError:
        out = {"ok": False, "error": "ddddocr not installed", "install": "pip install ddddocr (或 python -m pip install ddddocr)"}
        print(json.dumps(out, ensure_ascii=False, indent=2) if a.json else "OCR-MISSING: pip install ddddocr")
        sys.exit(0)
    ocr = ddddocr.DdddOcr(show_ad=False)
    text = ocr.classification(data)
    out = {"ok": True, "text": text, "bytes": len(data)}
    if a.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
    else:
        print("OCR-RESULT text=" + str(text))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

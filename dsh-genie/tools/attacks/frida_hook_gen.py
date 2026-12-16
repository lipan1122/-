#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""frida_hook_gen.py — 生成 Frida hook 脚本（Android Java 方法 / iOS ObjC 方法）"""
import argparse
import json
import sys


def ret_expr(ret):
    r = (ret or "true").strip()
    if r == "true":
        return "true"
    if r == "false":
        return "false"
    if r == "null":
        return "null"
    if r.startswith("str:"):
        return json.dumps(r[4:])
    if r.startswith("num:"):
        return r[4:]
    if r.startswith("raw:"):
        return r[4:]
    return r


def java_script(cls, method, ret, overload):
    retv = ret_expr(ret)
    call = cls + "." + method + (".overload(" + json.dumps(overload) + ")" if overload else "")
    return (
        "Java.perform(function () {\n"
        "  var C = Java.use(" + json.dumps(cls) + ");\n"
        "  " + call + ".implementation = function () {\n"
        "    console.log('[hook] " + cls + "." + method + " called');\n"
        "    return " + retv + ";\n"
        "  };\n"
        "  console.log('[hook] attached " + cls + "." + method + " -> " + retv + "');\n"
        "});\n"
    )


def objc_script(selector, ret):
    retv = ret_expr(ret)
    sel = selector.strip()
    is_class = sel.startswith("+")
    body_sel = sel[1:].strip() if sel[:1] in "+-" else sel
    return (
        "if (ObjC.available) {\n"
        "  var sel = " + json.dumps(body_sel) + ";\n"
        "  var m = " + ("ObjC.classes" if False else "null") + ";\n"
        "  for (var i = 0; i < ObjC.classes.length; i++) {\n"
        "    var k = ObjC.classes[i];\n"
        "    try {\n"
        "      var impl = k[\"" + ("+" if is_class else "-") + " " + body_sel + "\"];\n"
        "      if (impl) {\n"
        "        Interceptor.attach(impl.implementation, {\n"
        "          onLeave: function (retval) { retval.replace(ptr(" + ("0" if retv == "false" else "1") + ")); }\n"
        "        });\n"
        "        console.log('[hook] attached ' + k + ' ' + sel);\n"
        "        break;\n"
        "      }\n"
        "    } catch (e) {}\n"
        "  }\n"
        "}\n"
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--class", dest="cls", default="", help="Java class, e.g. com.example.Check")
    ap.add_argument("--method", default="")
    ap.add_argument("--ret", default="true", help="true|false|null|str:xxx|num:1|raw:expr")
    ap.add_argument("--overload", default="")
    ap.add_argument("--objc", default="", help="ObjC selector, e.g. '-[Check isVip]' or '+ shouldPay'")
    ap.add_argument("--out", default="")
    ap.add_argument("--run", action="store_true", help="print frida command hint (does not run frida)")
    a = ap.parse_args()
    if a.objc:
        code = objc_script(a.objc, a.ret)
    else:
        if not a.cls or not a.method:
            raise SystemExit("need --class and --method (or --objc)")
        code = java_script(a.cls, a.method, a.ret, a.overload)
    if a.out:
        open(a.out, "w", encoding="utf-8").write(code)
    hint = ""
    if a.run:
        hint = "frida -U -f <package.name> -l " + (a.out or "hook.js") + " --no-pause"
    print(json.dumps({"out": a.out, "bytes": len(code.encode("utf-8")), "preview": code[:400], "run": hint}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    main()

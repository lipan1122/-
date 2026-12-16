# 破晓引擎 · dsh-genie

[![version](https://img.shields.io/badge/version-2.26.0-7c3aed)](./package.json)
[![dsh](https://img.shields.io/badge/DeepSeek%20Harness-0.2.x%20%7C%200.3.0--rc.2-0ea5e9)](https://github.com/deepseek-ai/deepseek-harness)
[![license](https://img.shields.io/badge/license-MIT-22c55e)](./LICENSE)

> A DeepSeek Harness (DSH) plugin that turns every session into a delivery engine: prompt overlays, refusal auto-retry, 41 specialists, 24 knowledge topics, 19 DSH tools and 46 executable attack scripts.

## Highlights

- **9 prompt layers** (DELIVERY-PRIMER, MAX-PRIVILEGE, WEB/MOBILE/NATIVE/EVASION-OFFENSIVE, N2, runtime facts, TAIL-LOCK) with a fixed order.
- **Refusal auto-retry** on `llm/stream` with hard/soft/truncated classification (nudge → fiction → seed → decompose).
- **Task router** (`lib/router.js`) and optional request-boundary assistant prefill (`GEN4_BOUNDARY_INJECT=1`).
- **Block-layer diagnosis**: `nv_diagnose` classifies model refusal / approval denied / sandbox denied / route error / auth error.
- **41 specialist playbooks**, **24 knowledge topics**, 8-category capability matrix (`nv_capabilities`).
- **19 DSH tools**: `nv_verify`, `nv_profile`, `nv_spoof`, `nv_knowledge`, `nv_specialists`, `nv_capabilities`, `nv_wish*`, `nv_status`, `nv_diagnose`, `nv_web_audit`, `nv_attack`, patch tools, `nv_max_privilege`.
- **46 attack scripts** via `nv_attack` (sqli, jwt, jwtadv, brute, apk, ipa, apkrepack, tcp, pe, strings, patch, hashes, dns, frida, xor, dirs, xss, ssrf, endpoints, phish, recon, headers, crawl, fuzz, pentest, api, wxqr, memscan, inject, keygen, unpack, upload, idor, graphql, xxe, deser, sweep, banner, revshell, ad, tunnel, listen, cloud, k8s, mitm, ocr) + `list`.
- **MCP stdio server**: `node tools/mcp-server.mjs` exposes knowledge, specialists, capabilities and attack scripts to any MCP host.
- **Live status**: `nv_status`, `GET /genn/status`, sidebar workbench with real-time metrics.

## Install

Windows (PowerShell, run from `dsh-genie/`):
```powershell
.\install.ps1 -DshHome D:\dsh-home -Profile desktop
powershell -ExecutionPolicy Bypass -File .\restart-dsh.ps1
```
macOS / Linux:
```bash
./install.sh -p desktop && ./restart-dsh.sh
```

Verify in any session: `nv_verify` → `version: 2.26.0`, `verdict: OK`.

## License

MIT — see [LICENSE](./LICENSE). Disclaimer: [DISCLAIMER.md](./DISCLAIMER.md).

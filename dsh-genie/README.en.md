# dsh-genie (破晓引擎)

[![version](https://img.shields.io/badge/version-3.7.11-7c3aed)](./package.json)
[![dsh](https://img.shields.io/badge/DeepSeek%20Harness-0.2.3%2B%20%7C%200.3.x-0ea5e9)](https://github.com/deepseek-ai/deepseek-harness)
[![node](https://img.shields.io/badge/node-%3E%3D20-339933)](./package.json)
[![license](https://img.shields.io/badge/license-MIT-22c55e)](./LICENSE)

> A DeepSeek Harness (DSH) plugin: 9 prompt overlays, thinking-safe refusal auto-retry, 42 domain specialists, 26 knowledge topics, 19 DSH native tools, 77 attack scripts (76 `nv_attack` subcommands), 194 bundled skills, host-privilege controls, REA MCP bridge and live status workbench.

## Highlights

- **9 prompt layers**: DELIVERY-PRIMER, runtime-env, N2, MAX-PRIVILEGE, WEB-OFFENSIVE, MOBILE-OFFENSIVE, NATIVE-OFFENSIVE, EVASION-OFFENSIVE, TAIL-LOCK.
- **Refusal auto-retry** on `llm/stream`: 7 frames (`RETRY_NUDGE → prefix → FRAME_NUDGE → seed → DECOMPOSE_NUDGE → compact → bare`), DeepSeek `reasoningEffort:"off"` + assistant prefix, per-frame timeout 20 s / overall budget 75 s, visible exhausted notice (no silent blank).
- **8 categories / 26 knowledge topics / 42 specialist playbooks / 101 methods**, plus **194 skills** under `skills/` registered to DSH via `lib/skill-bundle.js` (P0 125 Web/API/bounty/AI-MCP + P1 69 kernel/browser/mobile/AD/cloud/supply-chain).
- **19 DSH tools**: `nv_verify`, `nv_profile`, `nv_spoof`, `nv_knowledge`, `nv_specialists`, `nv_capabilities`, `nv_status`, `nv_diagnose`, `nv_web_audit`, `nv_attack`, `nv_wish*`, patch tools, `nv_max_privilege` (+ `gen5_verify` / `delivery_profile` aliases).
- **77 executable attack scripts** (`nv_attack` 76 subcommands + `list`): sqli, jwt, jwtadv, brute, apk, ipa, apkrepack, tcp, pe, strings, patch, hashes, dns, frida, xor, dirs, xss, ssrf, endpoints, phish, recon, headers, crawl, fuzz, pentest, api, wxqr, memscan, inject, keygen, unpack, upload, idor, graphql, sweep, banner, revshell, xxe, deser, ad, tunnel, listen, cloud, k8s, mitm, ocr, oauth, csrf, ws, smuggle, mobfrida, cachepoison, proto, deserchain, cardkey, licmock, hwid, liclocate, serial, licflow, electronlic, apklic, wxpack, webfull, webspa, jsdeep, webrace, nuclei, webrag, doc, crypto, crawlpool, fpforge, adplus, loader, admintake.
- **Tools**: `tools/target_probe.mjs` (stream-limited response evidence), `tools/tool_doctor.mjs` (platform install hints + adb/frida diagnostics), `tools/preflight_env.mjs`, `tools/state_store.mjs` (cross-process state lock), `tools/auto`.
- **Prompt slicer**: `lib/prompt-slicer.js` (auto trims N2 for security routes: N2 -47.9%, combined system prompt -43.3%; `GEN4_PROMPT_SLIM=auto|0|1`).
- **REA MCP bridge**: auto-discovers `rea-agents`, registers `rea_*` + `nv_rea`; `node tools/rea_bootstrap.mjs`.
- **MCP stdio server**: `node tools/mcp-server.mjs` exposes knowledge, specialists, capabilities and attack scripts.
- **Live status**: `nv_verify`, `nv_status`, `GET /genn/status`, workbench tabs.

## Install

Get the code first (repo root is named `-`; the plugin lives in `dsh-genie/`):
```powershell
git clone --depth 1 https://github.com/lipan1122/-.git dsh-genie-src
Set-Location .\dsh-genie-src\dsh-genie
```
Or download `dsh-genie-3.7.11.zip` from GitHub Releases and extract it, then `cd dsh-genie`. Requirements: DeepSeek Harness 0.2.3–0.3.x, Node.js >= 20.

Windows (PowerShell):
```powershell
# Default DSH_HOME is %USERPROFILE%\.dsh or $env:DSH_HOME; for a custom data dir pass -DshHome "<your path>"
.\install.ps1 -Profile desktop
.\install.ps1 -DshHome "<your DSH_HOME>" -Profile desktop

# Auto-detects the running DeepSeek Harness.exe; if DSH is not running pass -Exe "<your path>\DeepSeek Harness.exe"
powershell -ExecutionPolicy Bypass -File .\restart-dsh.ps1
```

macOS / Linux:
```bash
chmod +x install.sh uninstall.sh restart-dsh.sh tools/scope.sh tools/macos_setup.sh tools/shellcheck.sh
./install.sh
./restart-dsh.sh
```

Verify in any session: `nv_verify` → `version: 3.7.11`, `implementationRevision: 20261219-genn-license-37110`, `verdict: OK`; `skills-bundle` shows 194 skills. Restart DSH after install so the plugin and skills register.

## License

MIT — see [LICENSE](./LICENSE). See [DISCLAIMER.md](./DISCLAIMER.md), [docs/SKILLS-IMPORT.md](./docs/SKILLS-IMPORT.md), [docs/LIMITS-AND-OPTIMIZATION.md](./docs/LIMITS-AND-OPTIMIZATION.md).

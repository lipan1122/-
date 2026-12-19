# dsh-genie curated skills (v3.5.1)

来源：从 `生蚝破甲3.zip` 内嵌 `skills-pack.zip`（2306 个技能）中筛选导入，共 **194** 个技能目录（P0 125 + P1 69）。

## P0（125，v3.5.0 导入）
- Web/API `hunt-*` 77 个
- `hack-skills-*` 23 个
- 赏金与代码审计 5 个：`bug-bounty`、`bug-bounty-methodology`、`bugcrowd-reporting`、`a1-copilot`、`a2-cloudflare`
- `agentic-bug-hunter*` 4 个
- AI/LLM/MCP 安全 18 个

## P1（69，v3.5.1 导入）
- 浏览器/内核/桌面/二进制 18 个：`browser-exploitation-v8`、`browser-extension-reverse`、`windows-kernel`、`kernel-exploitation`、`macos-process-injection`、`macos-reverse`、`macos-security-bypass`、`binary-diff`、`binary-static-analysis`、`binary-protection-bypass`、`offensive-windows-boundaries`、`offensive-windows-mitigations`、`offensive-windows-privesc`、`offensive-linux-privesc`、`offensive-mitigations`、`offensive-shellcode`、`offensive-edr-evasion`、`offensive-anti-forensics`
- 漏洞研发/模糊测试 9 个：`exploit-development`、`offensive-exploit-development`、`offensive-basic-exploitation`、`offensive-fuzzing`、`offensive-fuzzing-course`、`aflpp`、`address-sanitizer`、`fuzzing-dictionary`、`fuzzing-obstacles`
- 移动/固件/硬件 12 个：`android-memory-analysis`、`android-pentesting-tricks`、`apk-redteam-pipeline`、`apk-reverse`、`ios-pentesting-tricks`、`ios-dynamic-objc-patch`、`firmware-pentest`、`hardware-security`、`game-hacking`、`offensive-mobile`、`offensive-iot`、`17-mobile-security`
- AD/云/K8s/身份 16 个：`active-directory-kerberos-attacks`、`active-directory-certificate-services`、`active-directory-acl-abuse`、`abusing-dpapi-for-credential-access`、`abusing-shadow-credentials-for-privesc`、`relaying-ntlm-for-adcs-esc8`、`exploiting-adcs-with-certipy`、`mapping-attack-paths-with-bloodhound-ce`、`auditing-kubernetes-cluster-rbac`、`detecting-privilege-escalation-in-kubernetes-pods`、`offensive-cloud`、`offensive-active-directory`、`offensive-k8s-attacks`、`offensive-container-escape`、`saml-sso-assertion-attacks`、`oauth-oidc-misconfiguration`
- 供应链/CI-CD 14 个：`detecting-supply-chain-attacks-in-ci-cd`、`github-actions-cache-poisoning`、`github-actions-script-injection`、`offensive-supply-chain`、`offensive-dependency-confusion`、`semgrep-rule-creator`、`semgrep`、`semgrep-rule-variant-creator`、`sarif-parsing`、`implementing-semgrep-for-custom-sast-rules`、`integrating-sast-into-github-actions-pipeline`、`implementing-secrets-scanning-in-ci-cd`、`offensive-cicd-pipeline`、`offensive-cicd-secrets`

## 约定
- 目录名与每个 `SKILL.md` 的 `name` 均为 DSH 要求的 kebab-case；frontmatter 仅保留 `name` + 单行 `description`，正文、references/scripts/LICENSE 原样保留。
- 注册：`lib/skill-bundle.js` 在插件启动时调用 `ctx.skills.register(...)`；不新增 DSH 原生工具数（仍为 19）。
- 原始技能包为第三方聚合包；外层安装器/EXE 未执行、未导入。

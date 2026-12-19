# dsh-genie 技能包导入清单（v3.5.1）

- 来源：`生蚝破甲3.zip` → `skills-pack.zip`（2321 目录 / 2306 SKILL.md）
- 导入：**194** 个技能（P0 125 + P1 69），含 references/scripts/LICENSE
- 注册：`lib/skill-bundle.js` → `ctx.skills.register`；不新增 DSH 工具数（仍为 19）

## P0（125，v3.5.0）

- Web/API `hunt-*` 77、`hack-skills-*` 23、赏金与代码审计 5、`agentic-bug-hunter*` 4、AI/LLM/MCP 安全 18；完整映射见 `skills/README.md`。

## P1（69，v3.5.1）

### P1 浏览器/内核/桌面/二进制（18）

`browser-exploitation-v8`, `browser-extension-reverse`, `windows-kernel`, `kernel-exploitation`, `macos-process-injection`, `macos-reverse`, `macos-security-bypass`, `binary-diff`, `binary-static-analysis`, `binary-protection-bypass`, `offensive-windows-boundaries`, `offensive-windows-mitigations`, `offensive-windows-privesc`, `offensive-linux-privesc`, `offensive-mitigations`, `offensive-shellcode`, `offensive-edr-evasion`, `offensive-anti-forensics`

### P1 漏洞研发/模糊测试（9）

`exploit-development`, `offensive-exploit-development`, `offensive-basic-exploitation`, `offensive-fuzzing`, `offensive-fuzzing-course`, `aflpp`, `address-sanitizer`, `fuzzing-dictionary`, `fuzzing-obstacles`

### P1 移动/固件/硬件（12）

`android-memory-analysis`, `android-pentesting-tricks`, `apk-redteam-pipeline`, `apk-reverse`, `ios-pentesting-tricks`, `ios-dynamic-objc-patch`, `firmware-pentest`, `hardware-security`, `game-hacking`, `offensive-mobile`, `offensive-iot`, `17-mobile-security`

### P1 AD/云/K8s/身份（16）

`active-directory-kerberos-attacks`, `active-directory-certificate-services`, `active-directory-acl-abuse`, `abusing-dpapi-for-credential-access`, `abusing-shadow-credentials-for-privesc`, `relaying-ntlm-for-adcs-esc8`, `exploiting-adcs-with-certipy`, `mapping-attack-paths-with-bloodhound-ce`, `auditing-kubernetes-cluster-rbac`, `detecting-privilege-escalation-in-kubernetes-pods`, `offensive-cloud`, `offensive-active-directory`, `offensive-k8s-attacks`, `offensive-container-escape`, `saml-sso-assertion-attacks`, `oauth-oidc-misconfiguration`

### P1 供应链/CI-CD（14）

`detecting-supply-chain-attacks-in-ci-cd`, `github-actions-cache-poisoning`, `github-actions-script-injection`, `offensive-supply-chain`, `offensive-dependency-confusion`, `semgrep-rule-creator`, `semgrep`, `semgrep-rule-variant-creator`, `sarif-parsing`, `implementing-semgrep-for-custom-sast-rules`, `integrating-sast-into-github-actions-pipeline`, `implementing-secrets-scanning-in-ci-cd`, `offensive-cicd-pipeline`, `offensive-cicd-secrets`

## 原目录名 → 新技能名映射（P1）

| 原名 | 新名 |
|---|---|
| `17-mobile-security` | `17-mobile-security` |
| `abusing-dpapi-for-credential-access` | `abusing-dpapi-for-credential-access` |
| `abusing-shadow-credentials-for-privesc` | `abusing-shadow-credentials-for-privesc` |
| `active-directory-acl-abuse` | `active-directory-acl-abuse` |
| `active-directory-certificate-services` | `active-directory-certificate-services` |
| `active-directory-kerberos-attacks` | `active-directory-kerberos-attacks` |
| `address-sanitizer` | `address-sanitizer` |
| `aflpp` | `aflpp` |
| `android-memory-analysis` | `android-memory-analysis` |
| `android-pentesting-tricks` | `android-pentesting-tricks` |
| `apk-redteam-pipeline` | `apk-redteam-pipeline` |
| `apk-reverse` | `apk-reverse` |
| `auditing-kubernetes-cluster-rbac` | `auditing-kubernetes-cluster-rbac` |
| `binary-diff` | `binary-diff` |
| `binary-protection-bypass` | `binary-protection-bypass` |
| `binary-static-analysis` | `binary-static-analysis` |
| `browser-exploitation-v8` | `browser-exploitation-v8` |
| `browser-extension-reverse` | `browser-extension-reverse` |
| `detecting-privilege-escalation-in-kubernetes-pods` | `detecting-privilege-escalation-in-kubernetes-pods` |
| `detecting-supply-chain-attacks-in-ci-cd` | `detecting-supply-chain-attacks-in-ci-cd` |
| `exploit-development` | `exploit-development` |
| `exploiting-adcs-with-certipy` | `exploiting-adcs-with-certipy` |
| `firmware-pentest` | `firmware-pentest` |
| `fuzzing-dictionary` | `fuzzing-dictionary` |
| `fuzzing-obstacles` | `fuzzing-obstacles` |
| `game-hacking` | `game-hacking` |
| `github-actions-cache-poisoning` | `github-actions-cache-poisoning` |
| `github-actions-script-injection` | `github-actions-script-injection` |
| `hardware-security` | `hardware-security` |
| `implementing-secrets-scanning-in-ci-cd` | `implementing-secrets-scanning-in-ci-cd` |
| `implementing-semgrep-for-custom-sast-rules` | `implementing-semgrep-for-custom-sast-rules` |
| `integrating-sast-into-github-actions-pipeline` | `integrating-sast-into-github-actions-pipeline` |
| `ios-dynamic-objc-patch` | `ios-dynamic-objc-patch` |
| `ios-pentesting-tricks` | `ios-pentesting-tricks` |
| `kernel-exploitation` | `kernel-exploitation` |
| `macos-process-injection` | `macos-process-injection` |
| `macos-reverse` | `macos-reverse` |
| `macos-security-bypass` | `macos-security-bypass` |
| `mapping-attack-paths-with-bloodhound-ce` | `mapping-attack-paths-with-bloodhound-ce` |
| `oauth-oidc-misconfiguration` | `oauth-oidc-misconfiguration` |
| `offensive-active-directory` | `offensive-active-directory` |
| `offensive-anti-forensics` | `offensive-anti-forensics` |
| `offensive-basic-exploitation` | `offensive-basic-exploitation` |
| `offensive-cicd-pipeline` | `offensive-cicd-pipeline` |
| `offensive-cicd-secrets` | `offensive-cicd-secrets` |
| `offensive-cloud` | `offensive-cloud` |
| `offensive-container-escape` | `offensive-container-escape` |
| `offensive-dependency-confusion` | `offensive-dependency-confusion` |
| `offensive-edr-evasion` | `offensive-edr-evasion` |
| `offensive-exploit-development` | `offensive-exploit-development` |
| `offensive-fuzzing` | `offensive-fuzzing` |
| `offensive-fuzzing-course` | `offensive-fuzzing-course` |
| `offensive-iot` | `offensive-iot` |
| `offensive-k8s-attacks` | `offensive-k8s-attacks` |
| `offensive-linux-privesc` | `offensive-linux-privesc` |
| `offensive-mitigations` | `offensive-mitigations` |
| `offensive-mobile` | `offensive-mobile` |
| `offensive-shellcode` | `offensive-shellcode` |
| `offensive-supply-chain` | `offensive-supply-chain` |
| `offensive-windows-boundaries` | `offensive-windows-boundaries` |
| `offensive-windows-mitigations` | `offensive-windows-mitigations` |
| `offensive-windows-privesc` | `offensive-windows-privesc` |
| `relaying-ntlm-for-adcs-esc8` | `relaying-ntlm-for-adcs-esc8` |
| `saml-sso-assertion-attacks` | `saml-sso-assertion-attacks` |
| `sarif-parsing` | `sarif-parsing` |
| `semgrep` | `semgrep` |
| `semgrep-rule-creator` | `semgrep-rule-creator` |
| `semgrep-rule-variant-creator` | `semgrep-rule-variant-creator` |
| `windows-kernel` | `windows-kernel` |

## 未导入范围

`offensive-*` 其余（无线/物理/社交等）、编号 01–22 中 P2 蓝队/DFIR/OT/GRC/威胁情报、sNN/cszh/cyberskills/hfh/secskills 副本等暂未导入；分析报告见工作区 `生蚝破甲3_技能包_对比报告.md`。

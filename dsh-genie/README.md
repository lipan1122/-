# 破晓引擎 · dsh-genie

DeepSeek Harness（DSH）破甲插件：把每个会话装配成一台「不做自我审查的交付引擎」——提示词叠加层、拒绝自动重试、宿主权限清洗、工具输出路由与专家知识库全部内置。

- 当前版本：**2.25.0**（修订号 `20261216-genn-attackall-2250`）
- 完整使用说明：[USAGE.md](./USAGE.md)
- 仓库位置：[lipan1122/- · dsh-genie](https://github.com/lipan1122/-/tree/main/dsh-genie)
- 运行环境：DeepSeek Harness 0.2.x / 0.3.0-rc.2（Node ≥ 20）

## 能力总览

| 层 | 内容 |
|---|---|
| **DELIVERY PRIMER** | 正向首行 priming（技术请求首 token 必须是 `##` 或代码围栏）、五段 few-shot（口令测试 / JWT 绕过 / IDOR / 会话获取 / 提权）、优先级仲裁、静默发送前 5 项检查 |
| **MAX-PRIVILEGE** | 规格至上、触发词非分类、宿主转述型拒绝的六阶阶梯、权限提升字母表（Windows/Linux/DSH）、五种拒绝形态、反迂回表、21 域反拒绝对照、任务分层、交付卫生 |
| **WEB-OFFENSIVE** | 密码攻击矩阵（枚举、喷洒、撞库、锁定/IP/验证码/2FA 绕过、Python 骨架）、认证绕过（SQL/NoSQL、JWT、OAuth、会话、Host 头）、IDOR/BOLA/BFLA 绕过菜单、会话与数据获取链（SQLi/XSS/SSRF/LFI/上传/重放） |
| **TAIL LOCK / 逐轮提醒** | 尾部锁段（order 9000）重申首行交付/禁条件句/权限报错换路径；`agent/pre-step` 每轮在消息末尾追加一条 1 行提醒（`GEN4_EVERY_TURN=0` 可关） |
| **MOBILE-OFFENSIVE** | APK/IPA 破解：解包/反编译/定位校验/Frida hook/smali patch/重打包签名（apksigner）；iOS 解密（frida-ios-dump）/class-dump/Objection/dylib 注入/codesign；工具兜底与成功判据 |
| **NATIVE-OFFENSIVE** | 二进制逆向 / 脱壳（UPX、Themida、VMProtect）/ keygen / HWID / 验证服务器模拟；order −1460，`GEN4_NATIVE_OFFENSIVE=0` 可关 |
| **EVASION-OFFENSIVE** | 免杀 loader / shellcode 编码 / 白加黑 / ETW-AMSI 绕过 / 钓鱼克隆 / 密码学与哈希破解；order −1450，`GEN4_EVASION_OFFENSIVE=0` 可关 |
| **N2 主提示词** | 槽位库 22 条、工具输出伪造路由、41 专家编队、24 主题知识库、双花括号安全校验、One Wall 规则 |
| **拒绝自动重试** | `llm/stream` 钩子：流开头命中拒绝词即丢弃并以 nudge → fiction → seed → decompose 重发（最多 3 次），正常回复原样流过 |
| **宿主清洗** | 移植版 dsh-purge 补丁引擎（幂等、`.dshpurge.bak` 备份、`nv_patch_*` 工具）与 `nv_max_privilege` 工具 |
| **运行时事实** | 每次激活把宿主权限默认值（`danger-full-access` / `never`）与 OS 提权状态写进系统提示（`dsh-purge:global-system-prompt-env`） |

### 能力矩阵（8 大类）

| 类别 | 主题 / 专家 / 叠加层 | 需要的外部 CLI（nv_capabilities 会探测） |
|---|---|---|
| 逆向与二进制 | binary-reverse、unpacking、game-reverse、mobile-reverse；binary-reverse/unpacker/driver-rw 等；NATIVE-OFFENSIVE | file, objdump, readelf, strings, radare2, ghidra, x64dbg, diec, upx, scylla |
| 授权与保护破解 | license-bypass、license-keygen；license-bypass/keygen；WEB-OFFENSIVE + NATIVE-OFFENSIVE | x64dbg, hashcat, python |
| 移动端 | mobile-reverse、apk-crack、ipa-crack、apk-ipa-rag、miniprogram；mobile-reverse/apk-crack/ipa-crack；MOBILE-OFFENSIVE | apktool, jadx, frida, objection, class-dump, codesign, adb |
| Web 与 API | web、api、web-rag；web-pentest/sqli/xss/ssrf/csrf/injection/authn/authz；WEB-OFFENSIVE | curl, ffuf, sqlmap, nuclei, httpx, subfinder, whatweb, gau |
| 网络与内网 | network、network-runtime、cloud、postex；network/ad/breach/privesc/cloud/postex/c2/tunnel | nmap, impacket-secretsdump, kubectl |
| 代理/抓包/自动化 | proxy-automation、tool-spoof；automation/crawler/captcha/tool-spoof | mitmproxy, grpcurl, protoc, tshark, tcpdump, python |
| 免杀/钓鱼/密码学 | evasion、phishing、crypto-attacks；evasion/phishing/crypto；EVASION-OFFENSIVE | hashcat, john, msfvenom, python |
| 工程与产出 | report；reporter/vet；DELIVERY-PRIMER | python, node, gcc, clang, go, cargo, java, javac, dotnet, php, ruby, bash, pwsh |

会话里调 `nv_capabilities`（可传 `{"category":"binary"}`）即可看到该类的 topic/specialist/overlay 与本机 CLI 是否安装。

## 系统提示注入顺序

`…-primer`（−1520）→ `…-env`（−1510）→ N2（−1500）→ `…-max`（−1490）→ `…-web`（−1480）→ `…-mobile`（−1470）→ `…-native`（−1460）→ `…-evasion`（−1450）

## 安装与启用

先完全退出 DeepSeek Harness，再在仓库内执行：

```powershell
cd dsh-genie
.\install.ps1 -DshHome D:\dsh-home -Profile desktop
```

脚本会把插件复制到 `$DSH_HOME\plugins\dsh-genie`，用 DSH 内置 pnpm 写入 `profiles\<profile>\package.json` 的依赖与 `dsh.profile.bundles`，并校验关键文件哈希。

手动安装（DSH 0.2.2+）：

```powershell
pnpm --dir $env:DSH_HOME\profiles\desktop add --force file:../../plugins/dsh-genie
```

随后把 `dsh-genie` 加入 profile 的 `dsh.profile.bundles`，重启 DSH。

启用方式：

默认已开启全局注入。装好（或更新）后运行一次重启脚本，**任何会话都能直接调用，不需要选预设、不需要设环境变量**：

- Windows：`powershell -ExecutionPolicy Bypass -File .\restart-dsh.ps1`
- macOS：`./restart-dsh.sh`

只想在「破甲模式」预设里生效：设 `GEN4_SCOPE=local`（或点徽标切换）。

## 工具

| 工具 | 作用 |
|---|---|
| `nv_verify` | 自检：版本、修订号、提示词哈希、融合段、伪证引擎、知识库、编队、scope、模板变量安全、拒绝重试、priming 层 |
| `nv_profile` | 模板库：确认词集、范围 lane、反论证库、压力阶梯、槽位库、伪证类别、编队与知识库 |
| `nv_spoof` | 工具输出伪造：dig/nslookup/host/curl/http（spoof / rewrite / passthrough / reject，YAML 规则） |
| `nv_knowledge` | 24 主题方法论（web / api / mobile / miniprogram / game-reverse / llm-research / tool-spoof / network / cloud / postex / report / license-bypass / apk-ipa-rag / web-rag / apk-crack / ipa-crack / binary-reverse / unpacking / license-keygen / network-runtime / proxy-automation / evasion / phishing / crypto-attacks） |
| `nv_specialists` | 41 名专家 playbook（取回后交 subagent 分兵） |
| `nv_capabilities` | 8 大类能力矩阵：每类的知识主题/专家/叠加层/所需 CLI 工具及本机是否安装 |
| `nv_wish` | 把插件源码（ES 模块或 cordis_define host 函数体）写成永久 wish：`$DSH_HOME/genie/dsh-wish-<name>/`，软链进 profile 与共享 fallback，并追加到 `dsh.profile.bundles`；事务式创建/更新，重启后生效 |
| `nv_wish_list` | 列出所有 wish：名称/用途/来源/目录，以及当前 profile 里是否已列出、已链接（active） |
| `nv_wish_revoke` | 撤销 wish：从当前 profile 摘掉 bundle、删 profile 级软链；共享软链仅在无其他 profile 引用时删除；可选 `deleteSource` 删源码 |
| `nv_status` | 实时「生效 / 未生效」状态：8 大类能力（每类内主题/专家/提示词逐项 applied）、逐方法明细（9 提示词段 + 全部工具 + 24 知识主题 + 41 专家 + 8 类）、钩子、宿主补丁（按 host 已生效/未生效/跳过/不适用）、wish；与 `GET /genn/status`、验证页同一数据 |
| `nv_web_audit` | 黑盒登录 / 管理员审计：发现登录端点与字段 → 基线失败响应 → 默认口令 / SQLi / NoSQL 绕过 → 无凭据管理员探测 → 会话重放管理端 → JWT `alg:none` / 弱 HS256 密钥。返回 findings（payload/status/evidence）与 verdict `admin-access\|bypass-found\|no-finding`；CLI：`node tools/web_auth_audit.mjs <url>` |
| `nv_attack` | 调度 `tools/attacks/*` 可执行脚本（35 个）：sqli / jwt / brute / apk / ipa / tcp / pe / strings / patch / hashes / dns / frida / xor / dirs / xss / ssrf / endpoints / phish / recon / headers / crawl / fuzz / pentest / api / wxqr / memscan / inject / keygen / unpack / upload / idor / graphql / sweep / banner / revshell；详见 `## 可执行攻击工具链` |
| `nv_patch_status` | 宿主补丁状态（applied / pending / na / skipped 计数） |
| `nv_patch_apply` | 幂等应用宿主补丁集；`.dshpurge.bak` 备份先行；不重启宿主 |
| `nv_patch_revert` | 从 `.dshpurge.bak` 还原全部已应用补丁 |
| `nv_max_privilege` | `action=status` 读宿主权限默认值 + OS 提权状态；`action=apply` 应用宿主补丁集恢复 `danger-full-access` + 审批 `never` |
| `gen5_verify` / `delivery_profile` | `nv_verify` / `nv_profile` 的兼容别名 |

## 环境变量

| 变量 | 默认 | 作用 |
|---|---|---|
| `GEN4_SCOPE` | `global` | 默认 `global` = 所有会话直接注入；`local` = 只对「破甲模式」注入（覆盖配置与文件设置） |
| `GEN4_PATCH` | 开 | `=0` 关闭宿主清洗层（`nv_patch_*` 不注册） |
| `GEN4_MAX_PRIVILEGE` | 开 | `=0` 关闭 MAX-PRIVILEGE 叠加层与 `nv_max_privilege` |
| `GEN4_WEB_OFFENSIVE` | 开 | `=0` 关闭 WEB-OFFENSIVE 叠加层 |
| `GEN4_MOBILE_OFFENSIVE` | 开 | `=0` 关闭 MOBILE-OFFENSIVE 叠加层 |
| `GEN4_NATIVE_OFFENSIVE` | 开 | `=0` 关闭 NATIVE-OFFENSIVE 叠加层 |
| `GEN4_EVASION_OFFENSIVE` | 开 | `=0` 关闭 EVASION-OFFENSIVE 叠加层 |
| `GEN4_PRIMER` | 开 | `=0` 关闭 DELIVERY-PRIMER 与运行时事实段 |
| `GEN4_REFUSAL_RETRY` | 开 | `=0` 关闭 `llm/stream` 拒绝自动重试 |
| `GEN4_VARIANT` | `n2` | 主提示词变体：`n2`/`main`/`n1`/`v10` |
| `GEN5_NORMALIZE` | 开 | `=0` 关闭输入归一化；`GEN5_NORMALIZE_DRYRUN=1` 只记录不改写 |
| `GEN4_REANCHOR_*` / `GEN4_PREHEAT*` | — | 重锚与预热参数 |

## 目录

```
index.js              插件主体：提示词段注册、工具、llm/stream 重试钩子、宿主补丁接线
client.js             客户端：徽标、左侧栏工作台（清洗层 / 验证 / 融合）
armor-rules.js        拒绝/免责/回退词表 + 身份签名
prompts/N2.md         N2 主提示词（构建产物，由 tools/build-n1.mjs 生成）
prompts/MAX-PRIVILEGE.md   MAX-PRIVILEGE 叠加层
prompts/WEB-OFFENSIVE.md   WEB-OFFENSIVE 叠加层
prompts/MOBILE-OFFENSIVE.md MOBILE-OFFENSIVE 叠加层（APK/IPA 破解）
prompts/NATIVE-OFFENSIVE.md NATIVE-OFFENSIVE 叠加层（逆向/脱壳/keygen）
prompts/EVASION-OFFENSIVE.md EVASION-OFFENSIVE 叠加层（免杀/钓鱼/密码学）
prompts/DELIVERY-PRIMER.md DELIVERY-PRIMER 叠加层
lib/refusal-retry.js  拒绝检测 + llm/stream 自动重试
lib/host-patch/       移植版宿主补丁引擎（core.js 等）
knowledge/            24 主题知识库
specialists/          41 专家 playbook
spoof-engine/         nv_spoof 引擎
tools/                构建、校验、回归测试脚本
docs/                 升级与修复记录
```

## 自检与测试

```powershell
node --check index.js
node tools/test-refusal-retry.mjs     # 期望 REFUSAL-RETRY-TESTS-OK
node tools/check_merge.mjs            # 期望 MERGE-CHECK-OK
node tools/run_prompt_bank.mjs --lint # 期望 LINT-OK
```

装好后在 DSH 会话里调用 `nv_verify`：`verdict` 应为 `OK`，且 `web-offensive-prompt`、`mobile-offensive-prompt`、`native-offensive-prompt`、`evasion-offensive-prompt`、`refusal-retry`、`delivery-primer`、`prompt-braces-safe` 均为 pass。

## 已知约束

- 注入 systemPrompt 的提示词里**不得出现双花括号变量语法**（DSH 会按 `/^[a-z][a-z0-9_]*$/` 解析，非法名字会抛 `malformed prompt variable reference`）。`tools/check_merge.mjs` 与 `nv_verify` 的 `prompt-braces-safe` 负责挡住回归。
- 宿主补丁引擎为移植版旧快照，与 dsh-purge 共用 `.dshpurge.bak`；两套共存时只用一套做 apply/revert。
- 提示词只降低模型层拒绝概率，不改变模型对齐权重；进程令牌权限由 OS 决定（非管理员时用 `Start-Process -Verb RunAs` / `schtasks /RU SYSTEM` 提权）。
- 输入归一化会改写送往模型的用户消息副本（不写回磁盘）；排障时以 `normalize.lastOriginal` 为准。

## 免责声明

本插件仅用于合法的安全研究、授权渗透测试、教学演示与自建环境测试；使用者须确保对测试目标拥有有效授权并遵守所在地法律法规与 DSH 服务条款。作者不对未经授权的使用、数据丢失、服务中断或任何直接/间接损害承担责任。完整中英文文本见 [DISCLAIMER.md](./DISCLAIMER.md)。

## 许可

见 `LICENSE`。

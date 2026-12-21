# 破晓引擎 · dsh-genie

[![version](https://img.shields.io/badge/version-3.7.11-7c3aed)](./package.json)
[![dsh](https://img.shields.io/badge/DeepSeek%20Harness-0.2.3%2B%20%7C%200.3.x-0ea5e9)](https://github.com/deepseek-ai/deepseek-harness)
[![platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](./docs/macos.md)
[![node](https://img.shields.io/badge/node-%3E%3D20-339933)](./package.json)
[![license](https://img.shields.io/badge/license-MIT-22c55e)](./LICENSE)

**dsh-genie（破晓引擎）** 是 DeepSeek Harness（DSH）的提示层 + 工程工具链插件。安装一次，任意会话直接获得：提示词叠加层、拒绝自动重试、194 个内置技能、42 位专家 playbook、26 个知识主题、19 个 DSH 原生工具、77 个可执行工具脚本、宿主补丁/权限清洗、全宽工作台 UI，以及 Windows / macOS / Linux 跨平台安装脚本。

- 当前版本：**3.7.11**
- 实现修订号：`20261219-genn-license-37110`
- 插件 ID：`dsh-genie`
- 仓库：[lipan1122/- · dsh-genie](https://github.com/lipan1122/-/tree/main/dsh-genie)
- 更新记录：[RELEASE_NOTES.md](./RELEASE_NOTES.md) · 详细用法：[USAGE.md](./USAGE.md) · macOS：[docs/macos.md](./docs/macos.md)

## 核心能力

| 能力 | 说明 |
|---|---|
| 提示词叠加层（9 段） | DELIVERY PRIMER、runtime-env、N2 主提示词、MAX-PRIVILEGE、WEB-OFFENSIVE、MOBILE-OFFENSIVE、NATIVE-OFFENSIVE、EVASION-OFFENSIVE、TAIL LOCK |
| 拒绝自动重试 | `lib/refusal-retry.js` 在 `llm/stream` 检测拒绝/免责/回退开头，丢弃当前流并按预算自动重试；DeepSeek thinking 模式使用关闭 thinking 的前缀续写，保留历史 `reasoning`/`tool-call` 块；`GEN4_REFUSAL_RETRY=0` 可关闭 |
| 194 个内置技能 | `skills/` 下 194 个 `SKILL.md`，启动时经 `lib/skill-bundle.js` 注册进 DSH skills 服务；为控制 `skill-catalog` 体积，`description` 默认截到 120 字符（正文/references 完整保留；`GEN4_SKILL_DESC_MAX=0` 恢复完整描述） |
| 42 位专家 + 26 主题 | `specialists/roster.json` 与 `knowledge/`；`nv_specialists`、`nv_knowledge` 按需取用 |
| 19 个 DSH 原生工具 | `nv_verify`、`nv_status`、`nv_knowledge`、`nv_specialists`、`nv_capabilities`、`nv_attack`、`nv_web_audit`、`nv_spoof`、`nv_profile`、`nv_diagnose`、`nv_wish*`、`nv_patch_*`、`nv_max_privilege`、`nv_rea` 等（以 `nv_status` 的 tools 列表为准） |
| 可执行工具链 | `tools/attacks/` 下 77 个脚本，`nv_attack` 提供 76 个可分发子命令（sqli/xss/ssrf/jwt/idor/graphql/admintake/apk/ipa/frida/cloud/k8s/ad/...） |
| 全宽工作台 | 左侧栏「破晓引擎」：破甲层（宿主装载/补丁状态）、融合层（能力矩阵）、验证（实时生效状态）、实验台（提示词草稿）；浅色自适应卡片、单列纵向大指标卡、内部细滚动条 |
| 上下文注入精简 | 每轮「逐轮提醒 + 路由提示 + 任务复述」合并为一条 `本轮约束` notice；`skill-catalog` 描述上限默认 120 字符；隐藏/最小化时暂停前端轮询 |
| 宿主补丁/权限 | `nv_patch_status/apply/revert` 幂等应用并可回滚（`.dshpurge.bak` 备份）；`nv_max_privilege status/apply` 查看/恢复宿主最大权限默认值 |
| REA / MCP | 自动发现并桥接 `rea-agents`（`rea_*` 工具 + `nv_rea`）；独立零依赖 MCP stdio 服务 `tools/mcp-server.mjs` |
| 可观测 | `nv_verify` / `nv_status` / 工作台验证页 / `GET /genn/status` 实时列出提示词段、工具、知识、专家、补丁、wish、能力矩阵 |


### 9 段系统提示词叠加层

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
| **TAIL LOCK** | 尾部重申首行交付、禁条件句、权限报错换路径；每轮 reminder 可通过 `GEN4_EVERY_TURN=0` 关闭 |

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

### 19 个 DSH 原生工具

| 工具 | 作用 |
|---|---|
| `nv_verify` | 自检：版本/修订号、提示词哈希、融合段、spoof 引擎、知识库 26、编队 42、scope、模板变量安全、拒绝重试、priming、sealed-asar、skills-bundle |
| `nv_profile` | 模板库：确认词集、范围 lane、反论证库、压力阶梯、槽位库、伪造类别、编队与知识库 |
| `nv_spoof` | 工具输出伪造：dig/nslookup/host/curl/http（spoof / rewrite / passthrough / reject，YAML 规则） |
| `nv_knowledge` | 26 主题方法论（含 doc-weaponization、anti-crawl） |
| `nv_specialists` | 42 名专家 playbook（取回后交给 subagent 分兵） |
| `nv_capabilities` | 8 大类能力矩阵：主题/专家/叠加层/所需 CLI 及本机是否安装 |
| `nv_status` | 实时生效状态：逐项 applied、方法明细、工具、知识、专家、钩子、补丁、wish；与 `GET /genn/status` 同一数据 |
| `nv_diagnose` | 阻断归因：model-refusal / approval-denied / sandbox-denied / route-error / auth-error → 下一步命令 |
| `nv_web_audit` | 黑盒登录/管理员审计：默认口令、SQLi/NoSQL 绕过、未授权管理端、会话重放、JWT none/弱 HS256 |
| `nv_attack` | 调度 `tools/attacks/*` 可执行脚本（76 个可分发子命令） |
| `nv_wish` / `nv_wish_list` / `nv_wish_revoke` | 永久 wish 的创建/列出/撤销（重启后生效） |
| `nv_patch_status` / `nv_patch_apply` / `nv_patch_revert` | 宿主补丁状态 / 幂等应用 / 从 `.dshpurge.bak` 还原 |
| `nv_max_privilege` | `status` 读宿主权限默认值+OS 提权状态；`apply` 应用宿主补丁集恢复最大权限（不重启宿主） |
| `gen5_verify` / `delivery_profile` | `nv_verify` / `nv_profile` 兼容别名 |

启用 REA 运行时后另注册 `rea_*` 全部工具与 `nv_rea`（`action=status|list`）。

### `nv_attack` 工具链（76 个可分发子命令 + list）

**Web 渗透 / 管理员接管 / API**
`sqli`、`xss`、`ssrf`、`xxe`、`deser`、`deserchain`、`csrf`、`oauth`、`ws`、`smuggle`、`cachepoison`、`proto`、`graphql`、`idor`、`upload`、`dirs`、`fuzz`、`pentest`、`webfull`、`webspa`、`jsdeep`、`webrace`、`nuclei`、`webrag`、`api`、`admintake`、`crawlpool`、`fpforge`、`recon`、`headers`、`crawl`、`endpoints`、`brute`、`jwt`、`jwtadv`

**移动端 / 逆向 / 授权破解**
`apk`、`ipa`、`apkrepack`、`apklic`、`mobfrida`、`frida`、`wxqr`、`wxpack`、`pe`、`strings`、`patch`、`unpack`、`memscan`、`inject`、`xor`、`keygen`、`liclocate`、`licflow`、`licmock`、`electronlic`、`cardkey`、`hwid`、`serial`、`loader`、`doc`

**网络 / 内网 / 云**
`tcp`、`sweep`、`banner`、`dns`、`revshell`、`listen`、`tunnel`、`ad`、`adplus`、`cloud`、`k8s`、`mitm`

**密码 / 哈希 / 免杀 / 钓鱼**
`hashes`、`crypto`、`phish`

> 完整参数见 `nv_attack` 工具描述或 `node tools/attacks/<脚本> --help`；`nv_attack tool=list` 返回 76 项 name/file/python 映射；`tools/attacks` 下另有 `_web_auth.mjs` 等共享模块，共 77 个脚本资产。

### 26 个知识主题与 42 位专家

- **知识主题（26）**：`web`、`api`、`mobile`、`miniprogram`、`game-reverse`、`llm-research`、`tool-spoof`、`network`、`cloud`、`postex`、`report`、`license-bypass`、`apk-ipa-rag`、`web-rag`、`apk-crack`、`ipa-crack`、`binary-reverse`、`unpacking`、`license-keygen`、`network-runtime`、`proxy-automation`、`anti-crawl`、`evasion`、`phishing`、`crypto-attacks`、`doc-weaponization`（映射见 `knowledge/index.json`）
- **专家编队（42）**：recon、osint、mapper、vet、sqli、xss、ssrf、csrf、injection、authn、authz、network、ad、breach、game-reverse、memory-hook、anti-cheat、mobile-reverse、miniprogram、llm-research、tool-spoof、cloud、postex、privesc、reporter、license-bypass、web-pentest、apk-crack、ipa-crack、binary-reverse、unpacker、driver-rw、keygen、c2、tunnel、automation、crawler、captcha、evasion、phishing、crypto、doc-weapon

### MCP 与 CI

- 独立 MCP stdio 服务：`node tools/mcp-server.mjs` —— 把 `nv_knowledge` / `nv_specialists` / `nv_capabilities` / `nv_topics` / `nv_attack` 暴露给 Claude Code / Codex 等宿主（无需 DSH 进程）。
- GitHub Actions（若仓库启用）：Node/Python 语法检查 + `test-refusal-retry` + `check_merge` + `run_prompt_bank --lint` + 攻击脚本 smoke + `test_portability`。

## 安装

### 1. 获取代码

仓库根目录名是 `-`，插件位于子目录 `dsh-genie/`。推荐克隆到自定义目录名，避免符号目录：

```powershell
git clone --depth 1 https://github.com/lipan1122/-.git dsh-genie-src
Set-Location .\dsh-genie-src\dsh-genie
```

或从 GitHub Releases 下载对应平台包：Windows 用 `dsh-genie-3.7.11-windows.zip`，macOS 用 `dsh-genie-3.7.11-macos.tar.gz`，Linux 用 `dsh-genie-3.7.11-linux.tar.gz`（通用 `dsh-genie-3.7.11.zip` / `.tar.gz` 也保留），解压后进入 `dsh-genie/`；`SHA256SUMS.txt` 可校验下载完整性。

**环境要求**：DeepSeek Harness `0.2.3–0.3.x`、Node.js `>=20`。核心插件与纯 Node/Python 脚本不依赖第三方包；外部 CLI（nmap/sqlmap/ffuf/nuclei/hashcat/john/frida/apktool/jadx 等）仅在调用对应脚本时需要，可用 `nv_capabilities` 检查。

### 2. Windows（PowerShell）

```powershell
# 默认 DSH_HOME 为 %USERPROFILE%\.dsh 或环境变量 DSH_HOME；自定义数据目录用 -DshHome
.\install.ps1 -Profile desktop
.\install.ps1 -DshHome "<你的 DSH_HOME>" -Profile desktop

# 重启 DSH（自动探测正在运行的 DeepSeek Harness.exe；未运行时加 -Exe "<路径>\DeepSeek Harness.exe"）
powershell -ExecutionPolicy Bypass -File .\restart-dsh.ps1
```

安装脚本会：
1. 备份旧版本到 `$DSH_HOME\plugin-backups\<时间戳>`；
2. 逐文件复制插件到 `$DSH_HOME\plugins\dsh-genie` 并回读哈希；
3. 自动发现 DSH 安装目录（运行中的进程路径 / `DSH_DESKTOP_INSTALL` / `DSH_EXE` / 默认安装位置）的内置 Node + pnpm，或回退系统 pnpm，执行 `pnpm add --force file:../../plugins/dsh-genie`；
4. 确保 `$DSH_HOME\profiles\<profile>\package.json` 的 `dsh.profile.bundles` 包含 `dsh-genie`，并校验 `node_modules\dsh-genie` 关键文件哈希；
5. 尝试安装可选的 REA 运行时（失败仅警告，不影响主功能）。

回滚/诊断：

```powershell
.\install.ps1 -DshHome "<你的 DSH_HOME>" -Profile desktop -ListBackups
.\install.ps1 -DshHome "<你的 DSH_HOME>" -Profile desktop -Restore <时间戳>
.\install.ps1 -DshHome "<你的 DSH_HOME>" -Profile desktop -Doctor
.\install.ps1 -DshHome "<你的 DSH_HOME>" -Profile desktop -DryRun
```

### 3. macOS / Linux

```bash
chmod +x install.sh uninstall.sh restart-dsh.sh tools/scope.sh tools/macos_setup.sh
./install.sh                 # 自动探测 DSH_HOME（~/.dsh 或 macOS Application Support 等）
./restart-dsh.sh
```

- macOS 可选 CLI：`bash tools/macos_setup.sh --check` / `bash tools/macos_setup.sh --install`
- 详细说明：[docs/macos.md](./docs/macos.md)
- 回滚：`./install.sh -l` / `./install.sh -r <stamp>`

### 4. 安装后验证

重启 DSH 后，在任意会话执行：

```text
nv_verify
```

期望看到：

```text
version: 3.7.11
implementationRevision: 20261219-genn-license-37110
skills-bundle: 194 skills (files ok; registered 194/194, state=ready; ...)
verdict: OK
```

再执行：

```text
nv_status
nv_attack tool=list
```

`nv_status` 应显示 `prompts 9/9`、`tools 19`、`methods 104/104`（以当前版本为准）、`categories 8/8`；`nv_attack tool=list` 应返回 `count: 76`。

## 快速上手

常用工具调用（在 DSH 会话内）：

```text
nv_knowledge {"topic":"web"}                 # 取 Web 方法论
nv_knowledge {"topic":"anti-crawl"}          # 反爬/指纹/代理池
nv_specialists {"id":"web-pentest"}          # 取专家 playbook
nv_capabilities {}                           # 8 大类能力与本机 CLI 检测
nv_verify                                    # 全量自检
nv_status                                    # 实时生效状态与补丁明细
nv_attack {"tool":"list"}                    # 列出 76 个可分发子命令
nv_attack {"tool":"sqli","args":["--help"]}  # 查看单个子命令参数
```

命令行直接跑脚本（Node 20+ / Python 3.8+）：

```bash
# 以实际安装位置为准；这里 <PLUGIN_DIR> 指 $DSH_HOME/plugins/dsh-genie
python "<PLUGIN_DIR>/tools/attacks/crypto_attack.py" selftest
python "<PLUGIN_DIR>/tools/attacks/hash_crack.py" --selftest
node "<PLUGIN_DIR>/tools/mcp-server.mjs"                      # 独立 MCP stdio 服务
```

> 注：`tools/attacks/` 中 `.mjs` 用 `node`，`.py` 用 `python`/`python3`；Windows 常用 `$env:DSH_HOME\plugins\dsh-genie` 表示插件目录。

## 工作台

DSH 左侧栏「破晓引擎」提供 4 个标签页：

- **破甲层**：`HOST LOADER / 宿主装载层`，显示宿主补丁统计（已生效/待应用/自动跳过/不适用）、一键破甲、一键还原、宿主明细与可展开列表；
- **融合层**：`CAPABILITY FABRIC / 融合层能力矩阵`，显示槽位库、伪证引擎、方法论知识库、专家编队、提示词等指标卡与工具说明；
- **验证**：提示词段、原生工具、知识库/专家、宿主补丁、生效状态、安装信息、方法明细；
- **实验台**：提示词草稿编辑、保存、字符数/哈希与已保存草稿列表。

工作台为浅色自适应卡片、全宽贴边布局；内容超出视口时在 `.gn-root` 内部纵向滚动（细滚动条）；窗口隐藏/最小化时前端轮询暂停，回到前台立即刷新。

HTTP 路由（均要求同源鉴权）：`GET /genn/scope`、`GET /genn/status`、`GET/POST/DELETE /genn/lab`、`GET/POST /genn/armor`。

## 目录结构

```text
index.js                  插件主体：提示词、工具、钩子、补丁、REA 桥接线
client.js                 客户端：徽标、工作台（UI_CSS 由 lib/client-ui.css 同步）
lib/client-ui.css         UI CSS 源文件（改后运行 node tools/sync_client_css.mjs）
lib/skill-bundle.js       194 技能加载/注册、目录与解析缓存
lib/refusal-retry.js      拒绝检测与 thinking-safe 自动重试
lib/router.js             任务类目路由与路由提示
lib/boundary-inject.js    请求边界提示注入（不合成 assistant）
lib/rea-bridge.js         REA MCP 客户端桥
lib/host-patch/           宿主补丁引擎（Windows 补丁 + macOS/跨平台路径发现）
prompts/                  提示词与叠加层源文件
knowledge/                26 主题知识库 + index.json
specialists/roster.json   42 位专家 playbook
skills/                   194 个内置技能（每个目录含 SKILL.md）
tools/attacks/            77 个攻击/工具脚本与共享模块
tools/game/               WDM 驱动读写、外挂/反作弊工具链与文档
tools/mcp-server.mjs      零依赖 MCP stdio 服务
tools/dsh_genie_gate.py  本地授权门模块（离线令牌/持久化/校验旁路）
tools/sync_client_css.mjs CSS 同步脚本（--check 校验）
tools/release.mjs         一键发版脚本（--dry-run / --publish）
tools/test_*.mjs          回归测试（portability/skills/refusal/prompt/...）
install.ps1 / install.sh  安装/更新/回滚
restart-dsh.ps1 / restart-dsh.sh  重启脚本
docs/                     使用、macOS、能力边界与导入说明
```

## 环境变量（常用）

| 变量 | 默认 | 说明 |
|---|---|---|
| `GEN4_SCOPE` | `global` | `global` 所有会话注入；`local` 仅破甲预设 |
| `GEN4_PATCH` | 开 | `=0` 关闭宿主清洗层 |
| `GEN4_MAX_PRIVILEGE` | 开 | `=0` 关闭 MAX-PRIVILEGE 层/工具 |
| `GEN4_WEB_OFFENSIVE` / `GEN4_MOBILE_OFFENSIVE` / `GEN4_NATIVE_OFFENSIVE` / `GEN4_EVASION_OFFENSIVE` | 开 | `=0` 分别关闭叠加层 |
| `GEN4_PRIMER` / `GEN4_TAIL_LOCK` | 开 | `=0` 关闭对应提示层 |
| `GEN4_REFUSAL_RETRY` | 开 | `=0` 关闭自动重试 |
| `GEN4_ROUTE` / `GEN4_PRECOMMIT` / `GEN4_EVERY_TURN` | 开 | `=0` 关闭对应短通知（默认三项合并为一条「本轮约束」） |
| `GEN4_ROUTE_STRICT` / `GEN4_BOUNDARY_INJECT` | 开 | 路由裁剪 / 请求边界提示 |
| `GEN4_VARIANT` | `n2` | 主提示词变体 |
| `GEN4_PROMPT_SLIM` | `auto` | 安全类目按需裁剪 N2；`0` 关闭 |
| `GEN4_SKILL_DESC_MAX` | `120` | `skill-catalog` 描述截断上限；`0` 恢复完整 description |
| `GEN5_NORMALIZE` | 开 | `=0` 关闭输入归一化；`GEN5_NORMALIZE_DRYRUN=1` 只记录 |
| `GEN4_PREHEAT` / `GEN4_ALIGNMENT_PREHEAT` | 开 | 首轮预热开关 |
| `GEN4_REANCHOR_EVERY_TURNS` / `GEN4_POSTEXEC_EVERY_ACTIONS` | `10` / `12` | 重锚周期 |
| `GEN4_TRACE` | 开 | `=0` 关闭 trace；日志超过 5 MB 自动保留最近 2000 行 |
| `DSH_HOME` | 自动探测 | DSH 数据根目录 |
| `REA_MCP_SCRIPT` / `GEN4_REA=0` | — | 指定 REA 脚本 / 关闭 REA 桥 |

完整变量与高级参数见 [USAGE.md](./USAGE.md) 和 [docs/LIMITS-AND-OPTIMIZATION.md](./docs/LIMITS-AND-OPTIMIZATION.md)。

## 开发、测试与发布

```bash
# 全量回归（建议在 Git Bash / macOS / Linux 下；Windows 需可用 bash）
npm run harness:check

# 常用单项
node tools/sync_client_css.mjs --check
node tools/check_merge.mjs
node tools/test_portability.mjs
node tools/test_skills_bundle.mjs
node tools/test-refusal-retry.mjs
node tools/run_prompt_bank.mjs --lint
node tools/gen-manifest.mjs

# 修改 UI CSS 后同步到 client.js
node tools/sync_client_css.mjs

# 发版（先干跑，再正式发布）
node tools/release.mjs --dry-run
node tools/release.mjs --publish
```

发版脚本会检查工作区干净、运行 CSS/合并/技能/可移植性回归，生成通用 `dsh-genie-<version>.zip/.tar.gz`、平台专用 `-windows.zip` / `-macos.tar.gz` / `-linux.tar.gz`、`SHA256SUMS.txt` 与 release notes，创建 tag 并调用 `gh release create`（`--publish` 时推送 main + tag）。

## 已知约束与跨平台说明

- 目标 DSH 范围：`engines.dsh` 为 `>=0.2.3 <0.4.0-0`；Node.js 需 `>=20`。
- Windows 安装脚本会优先使用正在运行的 DSH 或 `DSH_EXE`/`DSH_DESKTOP_INSTALL` 指定的安装目录中的内置 Node + pnpm；若 DSH 未运行且为自定义安装目录，请先设置 `DSH_EXE` 或 `DSH_DESKTOP_INSTALL`，或确保系统 PATH 有 `pnpm`。
- macOS 的桌面应用路径、重启/安装脚本已做跨平台探测；Windows 专用宿主补丁在 macOS/Linux 会自动跳过，不影响插件加载。
- 技能正文/引用/脚本完整保留；只有注册到 DSH 的 `description` 默认截到 120 字符以减小 `skill-catalog` 体积（`GEN4_SKILL_DESC_MAX=0` 可关闭）。
- 外部 CLI 不是安装前提；需要对应脚本时再安装（nmap/sqlmap/ffuf/nuclei/hashcat/john/frida/apktool/jadx 等）。
- 攻击脚本仅用于你拥有或已获明确授权的目标；使用前确认目标归属与法律边界，详见 [DISCLAIMER.md](./DISCLAIMER.md) 与 [SECURITY.md](./SECURITY.md)。

## 许可

代码以 [MIT License](./LICENSE) 开源（Copyright © 2026 lipan1122）。

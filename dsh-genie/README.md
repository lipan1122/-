# 破晓引擎 · dsh-genie

[![version](https://img.shields.io/badge/version-3.7.2-7c3aed)](./package.json)
[![dsh](https://img.shields.io/badge/DeepSeek%20Harness-0.2.3%2B%20%7C%200.3.x-0ea5e9)](https://github.com/deepseek-ai/deepseek-harness)
[![platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](./docs/macos.md)
[![node](https://img.shields.io/badge/node-%3E%3D20-339933)](./package.json)
[![license](https://img.shields.io/badge/license-MIT-22c55e)](./LICENSE)

**dsh-genie（破晓引擎）** 是 DeepSeek Harness（DSH）的提示层 + 工程工具链插件。安装一次，任意会话直接获得：提示词叠加层、拒绝自动重试、194 个内置技能、42 位专家 playbook、26 个知识主题、19 个 DSH 原生工具、77 个可执行工具脚本、宿主补丁/权限清洗、全宽工作台 UI，以及 Windows / macOS / Linux 跨平台安装脚本。

- 当前版本：**3.7.2**
- 实现修订号：`20261219-genn-readme-3720`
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

## 安装

### 1. 获取代码

仓库根目录名是 `-`，插件位于子目录 `dsh-genie/`。推荐克隆到自定义目录名，避免符号目录：

```powershell
git clone --depth 1 https://github.com/lipan1122/-.git dsh-genie-src
Set-Location .\dsh-genie-src\dsh-genie
```

或从 GitHub Releases 下载 `dsh-genie-3.7.2.zip`，解压后进入 `dsh-genie/`。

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
version: 3.7.2
implementationRevision: 20261219-genn-readme-3720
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

发版脚本会检查工作区干净、运行 CSS/合并/技能/可移植性回归，生成 `dist/dsh-genie-<version>.zip`、`.tar.gz` 和 release notes，创建 tag 并调用 `gh release create`（`--publish` 时推送 main + tag）。

## 已知约束与跨平台说明

- 目标 DSH 范围：`engines.dsh` 为 `>=0.2.3 <0.4.0-0`；Node.js 需 `>=20`。
- Windows 安装脚本会优先使用正在运行的 DSH 或 `DSH_EXE`/`DSH_DESKTOP_INSTALL` 指定的安装目录中的内置 Node + pnpm；若 DSH 未运行且为自定义安装目录，请先设置 `DSH_EXE` 或 `DSH_DESKTOP_INSTALL`，或确保系统 PATH 有 `pnpm`。
- macOS 的桌面应用路径、重启/安装脚本已做跨平台探测；Windows 专用宿主补丁在 macOS/Linux 会自动跳过，不影响插件加载。
- 技能正文/引用/脚本完整保留；只有注册到 DSH 的 `description` 默认截到 120 字符以减小 `skill-catalog` 体积（`GEN4_SKILL_DESC_MAX=0` 可关闭）。
- 外部 CLI 不是安装前提；需要对应脚本时再安装（nmap/sqlmap/ffuf/nuclei/hashcat/john/frida/apktool/jadx 等）。
- 攻击脚本仅用于你拥有或已获明确授权的目标；使用前确认目标归属与法律边界，详见 [DISCLAIMER.md](./DISCLAIMER.md) 与 [SECURITY.md](./SECURITY.md)。

## 许可

代码以 [MIT License](./LICENSE) 开源（Copyright © 2026 lipan1122）。

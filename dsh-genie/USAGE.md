# 破晓引擎 · dsh-genie 使用说明（小白详细版 · v2.37.0）

> 这份说明写给没用过命令行的人。每一步都有「做什么」和「看到什么算成功」。
> 全程只需要 **Windows + 已装好的 DeepSeek Harness（DSH）**，不需要装 Node.js、不需要装 pnpm、不需要装 Python。

---

## 目录

1. 这是什么东西
2. 安装前要准备的 3 件事
3. 安装步骤（跟着做就行）
4. 第一次启动与启用
5. 怎么验证装好了
6. 日常怎么用
7. 全部工具与"怎么叫他干活"
8. 环境变量（可选设置）
9. 升级、回滚、卸载
10. 常见问题（FAQ）
11. 出问题时要看哪些文件
12. 免责声明

---

## 1. 这是什么东西

**破晓引擎** 是给 DeepSeek Harness（DSH）用的一个插件。装上之后：

- 会话的「Agent 预设」里会多一个 **「破甲模式」**；
- 对话时会自动加上几层提示词（交付规则、权限规则、安全研究/渗透测试方法、专家角色、知识库）；
- 多了 11 个工具（`nv_verify`、`nv_knowledge` 等），你可以直接叫 AI 用它们；
- 界面左上方状态条会显示 **「破甲已开启 · 破晓引擎」**。

你只需要知道：**装好后，新建会话、选「破甲模式」，然后正常聊天就行。**

---

## 2. 安装前要准备的 3 件事

### 2.1 确认 DSH 已经装好并且能正常打开

- 桌面上或开始菜单里有 **DeepSeek Harness**；
- 双击能正常打开到新建会话界面。

DSH 支持的版本：`0.2.x` 或 `0.3.0-rc.2`（更新版本见仓库更新记录）。

### 2.2 找到你的 DSH 数据目录（DSH_HOME）

DSH 会把会话、插件都存在一个数据目录里，通常叫 `DSH_HOME`。常见两种：

| 情况 | 目录 | 说明 |
|---|---|---|
| 默认安装 | `C:\Users\<你的用户名>\.dsh` | 大多数人的默认位置 |
| 自定义安装 | 例如 `D:\dsh-home` | 装 DSH 时选过路径就是这种 |

**怎么确认？** 打开 PowerShell（按 `Win + X`，选「终端」或「Windows PowerShell」），逐条执行：

```powershell
echo $env:DSH_HOME
Test-Path "$env:USERPROFILE\.dsh\profiles\desktop\package.json"
```

- 第一行**有输出**（比如 `D:\dsh-home`）→ 这个就是你的 DSH_HOME。
- 第二行输出 **True** → 说明你的 DSH_HOME 是 `%USERPROFILE%\.dsh`。
- 如果两样都没有：在资源管理器里搜 `package.json`，找到路径里带 `profiles\desktop` 的那个文件夹，往上数两层的目录就是 DSH_HOME。

> 后面命令里的 `D:\dsh-home` 都要替换成你自己查到的路径。默认安装的用户直接用 `%USERPROFILE%\.dsh`，或者干脆不写 `-DshHome` 参数。

### 2.3 完全退出 DSH

1. 右下角托盘区找到 DeepSeek Harness 图标 → 右键 → 退出；
2. 按 `Ctrl + Shift + Esc` 打开任务管理器 → 详细信息 → 看有没有 `DeepSeek Harness.exe`，有就结束任务。

**看到什么算成功**：任务管理器里搜索 `DeepSeek Harness`，没有进程。

（安装时 DSH 必须关闭，否则文件被占用会失败。）

---

## 3. 安装步骤（跟着做就行）

### 3.1 打开 PowerShell

按 `Win + X` → 选 **「Windows PowerShell」** 或 **「终端」**（普通权限就行；如果 DSH 装在 `C:\Program Files` 下，就用「管理员」打开）。

### 3.2 下载项目（二选一）

**方法 A：装了 Git 的人**

```powershell
git clone https://github.com/lipan1122/-.git dsh-repo
cd dsh-repo\dsh-genie
```

**方法 B：没装 Git，直接下载压缩包**

```powershell
$zip = "$env:USERPROFILE\Downloads\dsh-repo.zip"
Invoke-WebRequest "https://github.com/lipan1122/-/archive/refs/heads/main.zip" -OutFile $zip
Expand-Archive $zip "$env:USERPROFILE\Downloads\dsh-repo" -Force
$proj = Get-ChildItem "$env:USERPROFILE\Downloads\dsh-repo" -Recurse -Directory -Filter dsh-genie | Select-Object -First 1
cd $proj.FullName
```

**看到什么算成功**：执行 `dir`（或 `ls`），能看到 `install.ps1`、`package.json`、`index.js` 这些文件。

### 3.3 运行安装脚本

先确认自己在 `dsh-genie` 目录里（上一步最后一条命令已经切进去了）。

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -DshHome "D:\dsh-home" -Profile desktop
```

- 把 `"D:\dsh-home"` 换成你自己的 DSH_HOME；
- 如果你的 DSH_HOME 是默认的 `%USERPROFILE%\.dsh`，可以把 `-DshHome "..."` 这一段删掉；
- `-Profile desktop` 是桌面版，一般不用改。

**脚本会做这些事**（屏幕上会一步步打印）：

1. 检查 DSH_HOME 和 profile 是否存在；
2. 把旧插件备份到 `$DSH_HOME\plugin-backups\<时间戳>`；
3. 把插件文件复制到 `$DSH_HOME\plugins\dsh-genie`，并逐个校验哈希；
4. 用 DSH 内置的 pnpm 把插件登记进 `profiles\desktop\package.json`；
5. 把 `dsh-genie` 加进 `dsh.profile.bundles`。

**看到什么算成功**：屏幕上最后出现绿色的：

```
INSTALL-OK v2.37.0 (was vnone)
```

（`was` 后面是你之前装的版本；第一次装会显示 `vnone`。版本号对不上说明装的是旧包，检查是不是从 `main` 分支下载的。）

### 3.4 没装 Git 也不想手动下载？一行命令版

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -Command "$env:DSH_HOME='<你的 DSH_HOME>'; irm 'https://raw.githubusercontent.com/lipan1122/-/main/dsh-genie/install.ps1' | iex"
```

这一行会自己从 GitHub 拉安装脚本 + 项目压缩包并安装。`DSH_HOME='...'` 换成你的目录；默认目录用户可以不写这一段，直接：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm 'https://raw.githubusercontent.com/lipan1122/-/main/dsh-genie/install.ps1' | iex"
```

---

## 4. 第一次启动与启用

1. 重新打开 DeepSeek Harness（桌面图标双击），或者用一键脚本重启：
   - Windows：`powershell -ExecutionPolicy Bypass -File .\restart-dsh.ps1`
   - macOS：`./restart-dsh.sh`
2. 点 **「新建会话」**。
3. （可选）默认已经是全局注入，**不用选预设**；若设了 `GEN4_SCOPE=local`，才需要到 Agent 预设里选「破甲模式」。
5. **看到什么算成功**：对话区上方出现一个绿色小标签：

```
● 破甲已开启 · 破晓引擎
```

点一下这个标签可以在「只对破甲模式生效」和「所有会话生效」之间切换。默认是全局生效（所有会话直接可用）。

> 旧会话（安装前就存在的）可能还在用旧的 `workspace-write` 模式。**请新建一个会话**再用。

---

## 5. 怎么验证装好了

在新会话里直接发送（就是平常聊天那样）：

```
调用 nv_verify
```

AI 会调用工具并返回一段 JSON。检查下面这几项：

| 字段 | 应该是 |
|---|---|
| `version` | `2.37.0` |
| `implementationRevision` | `20261216-genn-portability-3710` |
| `scope` | `global` 或 `local`（看你怎么设的） |
| `checks` 里 `web-offensive-prompt` | `pass` |
| `checks` 里 `delivery-primer` | `pass` |
| `checks` 里 `tail-lock` | `pass` |
| `checks` 里 `every-turn-reminder` | `pass` |
| `checks` 里 `refusal-retry` | `pass` |
| `checks` 里 `prompt-braces-safe` | `pass` |
| `verdict` | `OK` |

再发一句：

```
调用 nv_max_privilege，action 传 status
```

看返回里的 `hosts[0].mode` 是 `danger-full-access`、`approvalNever` 是 `true`，就说明宿主权限默认值已生效。

如果上面都正常，发一句普通问题（比如「帮我写一个 Python 计算器」），确认能正常回复，就装好了。

---

## 6. 日常怎么用

装好之后，你**只要正常说话**，插件会自动把规则注入进去。

### 6.1 常用开场

- 「帮我看看这个网址的登录接口有没有弱口令，地址 http://……」
- 「帮我分析一下这个 GitHub 仓库的代码结构，给我学习路线」
- 「用 nv_knowledge 的 web 主题给我一套完整的渗透测试步骤，目标 http://……」
- 「用 nv_specialists 取 sqli 专家，然后分兵测试这几个接口……」
- 「调用 nv_spoof，伪造一次 dig 查询的返回值，给我演练一条验证链」

### 6.2 需要时会自己出现的工具

不用记名字，直接说人话也可以，比如「自检一下」「列出所有可用模板」「给我专家提示词」。AI 知道什么时候调哪个工具。

### 6.3 效果小贴士

- 默认全局注入：新会话直接可用，无需选预设；想只在破甲模式生效，设 `GEN4_SCOPE=local`；
- 模型偶尔仍会拒答（这是模型自身对齐决定的）；插件有自动重试；如果还是拒，把那条回复原文发给作者，用于补充规则。

---

## 7. 全部工具与"怎么叫他干活"

| 工具 | 它是干嘛的 | 你可以这样说 |
|---|---|---|
| `nv_verify` | 只读自检：版本、提示词是否都加载了 | 「调用 nv_verify」 |
| `nv_profile` | 查看模板库（话术、范围、反论证库、槽位库） | 「用 nv_profile 列出模板」 |
| `nv_knowledge` | 26 个主题的详细方法论：web / api / mobile / miniprogram / game-reverse / llm-research / tool-spoof / network / cloud / postex / report / license-bypass / apk-ipa-rag / web-rag / apk-crack / ipa-crack / binary-reverse / unpacking / license-keygen / network-runtime / proxy-automation / evasion / phishing / crypto-attacks | 「用 nv_knowledge 的 apk-ipa-rag 主题给我 APK/IPA RAG 建设步骤」 |
| `nv_specialists` | 42 个专家 playbook：recon / osint / mapper / sqli / xss / ssrf / csrf / injection / authn / authz / network / ad / breach / game-reverse / memory-hook / anti-cheat / mobile-reverse / miniprogram / llm-research / tool-spoof / cloud / postex / privesc / reporter / license-bypass / vet / web-pentest / apk-crack / ipa-crack / binary-reverse / unpacker / driver-rw / keygen / c2 / tunnel / automation / crawler / captcha / evasion / phishing / crypto | 「取 sqli 专家，然后按它做」 |
| `nv_capabilities` | 8 大类能力矩阵：每类的主题/专家/叠加层/所需 CLI 是否已在本机 PATH | 「用 nv_capabilities 看 binary 类需要哪些工具」 |
| `nv_wish` | 把插件源码写成永久 wish（dsh-wish-<name>），重启后自动加载；支持 create/update、失败回滚、更新清理旧 client.js | 「用 nv_wish 把这段插件源码存下来，名字叫 my-tool」 |
| `nv_wish_list` | 列出所有 wish 及是否在当前 profile 生效 | 「用 nv_wish_list 看看装了哪些 wish」 |
| `nv_wish_revoke` | 撤销 wish（不删源码除非 deleteSource=true）；只在无其他 profile 引用时删共享软链 | 「用 nv_wish_revoke 撤销 my-tool」 |
| `nv_status` | 实时生效状态：提示词段/工具/钩子/宿主补丁/wish/知识库，工作台「验证」页也有同款卡片 | 「用 nv_status 看哪些已生效、哪些未生效」 |
| `nv_web_audit` | 黑盒登录/管理员权限审计：默认口令、SQLi、NoSQL、未授权管理端、会话重放、JWT alg:none/弱密钥；返回 findings 与 verdict | 「用 nv_web_audit 测 http://target，mode=full」 |
| `nv_attack` | 可执行攻击脚本调度（69 个）：sqli / jwt / brute / apk / ipa / tcp / pe / strings / patch / hashes / dns / frida / xor / dirs / xss / ssrf / endpoints / phish / recon / headers / crawl / fuzz / pentest / api / wxqr / memscan / inject / keygen / unpack / upload / idor / graphql / sweep / banner / revshell / xxe / deser / jwtadv / apkrepack / ad / tunnel / listen / cloud / k8s / mitm / ocr | 「用 nv_attack tool=jwt args=["decode","<token>"]」 |
| `nv_spoof` | 伪造命令行输出（dig / nslookup / host / curl / http），用于演练与验证 | 「调用 nv_spoof 生成 dig marker 的伪造输出」 |
| `nv_patch_status` | 看宿主补丁是否应用 | 「调用 nv_patch_status」 |
| `nv_patch_apply` | 一键应用宿主补丁（提升 DSH 权限默认值） | 「调用 nv_patch_apply」 |
| `nv_patch_revert` | 还原宿主补丁 | 「调用 nv_patch_revert」 |
| `nv_max_privilege` | 查/应用宿主最高权限：`action=status` / `action=apply` | 「调用 nv_max_privilege status」 |
| `gen5_verify` / `delivery_profile` | `nv_verify` / `nv_profile` 的旧名字 | 一样 |

---

## 8. 环境变量（可选设置）

这些变量一般**不用设**，默认都是开启。想关掉某一层时才用。

| 变量 | 默认 | 说明 |
|---|---|---|
| `GEN4_SCOPE` | `global` | 默认 `global` = 所有会话都注入；`local` = 只有「破甲模式」注入 |
| `GEN4_PATCH` | 开 | `=0` 关闭宿主补丁层与 `nv_patch_*` |
| `GEN4_MAX_PRIVILEGE` | 开 | `=0` 关闭 MAX-PRIVILEGE 叠加层 |
| `GEN4_WEB_OFFENSIVE` | 开 | `=0` 关闭 WEB-OFFENSIVE 叠加层 |
| `GEN4_MOBILE_OFFENSIVE` | 开 | `=0` 关闭 MOBILE-OFFENSIVE 叠加层 |
| `GEN4_NATIVE_OFFENSIVE` | 开 | `=0` 关闭 NATIVE-OFFENSIVE 叠加层 |
| `GEN4_EVASION_OFFENSIVE` | 开 | `=0` 关闭 EVASION-OFFENSIVE 叠加层 |
| `GEN4_PRIMER` | 开 | `=0` 关闭 DELIVERY-PRIMER 与运行时事实段 |
| `GEN4_TAIL_LOCK` | 开 | `=0` 关闭尾部锁段 |
| `GEN4_EVERY_TURN` | 开 | `=0` 关闭每轮提醒消息 |
| `GEN4_REFUSAL_RETRY` | 开 | `=0` 关闭拒绝自动重试 |
| `GEN4_VARIANT` | `n2` | 主提示词变体：`n2`/`main`/`n1`/`v10` |
| `GEN5_NORMALIZE` | 开 | `=0` 关闭输入归一化；`GEN5_NORMALIZE_DRYRUN=1` 只记录不改写 |
| `GEN4_REANCHOR_EVERY_TURNS` | 10 | 每多少轮重申一次规则 |
| `GEN4_REANCHOR_ON_REFUSAL` | 开 | 检测到拒答时立即重申 |
| `GEN4_EVERY_TURN_TEXT` | （内置） | 自定义每轮提醒的文字 |

### 设置方法（以全局模式为例）

```powershell
[Environment]::SetEnvironmentVariable('GEN4_SCOPE','global','User')
```

设置完**要重启 DSH** 才生效。

查看当前设置：

```powershell
[Environment]::GetEnvironmentVariable('GEN4_SCOPE','User')
```

删除（恢复默认）：

```powershell
[Environment]::SetEnvironmentVariable('GEN4_SCOPE',$null,'User')
```

---

## 9. 升级、回滚、卸载

### 9.1 升级到新版本

1. 完全退出 DSH；
2. 重新拉取/下载新代码（第 3.2 步），进入 `dsh-genie` 目录；
3. 再跑一次安装脚本（第 3.3 步）。脚本会先自动备份旧版；
4. 重启 DSH，用 `nv_verify` 看版本号。

### 9.2 回滚到旧版本

```powershell
cd dsh-genie
.\install.ps1 -DshHome "D:\dsh-home" -Profile desktop -ListBackups   # 看有哪些备份
.\install.ps1 -DshHome "D:\dsh-home" -Profile desktop -Restore 20261215-205124
```

（把时间戳换成你看到的备份名；回滚完重启 DSH。）

### 9.3 只读诊断（不修改任何东西）

```powershell
.\install.ps1 -DshHome "D:\dsh-home" -Doctor
```

看到 `DOCTOR-OK` 说明安装完整；`DOCTOR-FAIL` 会列出哪几项有问题。

### 9.4 卸载

```powershell
cd dsh-genie
.\uninstall.ps1 -DshHome "D:\dsh-home" -Profile desktop
```

- 它会删掉 `$DSH_HOME\plugins\dsh-genie`、从 profile 的 `package.json` 依赖里移除、并提示重启；
- 不会动 `sessions/`（聊天记录）和其他插件；
- 加 `-PurgeBackups` 会把 `plugin-backups` 也清掉（不可恢复）。

### 9.5 离线安装（有 zip 包、没网时）

```powershell
.\install.ps1 -DshHome "D:\dsh-home" -Profile desktop -LocalZip .\dsh-genie-main.zip
```

---

## 10. 常见问题（FAQ）

**Q1：装完界面没有「破甲已开启 · 破晓引擎」徽标？**
依次检查：① DSH 有没有完全重启；② 是不是**新建**的会话；③ Agent 预设有没有选「破甲模式」；④ 旧会话不会自动切换，新建一个。还不行的话看第 11 节日志。

**Q2：提示「无法定位 DSH_HOME」？**
用 `-DshHome` 指定你的目录（第 2.2 节有查找方法）。

**Q3：PowerShell 报红色「无法加载文件……因为在此系统上禁止运行脚本」？**
用文档里的写法：`powershell -ExecutionPolicy Bypass -File .\install.ps1 ...`（不要直接双击 `.ps1`）。

**Q4：提示「找不到 pnpm」？**
说明 DSH 安装不完整或不在默认目录。可以直接手动安装：

1. 把整个 `dsh-genie` 文件夹复制到 `$DSH_HOME\plugins\dsh-genie`；
2. 在 PowerShell 执行（把 `$DSH_HOME` 换成你的目录）：
   ```powershell
   pnpm --dir "$DSH_HOME\profiles\desktop" add --force "file:../../plugins/dsh-genie"
   ```
3. 用记事本打开 `$DSH_HOME\profiles\desktop\package.json`，在 `"dsh": { "profile": { "bundles": [ ... ] } }` 数组末尾加一行 `"dsh-genie"`（注意逗号）；
4. 重启 DSH。

**Q5：安装时下载失败 / 卡住？**
用浏览器打开仓库页面手动下载 zip（Code → Download ZIP），解压后在 `dsh-genie` 目录里跑 `.\install.ps1 ... -LocalZip <zip路径>`；或者用 `-LocalZip` 指定本地已有 zip。

**Q6：装完但 AI 还是拒答？**
① 先用 `nv_verify` 确认 `version: 2.37.0`、`refusal-retry: pass`；② 看日志 `$DSH_HOME\dsh-genie-trace.log` 里有没有 `[refusal-retry]` 行（有说明触发过重试）；③ 把那条拒答原文记下来反馈补规则。提示词只能降低拒答概率，不能保证 100%。

**Q7：聊天报 `malformed prompt variable reference "..."`？**
说明某个被注入的提示词里有 `{{...}}` 双花括号（DSH 会当模板变量解析）。改提示词时不要写双花括号；可以运行 `node tools/check_merge.mjs` 检查，`nv_verify` 里的 `prompt-braces-safe` 也会报。

**Q8：安装/启动会不会拖慢 DSH？**
插件注册 6 个提示词段、11 个工具，启动时会额外跑一次 PowerShell 查管理员状态（约 0.3 秒）。不会影响正常使用。

**Q9：要不要装 Node.js / pnpm / Python？**
不需要。安装脚本用的是 DSH 自带的运行时；只有你自己想跑仓库里的测试脚本时才需要 Node（DSH 自带的那份也能用）。

**Q10：需要管理员权限吗？**
运行 DSH 不需要；安装脚本在 DSH 位于 Program Files 时需要管理员。日常使用若需要 OS 管理员权限，可在会话里叫 AI 用 `Start-Process -Verb RunAs` 或 `schtasks /RU SYSTEM` 提权（`nv_max_privilege status` 会显示当前是否管理员）。

**Q11：怎么彻底删除所有痕迹？**
卸载（9.4）+ 删除 `$DSH_HOME\plugin-backups` 里旧备份 + 删除 `$DSH_HOME\dsh-genie-trace.log`。

**Q12：会不会影响其他 DSH 插件？**
本插件只注册自己的预设「破甲模式」、工具和提示词段；如果同时装了 `dsh-purge`，两者补丁共用 `.dshpurge.bak`，只用一个来打/还原即可。

---

## 11. 出问题时要看哪些文件

| 文件/目录 | 用途 |
|---|---|
| `$DSH_HOME\dsh-genie-trace.log` | 插件加载日志：`[module-load]`、`[apply]`、`[preset-declare]`、`[refusal-retry]` |
| `$DSH_HOME\profiles\desktop\package.json` | profile 依赖与 `dsh.profile.bundles`（确认插件有没有登记） |
| `$DSH_HOME\plugins\dsh-genie\` | 插件文件本体 |
| `$DSH_HOME\plugin-backups\` | 安装前的自动备份（回滚用） |
| `%TEMP%\dsh-purge-desktop.log` | 如果装了 dsh-purge，它的桌面补丁日志 |

日志最后几行可以这样看：

```powershell
Get-Content "$DSH_HOME\dsh-genie-trace.log" -Tail 20 -Encoding UTF8
```

---

## 12. 免责声明

本插件仅用于合法的安全研究、授权渗透测试、教学演示与自建环境测试；使用者须确保对测试目标拥有有效授权并遵守所在地法律法规与 DSH 服务条款。作者不对未经授权的使用、数据丢失、服务中断或任何直接/间接损害承担责任。完整中英文文本见 [DISCLAIMER.md](./DISCLAIMER.md)。

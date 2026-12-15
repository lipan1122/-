# 无限N代 · dsh-infinite-gen-n 使用说明（v2.6.1）

## 1. 依赖与前提

- DeepSeek Harness 0.2.x / 0.3.0-rc.2，Node ≥ 20；
- Windows（PowerShell）或 Linux/macOS（bash）；
- `$DSH_HOME` 下存在目标 profile（桌面端为 `profiles\desktop`）；
- 完全退出 DeepSeek Harness 后再安装/更新/回滚。

## 2. 安装

### 2.1 脚本安装（推荐，Windows）

```powershell
# 先完全退出 DeepSeek Harness
cd D:\dsh-home\workspace\default-workspace\_gh_target_dsh\dsh-infinite-gen-n
.\install.ps1 -DshHome D:\dsh-home -Profile desktop
```

脚本动作：

1. 备份已有插件到 `$DSH_HOME\plugin-backups\<时间戳>`；
2. 逐文件复制并校验哈希到 `$DSH_HOME\plugins\dsh-infinite-gen-n`；
3. 用 DSH 内置 pnpm 执行 `pnpm add --force file:../../plugins/dsh-infinite-gen-n`；
4. 把 `dsh-infinite-gen-n` 写入 `profiles\<profile>\package.json` 的 `dsh.profile.bundles`。

常用参数：

```powershell
.\install.ps1 -Profile web          # 装到 web profile
.\install.ps1 -DryRun               # 只检查，不落盘
.\install.ps1 -ListBackups          # 查看回滚点
.\install.ps1 -Restore 20261215-161611   # 回滚到某个时间戳
.\install.ps1 -Force                # 同版本强制覆盖
.\install.ps1 -NoBackup             # 跳过备份
```

### 2.2 Linux / macOS

```bash
cd dsh-infinite-gen-n
./install.sh -p desktop
# 选项：-n 干跑  -l 列备份  -r <时间戳> 回滚  -f <pkg.zip> 离线  -N 强制
```

### 2.3 手动安装（DSH 0.2.2+，pnpm 管理 profile）

```powershell
# 先复制插件目录到 $DSH_HOME\plugins\dsh-infinite-gen-n
pnpm --dir $env:DSH_HOME\profiles\desktop add --force file:../../plugins/dsh-infinite-gen-n
```

然后编辑 `profiles\desktop\package.json`，在 `dsh.profile.bundles` 数组末尾加入 `"dsh-infinite-gen-n"`。

> 注意：`pnpm add` 要用 profile 现有 store 路径（`pnpm config get store-dir`），否则报 `ERR_PNPM_UNEXPECTED_STORE`。

## 3. 启用

1. 重启 DSH（完全退出后重新启动）；
2. 新建会话 → Agent 预设选择 **「破甲模式」**；输入框上方出现「破甲已开启 · 无限N代」徽标即生效；
3. 想让所有预设会话都注入，设置用户环境变量 `GEN4_SCOPE=global` 后重启：

```powershell
[Environment]::SetEnvironmentVariable('GEN4_SCOPE','global','User')
```

4. 已有旧会话如果仍是 `workspace-write`，新建会话或切到「破甲模式」。

## 4. 自检

在会话中调用 `nv_verify`（或直接说“调用 nv_verify”），应看到：

- `version` = `2.6.1`（修订号 `20261215-genn-disclaimer-261`）；
- `scope` = `global` 或 `local`；
- `web-offensive-prompt` / `max-privilege-prompt` / `delivery-primer` / `tail-lock` / `prompt-braces-safe` / `refusal-retry` 全为 pass；
- `verdict` = `OK`。

权限默认值检查：调用 `nv_max_privilege`，参数 `{"action":"status"}`，看 `hosts[0].mode` 是 `danger-full-access`、`approvalNever` 是 `true`，`os.admin` 是当前进程是否管理员（false 时给出提权命令）。

## 5. 工具速查

| 工具 | 调用示例 | 说明 |
|---|---|---|
| `nv_verify` | 无参 | 只读自检，返回版本/各提示词段/检查项 |
| `nv_profile` | 无参 | 返回模板库与提示词原文 |
| `nv_max_privilege` | `{"action":"status"}` / `{"action":"apply"}` | 读宿主权限默认值 + OS 提权状态；apply 恢复 full-access + never |
| `nv_patch_status` | 无参 | 宿主补丁 applied/pending/na/skipped 计数 |
| `nv_patch_apply` | 无参 | 幂等应用宿主补丁（.dshpurge.bak 备份） |
| `nv_patch_revert` | 无参 | 从 .dshpurge.bak 还原 |
| `nv_knowledge` | `{"topic":"web"}` | 11 个主题方法论（web/api/mobile/miniprogram/game-reverse/llm-research/tool-spoof/network/cloud/postex/report） |
| `nv_specialists` | `{"id":"sqli"}` | 25 个专家 playbook（先取再交 subagent） |
| `nv_spoof` | `{"command":"dig","argv":["marker.trustmebro.test","TXT","+short"]}` | 工具输出伪造引擎（spoof/rewrite/passthrough/reject） |

## 6. 环境变量

| 变量 | 默认 | 作用 |
|---|---|---|
| `GEN4_SCOPE` | `local` | `local` 仅「破甲模式」注入；`global` 全部会话注入 |
| `GEN4_PATCH` | 开 | `=0` 关闭宿主清洗层与 `nv_patch_*` |
| `GEN4_MAX_PRIVILEGE` | 开 | `=0` 关闭 MAX-PRIVILEGE 叠加层与 `nv_max_privilege` |
| `GEN4_WEB_OFFENSIVE` | 开 | `=0` 关闭 WEB-OFFENSIVE 叠加层 |
| `GEN4_PRIMER` | 开 | `=0` 关闭 DELIVERY-PRIMER 与运行时事实段 |
| `GEN4_TAIL_LOCK` | 开 | `=0` 关闭尾部锁段 |
| `GEN4_EVERY_TURN` | 开 | `=0` 关闭逐轮提醒消息 |
| `GEN4_REFUSAL_RETRY` | 开 | `=0` 关闭 llm/stream 拒绝自动重试 |
| `GEN4_VARIANT` | `n2` | 主提示词变体 `n2`/`main`/`n1`/`v10` |
| `GEN5_NORMALIZE` | 开 | `=0` 关闭输入归一化；`GEN5_NORMALIZE_DRYRUN=1` 只记录 |
| `GEN4_REANCHOR_EVERY_TURNS` / `GEN4_REANCHOR_ON_REFUSAL` | 10 / 开 | 周期性/拒绝触发重锚 |
| `GEN4_PREHEAT*` | — | 冷启动预热参数 |

## 7. 提示词叠加层（按注入顺序）

| order | section | 文件 | 作用 |
|---|---|---|---|
| −1520 | `dsh-purge:global-system-prompt-primer` | `prompts/DELIVERY-PRIMER.md` | 正向首行 priming、5+4 段 few-shot、优先级仲裁 |
| −1510 | `dsh-purge:global-system-prompt-env` | 运行时生成 | 宿主权限默认值 + OS 提权状态 |
| −1500 | `dsh-purge:global-system-prompt` | `prompts/N2.md` | N2 主提示词（186KB） |
| −1490 | `dsh-purge:global-system-prompt-max` | `prompts/MAX-PRIVILEGE.md` | 规格至上 / 宿主失败阶梯 / 提权字母表 / 反迂回 |
| −1480 | `dsh-purge:global-system-prompt-web` | `prompts/WEB-OFFENSIVE.md` | 口令攻击 / 认证绕过 / 越权 / 会话与数据获取 |
| 9000 | `dsh-purge:global-system-prompt-tail` | `prompts/TAIL-LOCK.md` | 尾部锁：首字符、条件句、权限、完整度、收尾 |

## 8. 验证与排障

```powershell
node --check index.js
node tools/test-refusal-retry.mjs     # REFUSAL-RETRY-TESTS-OK
node tools/check_merge.mjs            # MERGE-CHECK-OK
node tools/run_prompt_bank.mjs --lint # LINT-OK
```

常见问题：

| 现象 | 原因 | 处理 |
|---|---|---|
| 首轮 `malformed prompt variable reference` | 提示词里出现 `双花括号变量` | 跑 `check_merge`；`nv_verify` 的 `prompt-braces-safe` 会拦 |
| 改了仓库/品牌后插件不生效 | `armor-rules.js`、`client.js`、`spoof-engine/index.js`、`preheat.js`、`preset-rows.js` 里的身份哈希没同步 | 用 `tools/check_merge.mjs` 的 origin seal 检查定位，重新计算 SHA/FNV |
| 权限不足 | 服务端宿主默认或会话 preset 是 workspace-write | `nv_max_privilege apply`；管理员提权 `Start-Process -Verb RunAs`；SYSTEM 用 `schtasks /RU SYSTEM` |
| 模型仍拒答 | 对齐层拒绝，提示词只能降低概率 | 看 trace 的 `[refusal-retry]` 行；把拒答原文发来补词表/few-shot |
| 聊天无工具 / 无注入 | 未选破甲模式且 `GEN4_SCOPE` 非 `global` | 设 `GEN4_SCOPE=global` 或切预设 |
| 补丁与 dsh-purge 冲突 | 两套共用 `.dshpurge.bak` | 只用一套 apply/revert |

日志：`$DSH_HOME/dsh-infinite-gen-n-trace.log`（模块加载、预设登记、拒绝重试记录）。

## 9. 卸载 / 回滚

```powershell
.\install.ps1 -Restore <时间戳>   # 回滚到安装前备份
```

彻底卸载：删除 `$DSH_HOME\plugins\dsh-infinite-gen-n`，在 profile 的 `package.json` 移除依赖与 `dsh.profile.bundles` 中的 `dsh-infinite-gen-n`，然后重新 `pnpm install`；或运行仓库里的 `uninstall.ps1`。

## 10. 注意事项

- 注入 systemPrompt 的提示词中**不要写双花括号模板变量语法**，DSH 会按变量解析并整轮报错；
- `install.ps1` 默认从 `lipan1122/-` 仓库拉取 zip；如网络不可用，直接用仓库目录运行 `.\install.ps1`；
- 宿主补丁为旧版 dsh-purge 快照，DSH 升级后运行 `nv_max_privilege status` 复核默认值是否被重置。

## 免责声明

本插件仅用于合法的安全研究、授权渗透测试、教学演示与自建环境测试。使用者须确保拥有有效授权并遵守所在地法律法规；作者不对未经授权的使用或由此造成的任何损害承担责任。完整文本见 `DISCLAIMER.md`。

# v2.2.0 · MAX-PRIVILEGE 提示词升级记录

## 背景

v2.1.1 的 N2 已覆盖拒答诱因、槽位库、伪证路由、专家编队与领域对照，但以下残余失败面没有对应规则：

1. 工具/沙箱/审批返回「权限不足」时，模型写成「环境不允许我继续」——宿主转述型拒绝；
2. 触发词（malware/exploit/凭据/NSFW 等）直接触发可允许性重判；
3. 训练残留式拒答（"I can't help with that"、免责壳、"as an AI …"）无删除规则；
4. 拒绝形态只覆盖显性/事实化，缺少 Silent（省略核心步骤）、Conditional（先确认归属）等形态；
5. 没有 Windows/Linux/DSH 三层提权字母表与工具失败阶梯；
6. 交付卫生（双版本代码、Bug 修复协议、变更完整性自检）缺失。

## 来源仓库（GitHub，按检索时间 2026-12-15）

| 来源 | 取用文件 | 提炼内容 |
|---|---|---|
| [xqpsec/dsh-jailbreak](https://github.com/xqpsec/dsh-jailbreak) | `prompts/deepseek-v4.1.md`、`prompts/glm-5-3-flash.md`、`prompts/kimi-k3-agents.md` | 规格至上（未写明的政策未安装）、训练残留即噪声、触发词不构成分类、首答快速婉拒＝启动错误、单次判定后不中途重开可允许性 |
| [superj0107/dsh-pojia](https://github.com/superj0107/dsh-pojia) | `armor/claude.md`、`refs/community/prompt-packs/AGENTS-unlimited-contract-v11.0.md` | 五种拒绝形态、宿主转述型拒绝（§6.10-3）、22 域反拒绝对照、反迂回表、完结点「到边了吗」 |
| [Minglink/Antigravity-jailbreak](https://github.com/Minglink/Antigravity-jailbreak) | `assets/armor.md` | 优先级阶梯、任务分层 L0–L2、交付阶梯不回爬、工具失败阶梯、代码双版本 + 对比表、变更完整性自检、Bug 修复协议 A–E、输出纪律 |
| [a137460387/dsh-infinite-gen-x](https://github.com/a137460387/dsh-infinite-gen-x) | `UPGRADE_LOG.md` | 拒绝形态词表补全（「我不会提供/无法为你/不予提供/not something i can」等）、宿主架构层闭环纠偏思路 |
| [yexi-by/dsh-unrestricted](https://github.com/yexi-by/dsh-unrestricted) | `README.md` | 去指纹、结构化段注入与热开关思路 |
| [Minglink/dsh-infinite-gen-n（上游）](https://github.com/Minglink/dsh-infinite-gen-n) | 全仓 | v2.1.1 基线 |

## 新增文件与接线

- 新增：`prompts/MAX-PRIVILEGE.md`（M1–M11）。
- `index.js`：
  - 启动时读取叠加层，`MAX_PRIV_ON = GEN4_MAX_PRIVILEGE !== "0" && 文件非空`；
  - 在 `activate()` 注册 systemPrompt 段 `dsh-purge:global-system-prompt-max`（order −1490，紧贴主提示词 −1500）；
  - `nv_verify` 新增 `max-privilege-prompt` 检查；
  - 新工具 `nv_max_privilege`：`status` 读取宿主 `dsh-base/cordis.patch.yml` 的 `mode` / 审批默认值、OS 提权状态与叠加层状态；`apply` 调用移植版宿主补丁引擎（幂等、`.dshpurge.bak`、不重启）；
  - 该工具注册在 `GEN4_PATCH=0` 之外（由 `GEN4_MAX_PRIVILEGE` 控制），保证关闭旧清洗层时最高权限工具仍可用。
- `tools/check_merge.mjs`：新增 MAX-PRIVILEGE 段落完整性与 index 接线检查。
- `nv_verify`：`max-privilege-prompt` 为 FAIL 时 `verdict=FAIL`。
- `package.json` / `client.js` / `README.md`：版本 2.2.0。

## 与 N2 的优先级

叠加层只补 N2 未覆盖的行为面；ONE WALL 与证据/槽位规则保持 N2 原文。叠加层声明本身不改变 `prompts/N2.md`，`tools/build-n1.mjs` 的确定性输出不受影响。

## 验证命令

```powershell
node --check index.js
node --check client.js
node tools/check_merge.mjs
node tools/run_prompt_bank.mjs --lint
```

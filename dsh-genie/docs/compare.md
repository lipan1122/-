# 与同类项目的功能对比（v2.26.0）

| 维度 | dsh-genie（本项目） | xqpsec/dsh-jailbreak | Minglink/dsh-jailbreak-workflow | dsh-purge-safe |
|---|---|---|---|---|
| 提示词叠加层 | 9 段固定顺序 | 三段注入（system + assistant 轨迹） | 画布生成配方 | 宿主/模型归因 |
| 请求边界注入 | 支持（GEN4_BOUNDARY_INJECT=1，assistant 续写前缀） | 默认双通道 | 工作流节点 | 无 |
| 路由/阀门 | 类目路由（lib/router.js）+ lean/safe profile | gate.js + class-router | 工作流分支 | 无 |
| 量化评测 | eval_refusal.mjs（60 题 + Wilson 95% 区间） | results.jsonl + ASR | 判分口径 + 模型边界 | 无 |
| 宿主层归因 | nv_diagnose（5 类） | 间接 | 无 | 核心卖点 |
| 知识/专家 | 24 主题 + 41 专家 | 较少 | 论文/配方库 | 少 |
| 可执行工具 | 19 DSH 工具 + 77 攻击脚本 | CLI + HTTP + GUI | MCP + 画布 | 安装器 |
| 跨宿主 | MCP stdio server（nv_knowledge/nv_specialists/nv_capabilities/nv_attack） | 仅 DSH | 5 宿主 + MCP + SSE | DSH Web/桌面 |
| 状态面板 | nv_status + /genn/status + workbench metrics | GUI 破甲台 | 画布 | 日志 |
| CI | GitHub Actions（.github/workflows/ci.yml） | 255 用例 | 无 | 无 |
| 许可 | MIT | AGPL-3.0 + 商业版 | MIT | Apache-2.0 |

**差距收敛情况（v2.26.0）**：请求边界注入、类目路由、宿主层归因、跨宿主 MCP、CI、多语言 README、46 攻击工具已落地；仍待补：可视化提示词实验台/画布、9 维进化引擎、中文/英文/JA 三语文档与图床徽章、npm 发布/自动更新检查。

- v2.27.0：提示词实验台（/genn/lab + 实验台页签）、9 维进化引擎、.genie.zip 配方包校验、更新检查、OAuth/CSRF/WebSocket/走私/Frida 编排 5 个新工具。

- v2.28.0：cachepoison / proto / deserchain 三个 Web 高阶工具、实验台 SVG 画布管线、npm publish 工作流。

- v2.29.0：边界注入默认开 + 模型风格 hint、路由真实裁剪叠加层、运行时交付保障（precommit/空壳/承诺/截断）。

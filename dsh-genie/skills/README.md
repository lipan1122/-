# dsh-genie curated skills (v3.5.0)

来源：从 `生蚝破甲3.zip` 内嵌 `skills-pack.zip`（2306 个技能）中筛选导入的 P0 子集：Web/API hunt、hack-skills、赏金流程、AI/LLM/MCP 安全技能，共 125 个技能目录。

- 目录名与每个 `SKILL.md` 的 `name` 已规范为 DSH 要求的 kebab-case；frontmatter 仅保留 `name` + 单行 `description`，正文与随附 references/scripts/LICENSE 原样保留。
- 命名映射：`hack-skills__*` → `hack-skills-*`；`Agentic-Bug-Hunter*` → `agentic-bug-hunter*`；其余原样小写。
- 技能注册：`lib/skill-bundle.js` 在插件启动时调用 `ctx.skills.register(...)`；不新增 DSH 工具数量。
- 原始技能包为第三方聚合包；导入前已剔除外层安装器/EXE，仅复制技能目录。各目录内的 LICENSE/署名保留；使用前请核对原出处许可。

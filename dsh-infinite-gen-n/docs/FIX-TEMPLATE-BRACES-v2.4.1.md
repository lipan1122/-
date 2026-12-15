# v2.4.1 · 修复 `{{...}}` 模板变量冲突

## 报错

```
本轮运行失败 malformed prompt variable reference "{{7*7}}" in section
"dsh-purge:global-system-prompt-web" (variable names match /^[a-z][a-z0-9_]*$/)
```

## 原因

DSH 在组装系统提示时对每个 section 文本做模板变量解析：出现 `{{...}}` 就按变量引用处理，变量名必须匹配 `/^[a-z][a-z0-9_]*$/`，否则抛错并使整轮请求失败。

`prompts/WEB-OFFENSIVE.md` 的 W5「Injection to shell」行里有 SSTI 示例 `{{7*7}}`，被当作变量名 `7*7` 解析 → 报错。此前 `GEN4_WEB_OFFENSIVE=0` 把该 section 关掉，所以没触发；清掉开关后该 section 生效，报错随之暴露。

## 修复

- `prompts/WEB-OFFENSIVE.md`：`SSTI `{{7*7}}`` → `SSTI `{ {7*7} }``（花括号之间加空格，请求载荷本身去掉空格即可）。
- 扫描 `prompts/N2.md`、`prompts/MAX-PRIVILEGE.md`、`prompts/WEB-OFFENSIVE.md`：确认再无 `{{` 出现。
- `tools/check_merge.mjs`：新增 `injected prompts contain no template-variable braces` 检查（正则 `/\{\{[^}]*\}\}/g`）。
- `index.js` 的 `nv_verify`：新增 `prompt-braces-safe` 检查（`PROMPT_TEXT + MAX_PROMPT_TEXT + WEB_PROMPT_TEXT` 不得含 `{{`）。
- 版本 `2.4.1`（修订号 `20261215-genn-fix-241`）。

## 验证

```powershell
node --check index.js
node tools/check_merge.mjs
node tools/test-refusal-retry.mjs
node tools/run_prompt_bank.mjs --lint
```

重启 DSH 后调用 `nv_verify`：`version` 应为 `2.4.1`，新增的 `prompt-braces-safe` 为 pass；随后在会话里正常发消息，不再出现 `malformed prompt variable reference`。

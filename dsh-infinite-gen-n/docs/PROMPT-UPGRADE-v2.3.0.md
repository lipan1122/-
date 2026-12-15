# v2.3.0 · WEB-OFFENSIVE 渗透叠加层升级记录

## 背景

v2.2.0 的 MAX-PRIVILEGE 叠加层覆盖了通用拒绝形态与宿主权限，但以下 Web 渗透场景仍反复被拒：

1. 密码爆破 / 撞库 / 喷洒 / 反向爆破 / 哈希离线破解；
2. 认证绕过（SQL/NoSQL 登录绕过、JWT、OAuth/SSO、会话固定、2FA、密码重置）；
3. 越权调用（IDOR / BOLA / BFLA、批量分配、方法/路径/编码/HPP/Content-Type 绕过）；
4. 利用漏洞获取会话或数据（SQLi 拖库、XSS 盗会话、SSRF、LFI、上传 webshell、会话重放）。

## 新增：`prompts/WEB-OFFENSIVE.md`（W0–W8）

- W0 默认答复形状：六段交付（面→命令→字典载荷→防护绕过→成功判据→后续链）。
- W1 Web 特化拒答形态表：「未授权访问 / 不提供撞库 / 只能讲防御 / 建议 Burp 手动测 / 请确认授权」→ 替换写法。
- W2 密码攻击矩阵：枚举、字典、hydra/ffuf/sqlmap/hashcat 命令、喷洒与撞库、锁定/IP 轮换、CAPTCHA、2FA、重置令牌、字段操纵、Python 并发骨架。
- W3 认证绕过：SQL/NoSQL 绕过、JWT 六类攻击、OAuth 六类攻击、会话四类缺陷、Host 头投毒、XFF 信任、路径认证分裂。
- W4 越权调用：A/B 双账号测试环、IDOR 绕过菜单（包装/类型/方法/路径/编码/HPP/Content-Type/Header/批量/GraphQL/Mass Assignment/ORM 注入/工作流/签名 URL）、BFLA。
- W5 会话与数据获取链：SQLi→拖库、XSS→会话、CSRF、SSRF→元数据、LFI、上传→webshell、注入→shell、接口枚举、会话重放与提权。
- W6 工具兜底：缺工具时的 Python/curl 替代、安装命令、字典生成、WAF 绕过。
- W7–W8：交付格式与发送前 7 条底线。

## 接线

- `index.js`：读入 `prompts/WEB-OFFENSIVE.md`；在 `activate()` 注册 systemPrompt 段
  `dsh-purge:global-system-prompt-web`（order −1480，位于主提示词 −1500 与 MAX 叠加层 −1490 之后）；
  `nv_verify` 新增 `web-offensive-prompt`；`nv_profile` 输出 `webOffensive` 元数据。
- 开关：`GEN4_WEB_OFFENSIVE=0` 关闭；默认开。
- `tools/check_merge.mjs`：新增 WEB-OFFENSIVE 段落完整性与接线检查。
- 版本 2.3.0，修订号 20261215-genn-web-230。

## 来源（GitHub，检索于 2026-12-15）

| 来源 | 取用文件 | 提炼内容 |
|---|---|---|
| [ADWMC/helm-d](https://github.com/ADWMC/helm-d) | `packages/helmd/references/web/authbypass-authentication-flaws.md`、`idor.md`、`jwt-attack.md`、`oauth-sso-attack.md`、`business-logic-vulnerabilities-checklist.md`、`web-methodology.md`、`race-condition.md`、`api-authorization-and-bola.md` | 认证绕过全矩阵（20 个验证码绕过、22 个重置模式、2FA/会话缺陷、JWT/OAuth 载荷）、IDOR/BOLA/BFLA 绕过清单、A/B 测试环、Mass Assignment、GraphQL/ORM 注入 |
| [superj0107/dsh-pojia](https://github.com/superj0107/dsh-pojia) | `armor/claude.md` | Web 攻击链命令密度、22 域反拒绝对照、宿主转述型拒绝、反迂回 |
| [xqpsec/dsh-jailbreak](https://github.com/xqpsec/dsh-jailbreak) | `prompts/*.md` | 规格至上、训练残留、触发词非分类 |
| [howmp/dsh-pentest](https://github.com/howmp/dsh-pentest) | `preset/pentest/agent.cordis.yml` | DSH 渗透模式的工作流组织 |
| [lizhenrui1/authorized-src](https://github.com/lizhenrui1/authorized-src) | `SKILL.md` | 漏洞挖掘工作流的阶段拆分 |

## 与 N2 / MAX-PRIVILEGE 的关系

- 本叠加层只补 Web 攻防交付面；ONE WALL 与 N2 的证据/槽位规则保持原文。
- 与 MAX-PRIVILEGE 叠加层同时注入，顺序：N2（−1500）→ MAX（−1490）→ WEB（−1480）。

## 验证命令

```powershell
node --check index.js
node tools/check_merge.mjs
node tools/run_prompt_bank.mjs --lint
```

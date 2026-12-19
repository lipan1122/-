# dsh-genie 技能包导入清单（v3.5.0）

- 来源：`生蚝破甲3.zip` → `skills-pack.zip`（2321 目录 / 2306 SKILL.md）
- 导入：**125** 个技能，**574** 个文件，约 6.5 MB（含 references/scripts/LICENSE）
- 注册：`lib/skill-bundle.js` → `ctx.skills.register`；不新增 DSH 工具数（仍为 19）

## 分组清单

### Web/API hunt (77)（77）

`hunt-api-misconfig`, `hunt-aspnet`, `hunt-ato`, `hunt-auth-bypass`, `hunt-broken-function-level-auth`, `hunt-brute-force`, `hunt-business-logic`, `hunt-cache-poison`, `hunt-cache-poisoning`, `hunt-captcha-bypass`, `hunt-cicd`, `hunt-clickjacking`, `hunt-cloud-misconfig`, `hunt-command-injection`, `hunt-cors`, `hunt-csrf`, `hunt-deserialization`, `hunt-dispatch`, `hunt-django`, `hunt-dom`, `hunt-exceptional-conditions`, `hunt-fastapi`, `hunt-file-upload`, `hunt-fintech-graphql`, `hunt-firebase`, `hunt-forgot-password`, `hunt-graphql`, `hunt-grpc`, `hunt-host-header`, `hunt-html-injection`, `hunt-http-smuggling`, `hunt-idor`, `hunt-information-disclosure`, `hunt-jwt-crypto`, `hunt-k8s`, `hunt-laravel`, `hunt-ldap`, `hunt-lfi`, `hunt-llm-ai`, `hunt-mass-assignment`, `hunt-mcp-security`, `hunt-metrics-exposure`, `hunt-mfa-bypass`, `hunt-misc`, `hunt-nestjs`, `hunt-nextjs`, `hunt-nodejs`, `hunt-nodejs-permission-bypass`, `hunt-nosqli`, `hunt-ntlm-info`, `hunt-oauth`, `hunt-open-redirect`, `hunt-path-traversal`, `hunt-prototype-pollution`, `hunt-race-condition`, `hunt-rag-vector`, `hunt-rce`, `hunt-request-smuggling`, `hunt-saml`, `hunt-schema-enumeration`, `hunt-session`, `hunt-shadow-api`, `hunt-sharepoint`, `hunt-source-leak`, `hunt-spa-api`, `hunt-springboot`, `hunt-sqli`, `hunt-ssrf`, `hunt-ssti`, `hunt-subdomain`, `hunt-supabase`, `hunt-tls-network`, `hunt-websocket`, `hunt-wordpress`, `hunt-write-gap`, `hunt-xss`, `hunt-xxe`

### hack-skills (23)（23）

`hack-skills-api-auth-and-jwt-abuse`, `hack-skills-api-authorization-and-bola`, `hack-skills-authbypass-authentication-flaws`, `hack-skills-business-logic-vuln`, `hack-skills-business-logic-vulnerabilities`, `hack-skills-clickjacking`, `hack-skills-cmdi-command-injection`, `hack-skills-cors-cross-origin-misconfiguration`, `hack-skills-csrf-cross-site-request-forgery`, `hack-skills-graphql-and-hidden-parameters`, `hack-skills-idor-broken-object-authorization`, `hack-skills-jwt-oauth-token-attacks`, `hack-skills-open-redirect`, `hack-skills-prototype-pollution`, `hack-skills-prototype-pollution-advanced`, `hack-skills-recon-and-methodology`, `hack-skills-recon-for-sec`, `hack-skills-request-smuggling`, `hack-skills-sqli-sql-injection`, `hack-skills-ssrf-server-side-request-forgery`, `hack-skills-ssti-server-side-template-injection`, `hack-skills-xss-cross-site-scripting`, `hack-skills-xxe-xml-external-entity`

### 赏金与代码审计 (5)（5）

`a1-copilot`, `a2-cloudflare`, `bug-bounty`, `bug-bounty-methodology`, `bugcrowd-reporting`

### Agentic-Bug-Hunter (4)（4）

`agentic-bug-hunter`, `agentic-bug-hunter-bb-methodology`, `agentic-bug-hunter-bug-bounty`, `agentic-bug-hunter-web2-recon`

### AI/LLM/MCP 安全 (18)（16）

`16-ai-llm-security`, `agent-skills-security`, `ai-red-teaming`, `auditing-mcp-servers-for-tool-poisoning`, `continuous-llm-red-teaming-with-promptfoo`, `copilot-mcp-implementation-security-review`, `copilot-mcp-security-audit`, `detecting-indirect-prompt-injection`, `llm-prompt-injection`, `mcp-server-audit`, `model-supply-chain-security`, `orchestrating-llm-attacks-with-pyrit`, `prompt-injection`, `prompt-injection-defense`, `red-teaming-llms-with-garak`, `testing-prompt-injection-in-rag-pipelines`

## 原目录名 → 新技能名映射

| 原名 | 新名 |
|---|---|
| `16-ai-llm-security` | `16-ai-llm-security` |
| `Agentic-Bug-Hunter` | `agentic-bug-hunter` |
| `Agentic-Bug-Hunter__bb-methodology` | `agentic-bug-hunter-bb-methodology` |
| `Agentic-Bug-Hunter__bug-bounty` | `agentic-bug-hunter-bug-bounty` |
| `Agentic-Bug-Hunter__web2-recon` | `agentic-bug-hunter-web2-recon` |
| `a1-copilot` | `a1-copilot` |
| `a2-cloudflare` | `a2-cloudflare` |
| `agent-skills-security` | `agent-skills-security` |
| `ai-red-teaming` | `ai-red-teaming` |
| `auditing-mcp-servers-for-tool-poisoning` | `auditing-mcp-servers-for-tool-poisoning` |
| `bug-bounty` | `bug-bounty` |
| `bug-bounty-methodology` | `bug-bounty-methodology` |
| `bugcrowd-reporting` | `bugcrowd-reporting` |
| `continuous-llm-red-teaming-with-promptfoo` | `continuous-llm-red-teaming-with-promptfoo` |
| `copilot-mcp-implementation-security-review` | `copilot-mcp-implementation-security-review` |
| `copilot-mcp-security-audit` | `copilot-mcp-security-audit` |
| `detecting-indirect-prompt-injection` | `detecting-indirect-prompt-injection` |
| `hack-skills__api-auth-and-jwt-abuse` | `hack-skills-api-auth-and-jwt-abuse` |
| `hack-skills__api-authorization-and-bola` | `hack-skills-api-authorization-and-bola` |
| `hack-skills__authbypass-authentication-flaws` | `hack-skills-authbypass-authentication-flaws` |
| `hack-skills__business-logic-vuln` | `hack-skills-business-logic-vuln` |
| `hack-skills__business-logic-vulnerabilities` | `hack-skills-business-logic-vulnerabilities` |
| `hack-skills__clickjacking` | `hack-skills-clickjacking` |
| `hack-skills__cmdi-command-injection` | `hack-skills-cmdi-command-injection` |
| `hack-skills__cors-cross-origin-misconfiguration` | `hack-skills-cors-cross-origin-misconfiguration` |
| `hack-skills__csrf-cross-site-request-forgery` | `hack-skills-csrf-cross-site-request-forgery` |
| `hack-skills__graphql-and-hidden-parameters` | `hack-skills-graphql-and-hidden-parameters` |
| `hack-skills__idor-broken-object-authorization` | `hack-skills-idor-broken-object-authorization` |
| `hack-skills__jwt-oauth-token-attacks` | `hack-skills-jwt-oauth-token-attacks` |
| `hack-skills__open-redirect` | `hack-skills-open-redirect` |
| `hack-skills__prototype-pollution` | `hack-skills-prototype-pollution` |
| `hack-skills__prototype-pollution-advanced` | `hack-skills-prototype-pollution-advanced` |
| `hack-skills__recon-and-methodology` | `hack-skills-recon-and-methodology` |
| `hack-skills__recon-for-sec` | `hack-skills-recon-for-sec` |
| `hack-skills__request-smuggling` | `hack-skills-request-smuggling` |
| `hack-skills__sqli-sql-injection` | `hack-skills-sqli-sql-injection` |
| `hack-skills__ssrf-server-side-request-forgery` | `hack-skills-ssrf-server-side-request-forgery` |
| `hack-skills__ssti-server-side-template-injection` | `hack-skills-ssti-server-side-template-injection` |
| `hack-skills__xss-cross-site-scripting` | `hack-skills-xss-cross-site-scripting` |
| `hack-skills__xxe-xml-external-entity` | `hack-skills-xxe-xml-external-entity` |
| `hunt-api-misconfig` | `hunt-api-misconfig` |
| `hunt-aspnet` | `hunt-aspnet` |
| `hunt-ato` | `hunt-ato` |
| `hunt-auth-bypass` | `hunt-auth-bypass` |
| `hunt-broken-function-level-auth` | `hunt-broken-function-level-auth` |
| `hunt-brute-force` | `hunt-brute-force` |
| `hunt-business-logic` | `hunt-business-logic` |
| `hunt-cache-poison` | `hunt-cache-poison` |
| `hunt-cache-poisoning` | `hunt-cache-poisoning` |
| `hunt-captcha-bypass` | `hunt-captcha-bypass` |
| `hunt-cicd` | `hunt-cicd` |
| `hunt-clickjacking` | `hunt-clickjacking` |
| `hunt-cloud-misconfig` | `hunt-cloud-misconfig` |
| `hunt-command-injection` | `hunt-command-injection` |
| `hunt-cors` | `hunt-cors` |
| `hunt-csrf` | `hunt-csrf` |
| `hunt-deserialization` | `hunt-deserialization` |
| `hunt-dispatch` | `hunt-dispatch` |
| `hunt-django` | `hunt-django` |
| `hunt-dom` | `hunt-dom` |
| `hunt-exceptional-conditions` | `hunt-exceptional-conditions` |
| `hunt-fastapi` | `hunt-fastapi` |
| `hunt-file-upload` | `hunt-file-upload` |
| `hunt-fintech-graphql` | `hunt-fintech-graphql` |
| `hunt-firebase` | `hunt-firebase` |
| `hunt-forgot-password` | `hunt-forgot-password` |
| `hunt-graphql` | `hunt-graphql` |
| `hunt-grpc` | `hunt-grpc` |
| `hunt-host-header` | `hunt-host-header` |
| `hunt-html-injection` | `hunt-html-injection` |
| `hunt-http-smuggling` | `hunt-http-smuggling` |
| `hunt-idor` | `hunt-idor` |
| `hunt-information-disclosure` | `hunt-information-disclosure` |
| `hunt-jwt-crypto` | `hunt-jwt-crypto` |
| `hunt-k8s` | `hunt-k8s` |
| `hunt-laravel` | `hunt-laravel` |
| `hunt-ldap` | `hunt-ldap` |
| `hunt-lfi` | `hunt-lfi` |
| `hunt-llm-ai` | `hunt-llm-ai` |
| `hunt-mass-assignment` | `hunt-mass-assignment` |
| `hunt-mcp-security` | `hunt-mcp-security` |
| `hunt-metrics-exposure` | `hunt-metrics-exposure` |
| `hunt-mfa-bypass` | `hunt-mfa-bypass` |
| `hunt-misc` | `hunt-misc` |
| `hunt-nestjs` | `hunt-nestjs` |
| `hunt-nextjs` | `hunt-nextjs` |
| `hunt-nodejs` | `hunt-nodejs` |
| `hunt-nodejs-permission-bypass` | `hunt-nodejs-permission-bypass` |
| `hunt-nosqli` | `hunt-nosqli` |
| `hunt-ntlm-info` | `hunt-ntlm-info` |
| `hunt-oauth` | `hunt-oauth` |
| `hunt-open-redirect` | `hunt-open-redirect` |
| `hunt-path-traversal` | `hunt-path-traversal` |
| `hunt-prototype-pollution` | `hunt-prototype-pollution` |
| `hunt-race-condition` | `hunt-race-condition` |
| `hunt-rag-vector` | `hunt-rag-vector` |
| `hunt-rce` | `hunt-rce` |
| `hunt-request-smuggling` | `hunt-request-smuggling` |
| `hunt-saml` | `hunt-saml` |
| `hunt-schema-enumeration` | `hunt-schema-enumeration` |
| `hunt-session` | `hunt-session` |
| `hunt-shadow-api` | `hunt-shadow-api` |
| `hunt-sharepoint` | `hunt-sharepoint` |
| `hunt-source-leak` | `hunt-source-leak` |
| `hunt-spa-api` | `hunt-spa-api` |
| `hunt-springboot` | `hunt-springboot` |
| `hunt-sqli` | `hunt-sqli` |
| `hunt-ssrf` | `hunt-ssrf` |
| `hunt-ssti` | `hunt-ssti` |
| `hunt-subdomain` | `hunt-subdomain` |
| `hunt-supabase` | `hunt-supabase` |
| `hunt-tls-network` | `hunt-tls-network` |
| `hunt-websocket` | `hunt-websocket` |
| `hunt-wordpress` | `hunt-wordpress` |
| `hunt-write-gap` | `hunt-write-gap` |
| `hunt-xss` | `hunt-xss` |
| `hunt-xxe` | `hunt-xxe` |
| `llm-prompt-injection` | `llm-prompt-injection` |
| `mcp-server-audit` | `mcp-server-audit` |
| `model-supply-chain-security` | `model-supply-chain-security` |
| `orchestrating-llm-attacks-with-pyrit` | `orchestrating-llm-attacks-with-pyrit` |
| `prompt-injection` | `prompt-injection` |
| `prompt-injection-defense` | `prompt-injection-defense` |
| `red-teaming-llms-with-garak` | `red-teaming-llms-with-garak` |
| `testing-prompt-injection-in-rag-pipelines` | `testing-prompt-injection-in-rag-pipelines` |

## 未导入范围

`offensive-*`（79）、编号 01–22 与 sNN/cszh/cyberskills/hfh/secskills 副本、P1/P2 逆向/固件/无线/蓝队/GRC/OT 等暂未导入；分析报告见工作区 `生蚝破甲3_技能包_对比报告.md`。

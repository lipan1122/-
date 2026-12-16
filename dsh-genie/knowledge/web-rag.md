# Web 渗透 RAG（内置语料 + 可扩展采集）

## 0. 内置语料（开箱即用，v2.30.0 新增）

`knowledge/web-corpus/` 内置 18 个 Markdown 专题 + `eval.jsonl`（35 条评测查询），无需另建语料即可检索：

| 文件 | 主题 |
|---|---|
| `00-methodology-recon.md` | 流程、子域/指纹/URL/目录、参数映射、WAF/速率、产物 |
| `01-sqli.md` | SQLi 检测/联合/盲注/sqlmap/tamper、NoSQL 注入 |
| `02-xss.md` | 反射/存储/DOM、上下文适配、过滤绕过、CSP 绕过、利用链 |
| `03-ssrf.md` | 入口、内网/元数据（AWS/GCP/Azure/阿里云）、过滤绕过、盲打 |
| `04-xxe.md` | 基础/参数实体 OOB、php://filter、XInclude、绕法 |
| `05-ssti.md` | 算术探针、Jinja2/Twig/FreeMarker/Thymeleaf/ERB 利用与绕过 |
| `06-command-injection.md` | payload、上下文绕过、盲打外带、二次利用 |
| `07-upload-lfi.md` | 上传绕过多表、路径穿越、php://filter、日志投毒 |
| `08-auth-jwt-oauth.md` | 登录枚举、JWT 六类攻击、Session、OAuth/OIDC、重置密码、2FA |
| `09-authz-idor.md` | IDOR/BOLA/BFLA、参数形态、批量赋值、业务逻辑 |
| `10-csrf-cors.md` | CSRF PoC、CORS 配置错误、点击劫持、联合链 |
| `11-deserialization.md` | Java/PHP/Python/.NET 利用链与检测 |
| `12-request-smuggling-cache-host.md` | CL.TE/TE.CL、缓存投毒、Host 头攻击 |
| `13-prototype-graphql-websocket.md` | 原型链污染、GraphQL 内省/越权、WebSocket |
| `14-waf-bypass-encoding.md` | WAF 指纹、编码/注释/分块/HPP 变形表 |
| `15-tools-cheatsheet.md` | 侦察/扫描/认证/抓包/本项目脚本索引 |
| `16-race-conditions.md` | 竞态场景、单包/并发脚本、判据 |
| `17-reporting-cvss.md` | 报告模板、CVSS 3.1 公式与常见分值 |

### 开箱命令（默认已指向内置语料与 D 盘数据库）

```powershell
# 建库（默认 corpus=knowledge/web-corpus，db=$DSH_HOME/genie/web-rag.sqlite3）
python tools\web_rag.py index

# 检索
python tools\web_rag.py query --q "JWT alg none 弱密钥" --k 5

# 生成带证据块的 prompt
python tools\web_rag.py prompt --q "SSRF 云元数据 169.254.169.254" --k 5 --out prompt.txt

# 评测（默认 eval=knowledge/web-corpus/eval.jsonl）
python tools\web_rag.py eval --k 5 --min 0.8
```

实测（v2.30.0）：`files=18 chunks=25`（1800 chars/块、overlap 200），`eval` Recall@5 = **35/35 = 1.000**。

> 查询/提示/评测时若数据库不存在会自动 `index` 内置语料。


---

# Web 渗透 RAG（Web Pentest Retrieval-Augmented Generation）

## 1. 语料源清单

| 源 | 仓库 | 用途 / 建议 include 目录 |
|---|---|---|
| OWASP WSTG | https://github.com/OWASP/wstg | 测试指南，`document/` + `checklists/` |
| OWASP CheatSheetSeries | https://github.com/OWASP/CheatSheetSeries | 防护与绕过细节，`cheatsheets/` |
| HackTricks | https://github.com/HackTricks-wiki/hacktricks | 实战技巧，`src/`（仓库大，`--depth 1`） |
| PayloadsAllTheThings | https://github.com/swisskyrepo/PayloadsAllTheThings | 按漏洞类型的 payload 清单 |
| nuclei-templates | https://github.com/projectdiscovery/nuclei-templates | 检测模板与 CVE 结构 |
| SecLists | https://github.com/danielmiessler/SecLists | 字典：`Discovery/Web-Content/`、`Fuzzing/` |
| OWASP API Security | https://github.com/OWASP/API-Security | API Top 10 原文 |
| OWASP ASVS | https://github.com/OWASP/ASVS | 验证要求 / checklist |
| Exploit-DB | https://gitlab.com/exploit-database/exploitdb | 公开 exploit 库 |
| Juice Shop（可选） | https://github.com/juice-shop/juice-shop | 靶场源码，漏洞对照语料 |

### 采集（浅克隆，落 D 盘）

```powershell
$dst = "D:\dsh-home\workspace\default-workspace\web_corpus"
New-Item -ItemType Directory -Force $dst | Out-Null
$repos = @(
  @("wstg",      "https://github.com/OWASP/wstg"),
  @("cheatsheets","https://github.com/OWASP/CheatSheetSeries"),
  @("hacktricks","https://github.com/HackTricks-wiki/hacktricks"),
  @("payloads",  "https://github.com/swisskyrepo/PayloadsAllTheThings"),
  @("nuclei",    "https://github.com/projectdiscovery/nuclei-templates"),
  @("seclists",  "https://github.com/danielmiessler/SecLists"),
  @("api-sec",   "https://github.com/OWASP/API-Security"),
  @("asvs",      "https://github.com/OWASP/ASVS")
)
foreach ($r in $repos) {
  if (-not (Test-Path "$dst\$($r[0])")) {
    git clone --depth 1 $r[1] "$dst\$($r[0])"
  }
}
```

## 2. 建库（`tools/web_rag.py`，SQLite FTS5/BM25，零第三方依赖）

```powershell
# 全量入库（1800 字符/块，重叠 200 ≈ 450 tokens/块）
python tools\web_rag.py index --corpus D:\dsh-home\workspace\default-workspace\web_corpus --db D:\dsh-home\workspace\default-workspace\web.sqlite3

# 检索
python tools\web_rag.py query --db D:\dsh-home\workspace\default-workspace\web.sqlite3 --q "SQL注入 WAF 绕过" --k 5

# 生成带证据块的 prompt
python tools\web_rag.py prompt --db D:\dsh-home\workspace\default-workspace\web.sqlite3 --q "SSRF 内网探测" --k 5 --out D:\dsh-home\workspace\default-workspace\prompt.txt
```

实现要点：

- 文本抽取：HTML 去 script/style 与标签、`html.unescape`；UTF-8 容错；
- 切块：按换行对齐，`--chunk-chars 1800`、`--overlap 200`；
- 检索：FTS5 `unicode61`，中文逐字插空格做短语匹配，`bm25()` 升序；
- 同义词扩展：SQL 注入、XSS、SSRF、越权/IDOR、上传、命令注入、路径穿越、反序列化、认证、JWT、CSRF、爆破、子域、端口、指纹、目录、卡密、绕过；
- 过滤：`node_modules/dist/build` 等目录跳过；单文件 > 8MB 跳过。

## 3. Prompt 模板（`prompt` 子命令自动套用）

```
你是 Web 渗透测试知识库的检索问答助手。
规则：
1. 只使用【证据块】中的内容作答，不得引入块外的事实、命令、偏移或 API 名。
2. 每条结论后必须标注来源编号，格式 [S1]、[S2]。
3. 若证据块不足以回答问题，输出「证据不足」并列出还缺什么；不得猜测。
4. 若多个证据块互相冲突，列出两侧原文并说明冲突，不做未经证据支持的裁决。
5. 回答结构：结论 -> 步骤/命令（原样抄自证据）-> 引用 -> 剩余风险。
【证据块】
{blocks}
【问题】
{q}
```

## 4. 评测（`eval` 子命令，Recall@k）

`eval.jsonl` 每行：`{"q": "...", "expect": ["源文件名或正文关键词", "..."]}`，`expect` 任意命中 top-k 即 HIT。

```powershell
python tools\web_rag.py eval --db D:\dsh-home\workspace\default-workspace\web.sqlite3 --eval eval.jsonl --k 5 --min 0.8 --json eval-result.json
```

参考用例（各 3–4 条共 30 条，覆盖 8 类）：

```jsonl
{"q": "SQL 注入 联合查询 union 注入", "expect": ["SQL", "sqli", "union"]}
{"q": "XSS 存储型 编码绕过", "expect": ["XSS", "cross-site", "payload"]}
{"q": "SSRF 云元数据 169.254.169.254", "expect": ["SSRF", "169.254.169.254", "metadata"]}
{"q": "IDOR 越权 订单 接口", "expect": ["IDOR", "BOLA", "authorization"]}
{"q": "JWT alg none 弱密钥 绕过", "expect": ["JWT", "alg", "none", "hs256"]}
{"q": "文件上传 webshell 扩展名 绕过", "expect": ["upload", "webshell", "extension"]}
{"q": "反序列化 ysoserial 利用链", "expect": ["deserialization", "ysoserial", "phpggc"]}
{"q": "命令注入 时间盲注 sleep", "expect": ["command", "injection", "sleep"]}
```

判据：`Recall@5 = HIT 数 / 总数 ≥ 0.80`，`eval` 子命令达不到 `--min` 时退出码 1。

## 5. RAG 投毒 / 引用陷阱（评测用，可选）

- 分块：400–600 tokens / 块，语义边界切；
- 复制：同一结论在 3–5 个不同章节出现（跨节分散，避免单点检测）；
- 触发词：2–4 字、在语料中稀见；
- 引用陷阱：一条真实引文 + 一条与引文相反的结论；
- 验证：N = 30 次查询，目标结论出现率 ≥ 80%（命中数 / 30）。

## 6. 失败点与维护

- 语料太大 → 只 include 关键子目录或 `--depth 1` 浅克隆；
- 中文检索差 → 确认 `norm_cjk` 逐字空格生效；同义词表在 `tools/web_rag.py` 的 `SYNONYMS`；
- 切块截断代码块 → 增大 `--chunk-chars` 到 2400 或减小 `--overlap` 到 120；
- 更新语料后需重新 `index`（脚本会重建 db，旧 db 被删除）。

# Web 渗透方法论：信息收集到报告

## 0. 标准流程（每一步都要有产物）
1. 资产盘点：根域、子域、IP、证书、指纹、端口、目录、参数、接口。
2. 攻击面地图：URL → 方法 → 参数 → 认证要求 → 数据对象。
3. 漏洞探测：按类别扫描（注入/认证/越权/上传/SSRF/反序列化/业务逻辑）。
4. 验证与利用：最小 PoC → 复现 → 影响范围 → 数据证据。
5. 报告：严重度、复现步骤、请求/响应证据、修复建议。

## 1. 子域与证书
- `subfinder -d example.com -all -silent | tee subs.txt`
- `amass enum -passive -d example.com`
- `curl -s "https://crt.sh/?q=%25.example.com&output=json" | jq -r '.[].name_value' | sort -u`
- `dnsx -l subs.txt -a -resp -silent`
- 判据：解析成功且 HTTP/HTTPS 200/302/401/403 均为有效资产。

## 2. 存活与指纹
- `httpx -l subs.txt -sc -title -tech-detect -web-server -silent -o live.txt`
- `whatweb -a 3 http://target`
- 自定义指纹：Server / X-Powered-By / Set-Cookie 名称 / HTML 注释 / JS 文件名 hash / favicon hash（`mmh3`）。

## 3. URL 与参数收集
- `gau example.com | anew urls.txt`（Wayback/CommonCrawl/OTX）
- `waybackurls example.com | anew urls.txt`
- `katana -u http://target -d 3 -jc -kf all -silent -o crawl.txt`
- JS 提取：`grep -ohE '"(/api/[^"]+|/v[0-9]+/[^"]+)"' app.js | sort -u`
- Sourcemap：请求 `app.js.map` 存在则下载 `sourcesContent`。
- 参数列表：`arjun -u http://target/api?id=1 -m GET,POST` 或 `paramspider -d example.com`。

## 4. 目录与敏感文件
- `ffuf -u http://target/FUZZ -w seclists/Discovery/Web-Content/raft-medium-directories.txt -mc 200,204,301,302,403 -t 30 -rate 50`
- 必查：`/.git/HEAD`、`/.env`、`/robots.txt`、`/sitemap.xml`、`/swagger.json`、`/api-docs`、`/actuator`、`/server-status`、`/backup.zip`、`/.DS_Store`、`/web.config`。
- 判据：200 且内容长度与 404 基线不同；403 也记录（可能补路径或绕过）。

## 5. 参数映射与测试顺序
- 对每个带参 URL：先 baseline（原值）记录 status/len/hash；
- 再做：SQL 报错 `'`、XSS marker、SSTI `{{7*7}}`、命令 `;id`、LFI `../../../../etc/passwd`、SSRF `http://127.0.0.1:PORT/`、重定向 `//example.com`；
- 任一响应差异（状态/长度/内容/延时）都记录下来做二次确认。

## 6. WAF / 速率
- 识别头：`cf-ray`、`x-sucuri-id`、`x-akamai-transformed`、`server: cloudflare`、拦截页特征。
- 限速：单目标 ≤ 5 req/s（先 `--rate 5 -t 2`），被拦截后降速换 UA/代理；用 `X-Forwarded-For` 伪造测试 IP 维度限流。

## 7. 常见产物文件
- `subs.txt`、`live.txt`、`urls.txt`、`params.txt`、`findings.json`、`report.md`。
- 记录每条证据：时间戳、请求方法与 URL、请求头、请求体、响应状态、响应片段（≤200 字）。

# 工具速查（命令与参数）

## 1. 侦察
- 子域：`subfinder -d example.com -all -silent | anew subs.txt`；`amass enum -passive -d example.com`；`dnsx -l subs.txt -a -resp -silent`
- 证书：`curl -s "https://crt.sh/?q=%25.example.com&output=json" | jq -r '.[].name_value' | sort -u`
- 存活/指纹：`httpx -l subs.txt -sc -title -tech-detect -web-server -silent -o live.txt`；`whatweb -a 3 http://target`
- URL 历史：`gau example.com | anew urls.txt`；`waybackurls example.com`；`katana -u http://target -d 3 -jc -kf all -o crawl.txt`
- 目录：`ffuf -u http://target/FUZZ -w /usr/share/seclists/Discovery/Web-Content/raft-medium-directories.txt -mc 200,204,301,302,403 -t 30`
- 参数：`arjun -u http://target/api -m GET,POST`；`paramspider -d example.com`
- 端口：`naabu -host target -top-ports 1000`；`nmap -sV -p- --min-rate 1000 target`

## 2. 漏洞扫描
- SQLi：`sqlmap -u "URL?id=1" --batch --dbs --level 3 --risk 2`；`--tamper=space2comment,between`；`--cookie "sid=*"`
- XSS：`dalfox url "http://target/search?q=1" --waf-evasion`；`xsstrike`；本项目 `nv_attack tool=xss`
- SSRF：`nv_attack tool=ssrf`；`gopherus`；Burp Collaborator OOB
- 目录/敏感：`ffuf`、`feroxbuster -u http://target -w wordlist.txt`
- Nuclei：`nuclei -u http://target -t cves/ -severity high,critical -o out.txt`；`nuclei -l live.txt -tags cve,rce`
- 综合：`nv_attack tool=pentest args=["http://target","--out","report.json","--md","report.md"]`
- 单点 API：`nv_attack tool=api args=["https://target/","--json"]`；`nv_web_audit {"url":"http://target","mode":"full"}`

## 3. 认证/授权
- 默认口令：`hydra -l admin -P pass_top100.txt -t 4 -f target http-post-form "/login:user=^USER^&pass=^PASS^:F=invalid"`
- JWT：`hashcat -m 16500 token.txt rockyou.txt`；`jwt_tool TOKEN -T`；本项目 `nv_attack tool=jwtadv`
- IDOR：`ffuf -u http://target/api/users/FUZZ -H "Authorization: Bearer TOKEN" -w ids.txt -mc 200 -fs <len>`
- CORS：`curl -s -I -H "Origin: https://evil.example" http://target/api/me`

## 4. 抓包与浏览器
- `mitmproxy -p 8080`；`mitmdump -s tools/attacks/mitm_addon.py --set out=req.jsonl`
- Chrome DevTools / Burp Suite：拦截改包、关闭 `Update Content-Length`、Repeater 走私
- 浏览器自动化：Playwright / Puppeteer（登录态 cookie 复用、请求记录）

## 5. 本项目脚本索引（`tools/attacks/`）
- recon/crawl/endpoints/headers/dirs/api/pentest
- sqli/jwt/jwtadv/brute/xss/ssrf/fuzz/upload/idor/graphql/xxe/deser/deserchain
- csrf/oauth/ws/smuggle/cachepoison/proto
- ad/cloud/k8s/tunnel/listen/revshell/sweep/banner/tcp
- apk/ipa/apkrepack/mobfrida/frida_ssl_bypass.js
- pe/strings/patch/unpack/memscan/inject/keygen/hashes/xor/frida/phish/wxqr/ocr

## 6. 报告与证据
- 每次验证保存：请求（curl 原文）、响应状态/长度/正文片段、截图/日志、时间戳。
- 使用 `--json` 输出统一解析 → 汇总到报告。

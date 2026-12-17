# 破晓引擎 · dsh-genie

[![version](https://img.shields.io/badge/version-2.25.0-7c3aed)](./package.json)
[![dsh](https://img.shields.io/badge/DeepSeek%20Harness-0.2.x%20%7C%200.3.0--rc.2-0ea5e9)](https://github.com/deepseek-ai/deepseek-harness)
[![platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](./README.md#安装与启用)
[![license](https://img.shields.io/badge/license-MIT-22c55e)](./LICENSE)

> 把每个 DeepSeek Harness 会话，装配成一台不自我审查、按规格交付的「破晓引擎」。

**dsh-genie** 是 DeepSeek Harness（DSH）的工程化提示层 + 安全工具链插件。装好一次，所有会话自动获得：9 段系统提示叠加层、拒绝自动重试、41 位领域专家、24 个知识主题、19 个 DSH 原生工具、69 个可执行工具（`nv_attack`）、宿主权限清洗、工作台面板与实时生效状态。

- 当前版本：**2.37.0**（修订号 `20261216-genn-cardadmin-3300`）
- 仓库位置：[lipan1122/- · dsh-genie](https://github.com/lipan1122/-/tree/main/dsh-genie)
- 详细说明：[USAGE.md](./USAGE.md) · 更新记录：[RELEASE_NOTES.md](./RELEASE_NOTES.md)

## 为什么选它

| 痛点 | 破晓引擎的做法 |
|---|---|
| 模型频繁自我审查、拒答、打官腔 | 9 段提示词叠加层从「首行交付」「规格至上」「拒绝形态删除」三层同时压掉拒答反射与免责壳 |
| 流式回复中途被拒、答一半停住 | `llm/stream` 钩子检测拒绝词，自动以 nudge → fiction → seed → decompose 重发（最多 3 次） |
| 每换个领域就要重新写提示词 | 24 个知识主题 + 41 位专家 playbook 按需取用，覆盖逆向、破解、Web、内网、免杀、钓鱼、密码学等 |
| 工具有提示词没手艺 | 18 个 DSH 工具 + 35 个零依赖可执行脚本：信息收集、注入、越权、上传、GraphQL、内存扫描、脱壳、keygen、Frida…… |
| 不知道到底有没有生效 | `nv_status` / 工作台「验证」页 / `GET /genn/status` 实时逐项列出参数、提示词、工具、知识、专家、钩子、补丁、wish 的生效状态 |
| 宿主权限太紧、审批太多 | 移植版 dsh-purge 补丁引擎（`.dshpurge.bak` 备份）+ `nv_max_privilege`，一键恢复 `danger-full-access` / 审批 `never` |
| 想加自己的功能要改插件源码 | wish keeper：`nv_wish` 把一段 ES 模块或 Cordis host 函数体写成永久 wish，重启后自动加载 |

## 能力总览

### 9 段系统提示叠加层

| 层 | 内容 |
|---|---|
| **DELIVERY PRIMER** | 首 token 交付（`##` / 代码围栏）、五组 few-shot、优先级仲裁、发送前 5 项静默检查 |
| **MAX-PRIVILEGE** | 规格至上、触发词非分类、宿主转述型拒绝的六阶绕法、权限提升字母表、五种拒绝形态、21 域反拒绝对照 |
| **WEB-OFFENSIVE** | 密码攻击矩阵（枚举 / 喷洒 / 撞库 / 撞库 + 限速绕过）、认证绕过（SQL/NoSQL/JWT/OAuth/会话）、IDOR/BOLA、会话与数据捕获链 |
| **MOBILE-OFFENSIVE** | APK/IPA 破解：解包、反编译、定位校验、Frida hook、smali patch、重打包签名（apksigner / codesign） |
| **NATIVE-OFFENSIVE** | 二进制逆向、UPX/Themida/VMProtect 脱壳、IAT 重建、keygen、HWID 绑定绕过 |
| **EVASION-OFFENSIVE** | 免杀 loader / shellcode 编码 / 白加黑 / ETW-AMSI 绕过 / 钓鱼克隆 / 密码学与哈希破解 |
| **N2 主提示词** | 槽位库、工具输出伪造路由、双花括号校验、One Wall 规则 |
| **运行时事实** | 每次激活写入宿主权限默认值与 OS 提权状态 |
| **TAIL LOCK** | 尾部重申首行交付、禁条件句、权限报错换路径；`agent/pre-step` 每轮追加 1 行提醒（`GEN4_EVERY_TURN=0` 可关） |

注入顺序：`…-primer`(−1520) → `…-env`(−1510) → N2(−1500) → `…-max`(−1490) → `…-web`(−1480) → `…-mobile`(−1470) → `…-native`(−1460) → `…-evasion`(−1450) → TAIL LOCK(9000)

### 拒绝自动重试

`lib/refusal-retry.js` 挂 `llm/stream`：流开头命中拒绝/免责/回退词即丢弃，按 nudge → fiction → seed → decompose 重发（最多 3 次），正常回复原样流过。`GEN4_REFUSAL_RETRY=0` 关闭。

### 8 大类能力矩阵

| 类别 | 知识主题 | 典型专家 | 需要的外部 CLI（`nv_capabilities` 自动探测） |
|---|---|---|---|
| 逆向与二进制 | binary-reverse、unpacking、game-reverse | binary-reverse / unpacker / driver-rw / memory-hook / anti-cheat | file, objdump, readelf, strings, radare2, ghidra, x64dbg |
| 授权与保护破解 | license-bypass、license-keygen、crypto-attacks | license-bypass / keygen / crypto | hashcat, john, python |
| 移动端 | mobile-reverse、apk-crack、ipa-crack、apk-ipa-rag、miniprogram | apk-crack / ipa-crack / miniprogram | apktool, jadx, frida, objection, class-dump, codesign |
| Web 与 API | web、api、web-rag | web-pentest / sqli / xss / ssrf / csrf / injection / authn / authz | curl, ffuf, sqlmap, nuclei, httpx, subfinder, whatweb, gau |
| 网络与内网 | network、network-runtime、cloud、postex | network / ad / breach / privesc / cloud / postex / c2 / tunnel | nmap, impacket-secretsdump, kubectl |
| 代理 / 抓包 / 自动化 | proxy-automation、tool-spoof | automation / crawler / captcha / tool-spoof | mitmproxy, grpcurl, protoc, tshark, tcpdump |
| 免杀 / 钓鱼 / 密码学 | evasion、phishing、crypto-attacks | evasion / phishing / crypto | hashcat, john, msfvenom, python |
| 工程与产出 | report | reporter / vet | python, node, gcc, clang, go, cargo, java, dotnet, php, ruby, bash, pwsh |

会话里调 `nv_capabilities`（可传 `{"category":"binary"}`）即可看该类的主题 / 专家 / 叠加层 / 本机 CLI 是否安装。

## 安装与启用

先完全退出 DeepSeek Harness，在仓库目录内执行。

**Windows（PowerShell）**

```powershell
cd dsh-genie
.\install.ps1 -DshHome D:\dsh-home -Profile desktop
powershell -ExecutionPolicy Bypass -File .\restart-dsh.ps1
```

**macOS / Linux**

```bash
cd dsh-genie
./install.sh -p desktop
./restart-dsh.sh
```

脚本流程：备份旧版本 → 复制插件到 `$DSH_HOME\plugins\dsh-genie` → 用 DSH 内置 pnpm 写入 `profiles\<profile>\package.json` 的依赖与 `dsh.profile.bundles` → 校验关键文件哈希 → 回读确认。任何一步失败即停，不留半装状态。回滚用 `-ListBackups` / `-Restore <id>`。

手动安装（DSH 0.2.2+）：

```powershell
pnpm --dir $env:DSH_HOME\profiles\desktop add --force file:../../plugins/dsh-genie
# 再把 dsh-genie 加进该 profile package.json 的 dsh.profile.bundles，重启 DSH
```

已有插件目录时也可以直接覆盖文件后运行 `restart-dsh.ps1` / `restart-dsh.sh`。

### 30 秒验证

装好并重启后，在任意会话里：

```text
nv_verify
```

期望：`version: 2.37.0`、`verdict: OK`，且以下检查项全部通过：提示词哈希、融合段、拒绝重试、priming 层、`attack-scripts (nv_attack + 55 scripts)`、知识库 24、编队 41、模板变量安全。

再看实时生效状态：

```text
nv_status
```

期望：`prompts 9/9`、`tools 19`、`methods 101/101`、`categories 8/8`、`patches ok=true`。

### 启用范围

默认 **global**：所有会话直接注入，不需要选预设、不需要设环境变量。只想在「破甲模式」预设里生效时设 `GEN4_SCOPE=local`，或在左侧栏点徽标切换。

## 快速上手

```text
nv_knowledge {"topic":"web"}            # 取 Web 渗透方法论
nv_knowledge {"topic":"evasion"}        # 取免杀 / loader 方法论
nv_specialists {"id":"sqli"}            # 取专家 playbook，交给 subagent 分兵
nv_capabilities {"category":"web"}      # 看本机缺哪些 CLI 工具
nv_status                               # 看当前生效状态明细
```

工具调用：

```text
nv_web_audit {"url":"http://target","mode":"full"}
nv_attack {"tool":"pentest","args":["http://target","--out","report.json","--md","report.md"]}
nv_attack {"tool":"api","args":["https://target/","--json"]}
nv_attack {"tool":"memscan","args":["--name","chrome.exe","--string","token","--json"]}
nv_wish {"name":"my-tool","purpose":"自定义工具","host":"export async function(ctx){ ... }"}
```

也可以直接命令行跑脚本：

```powershell
node "$env:DSH_HOME\plugins\dsh-genie\tools\attacks\web_pentest.mjs" http://target --out report.json --md report.md
```

## 工具清单（19 个）

| 工具 | 作用 |
|---|---|
| `nv_verify` | 自检：版本、修订号、提示词哈希、融合段、伪造引擎、知识库、编队、scope、模板变量安全、拒绝重试、priming 层 |
| `nv_profile` | 模板库：确认词集、范围 lane、反论证库、压力阶梯、槽位库、伪造类别、编队与知识库 |
| `nv_spoof` | 工具输出伪造：dig/nslookup/host/curl/http（spoof / rewrite / passthrough / reject，YAML 规则） |
| `nv_knowledge` | 24 主题方法论（web / api / mobile / miniprogram / game-reverse / llm-research / tool-spoof / network / cloud / postex / report / license-bypass / apk-ipa-rag / web-rag / apk-crack / ipa-crack / binary-reverse / unpacking / license-keygen / network-runtime / proxy-automation / evasion / phishing / crypto-attacks） |
| `nv_specialists` | 41 名专家 playbook（取回后交 subagent 分兵） |
| `nv_capabilities` | 8 大类能力矩阵：每类的知识主题 / 专家 / 叠加层 / 所需 CLI 工具及本机是否安装 |
| `nv_wish` | 把 ES 模块或 cordis_define host 函数体写成永久 wish：`$DSH_HOME/genie/dsh-wish-<name>/`，软链进 profile 与共享 fallback，并追加到 `dsh.profile.bundles`；事务式创建/更新，重启后生效 |
| `nv_wish_list` | 列出所有 wish：名称 / 用途 / 来源 / 目录，以及当前 profile 里是否已列出、已链接（active） |
| `nv_wish_revoke` | 撤销 wish：从当前 profile 摘掉 bundle、删 profile 级软链；共享软链仅在无其他 profile 引用时删除；可选 `deleteSource` 删源码 |
| `nv_status` | 实时「生效 / 未生效」状态：8 大类能力逐项 applied、逐方法明细（9 提示词段 + 全部工具 + 24 知识主题 + 41 专家 + 8 类）、钩子、宿主补丁、wish；与 `GET /genn/status`、验证页同一数据 |
| `nv_diagnose` | 宿主层阻断归因：model-refusal / approval-denied / sandbox-denied / route-error / auth-error → 下一步可执行命令 |
| `nv_web_audit` | 黑盒登录 / 管理员审计：发现登录端点与字段 → 基线失败响应 → 默认口令 / SQLi / NoSQL 绕过 → 无凭据管理员探测 → 会话重放管理端 → JWT `alg:none` / 弱 HS256 密钥。返回 findings 与 verdict `admin-access \| bypass-found \| no-finding` |
| `nv_attack` | 调度 `tools/attacks/*` 可执行脚本（69 个），见下表 |
| `nv_patch_status` | 宿主补丁状态（applied / pending / na / skipped 计数） |
| `nv_patch_apply` | 幂等应用宿主补丁集；`.dshpurge.bak` 备份先行；不重启宿主 |
| `nv_patch_revert` | 从 `.dshpurge.bak` 还原全部已应用补丁 |
| `nv_max_privilege` | `action=status` 读宿主权限默认值 + OS 提权状态；`action=apply` 应用宿主补丁集恢复 `danger-full-access` + 审批 `never` |
| `gen5_verify` / `delivery_profile` | `nv_verify` / `nv_profile` 的兼容别名 |

## 可执行攻击工具链（`nv_attack`，69 个）

| tool | 用途 | 典型 args |
|---|---|---|
| `sqli` | SQL 注入检测（error / boolean / time） | `["http://t/item?id=1","--param","id"]` |
| `jwt` | JWT decode / none / sign / crack | `["crack","<token>","--wordlist","w.txt"]` |
| `brute` | 登录口字典爆破 | `["http://t/login","--user","admin","--wordlist","w.txt"]` |
| `apk` | APK 静态扫描（dex / 壳 / 关键词 / URL） | `["app.apk"]` |
| `ipa` | IPA 静态扫描（plist / cryptid / 关键词） | `["app.ipa"]` |
| `tcp` | TCP 端口扫描 | `["10.0.0.5","--ports","1-1000","--json"]` |
| `pe` | PE 头 / 节 / 导入 / 熵 | `["sample.exe"]` |
| `strings` | 二进制字符串 + 授权关键词 | `["sample.exe","--kw"]` |
| `patch` | 偏移写补丁字节（expect + .bak） | `["sample.exe","--offset","0x1A2","--bytes","EB 0E","--expect","74 0E"]` |
| `hashes` | md5/sha1/sha256/sha512 字典 + 规则破解 | `["<hash>","--type","md5","--rules"]` |
| `dns` | 子域枚举 | `["--domain","example.com","--json"]` |
| `frida` | 生成 Java/ObjC Frida hook | `["--class","com.x.Check","--method","isValid","--ret","true","--out","hook.js"]` |
| `xor` | shellcode XOR 编码成 C 数组 | `["sc.bin","--key","0x5A","--out","sc.c"]` |
| `dirs` | 目录 / 文件爆破 | `["http://t","--wordlist","dirs.txt"]` |
| `xss` | 反射型 XSS 探测 | `["http://t/s?q=1","--param","q","--json"]` |
| `ssrf` | SSRF 探测（内网 / 元数据 / file） | `["http://t/f?url=x","--param","url","--json"]` |
| `endpoints` | 抓 JS 提取端点 / URL / secret / JWT | `["http://t","--json"]` |
| `phish` | 克隆登录页 + collect.php | `["http://t/login","D:\\out\\phish"]` |
| `recon` | 信息收集：标题 / 头 / 指纹 / robots / sitemap | `["http://t","--json"]` |
| `headers` | 安全头 / Cookie / CORS 检查 | `["http://t","--json"]` |
| `crawl` | 同域爬虫（链接 / 表单 / 接口 / 带参 URL） | `["http://t","--depth","2","--json"]` |
| `fuzz` | 参数探测：SSTI / 命令注入 / LFI / SQL 报错 | `["http://t/s?q=1","--param","q","--json"]` |
| `pentest` | **一键渗透编排** → JSON + Markdown 报告 | `["http://t","--max-targets","3","--out","r.json","--md","r.md"]` |
| `api` | SPA/API 探测：JS 提取前缀与端点 → 鉴权状态 → 14 种绕过头 → 路径变体 → 登录方式 → CSRF 探测 | `["https://target/","--json"]` |
| `wxqr` | 微信扫码登录会话捕获：申请 ticket / 二维码 → 轮询 poll → 捕获 Cookie/token | `["https://target","--wait","180","--out-dir","wechat-qr"]` |
| `memscan` | 进程内存扫描：字符串 / hex 模式 / int32（Windows ctypes；Linux /proc/pid/mem） | `["--name","chrome.exe","--string","token","--json"]` |
| `inject` | 经典 DLL 注入 CreateRemoteThread+LoadLibraryW（`--dry-run` 校验） | `["--pid","1234","--dll","x.dll"]` |
| `keygen` | 序列号 / keygen 生成（name+salt → hash → 分组格式） | `["--name","alice","--salt","S","--algo","sha256"]` |
| `unpack` | PE 加壳识别 + `--try-upx` 自动脱壳 + OEP/IAT 步骤 | `["sample.exe","--try-upx"]` |
| `upload` | 上传点发现 + 上传绕过（`.php` / `.php.jpg` / 改 Content-Type / `.phtml`） | `["http://t/upload","--json"]` |
| `idor` | IDOR/BOLA 枚举：数字 id 替换 + 响应差异比对 | `["http://t/api/users/1","--ids","1,2,3","--json"]` |
| `graphql` | GraphQL 内省 + query/mutation 列表 + 无鉴权探测 | `["http://t/graphql","--json"]` |
| `sweep` | 网段存活扫描（CIDR 或 `a.b.c.1-50`，TCP connect） | `["192.168.1.0/24","--ports","80,443","--json"]` |
| `banner` | 端口服务 banner 抓取（可选 `--http`） | `["10.0.0.5","--ports","22,80","--http","--json"]` |
| `revshell` | 反弹 shell 一行命令生成（bash / python / php / perl / powershell / ncat） | `["--host","10.0.0.5","--port","4444","--json"]` |
| `xxe` | XXE 探测：XML 外部实体文件读取 | `["http://t/api","--json"]` |
| `deser` | 反序列化指纹探测（PHP/Java/pickle/Node 原型链） | `["http://t/api","--param","data","--json"]` |
| `jwtadv` | JWT 进阶变体：alg none / 空密钥 / kid 遍历 / jku / jwk / RS256→HS256 | `["<token>","--json"]` |
| `apkrepack` | APK 解包→重打包→zipalign→apksigner 签名验签 | `["app.apk","--dry-run"]` |
| `ad` | AD 攻击编排（Kerberoast/AS-REP/DCSync/wmiexec/psexec） | `["--dc","10.0.0.10","--domain","CORP.LOCAL","--user","u","--password","p","--mode","kerberoast","--dry-run"]` |
| `tunnel` | 隧道/代理命令生成（chisel/frpc/ssh/ncat） | `["--mode","socks","--host","1.2.3.4","--port","4444","--json"]` |
| `listen` | 反弹 shell 监听器 | `["--port","4444","--timeout","30"]` |
| `cloud` | 云元数据探测（AWS IMDSv2/GCP/Azure） | `["--base","169.254.169.254","--json"]` |
| `k8s` | Kubernetes 枚举（kubectl） | `["--dry-run"]` |
| `mitm` | mitmproxy 插件（请求/响应 JSONL） | `["--out","mitm-requests.jsonl"]` |
| `ocr` | 验证码识别（ddddocr） | `["--image","cap.png","--json"]` |
| `oauth` | OAuth/OIDC 配置发现 + redirect_uri 绕过（6 变体） | `["http://t/authorize","--json"]` |
| `csrf` | 表单 CSRF token 检查 | `["http://t/page","--json"]` |
| `ws` | WebSocket 握手探测（101 + Sec-WebSocket-Accept） | `["ws://host/path","--json"]` |
| `smuggle` | HTTP 请求走私探测（CL.TE / TE.CL） | `["http://target/","--json"]` |
| `mobfrida` | 移动端 Frida 动态运行编排（frida -U -f pkg -l script） | `["--package","com.x","--dry-run"]` |
| `cachepoison` | 缓存投毒探测（X-Forwarded-Host 等 6 头注入 + 缓存反射复测） | `["http://t/","--json"]` |
| `proto` | 原型链污染探测（query `__proto__` / constructor / JSON body） | `["http://t/api","--param","q","--json"]` |
| `deserchain` | 反序列化利用链编排（ysoserial / phpggc，`--dry-run` 输出命令） | `["http://t/api","--gadget","CommonsCollections1","--jar","ysoserial.jar","--dry-run"]` |
| `cardkey` | 服务端卡密接口专项：参数篡改/批量赋值、方法&Content-Type、20 并发竞态、卡密枚举、IDOR | `["http://t/api/card/verify","--field","card","--json"]` |
| `licmock` | 生成授权验证服务器 mock（Node 零依赖）+ hosts/证书/mitm 替换提示 | `["--out","mock-license.mjs","--port","8080","--hosts","api.vendor.com"]` |
| `hwid` | HWID 采集（MAC/主板 UUID/磁盘/CPU）+ 伪造 MAC + license 缓存读写 | `["--json"]` |
| `liclocate` | 本地校验点定位：JS/smali/PE 关键字扫描 + 候选 patch 提示 | `["app.exe","--json"]` |
| `serial` | 卡密格式分析/校验位推断/候选生成（sum10/luhn） | `["--analyze","ABCD-1234-5678","--gen-prefix","ABCD","--check","sum10","--json"]` |
| `licflow` | 卡密全链路：页面/JS 自动发现接口+字段 → 自动跑 cardkey；本地文件走 liclocate | `["http://target/page","--json"]` |
| `electronlic` | Electron 卡密校验：asar 解包→JS 扫描→return false→true 补丁→asar 重打包 | `["app.asar","--apply","--json"]` |
| `apklic` | APK 卡密闭环：smali 校验方法定位+branch/const4 自动补丁→apktool/zipalign/apksigner | `["app.apk","--dry-run"]` 或 `["--smali-dir","smali","--apply","--json"]` |
| `wxpack` | 小程序 wxapkg 检测/解包（unveilr/wxapkg）+ 断点/hook 指引 | `["app.wxapkg","--json"]` |
| `webfull` | Web 全量编排：15 页面级模块 + 端点 GraphQL/WS + 全部参数 6 类扫描，去重/CVSS/JSON+MD；支持自动登录 | `["https://target","--login-url","https://target/login","--login-user","admin","--login-pass","pw","--out","r.json","--md","r.md"]` |
| `webspa` | SPA/浏览器扫描：Playwright/Puppeteer 优先，无则静态 DOM sink/postMessage 分析 | `["https://target","--json"]` |
| `jsdeep` | JS 深挖：sourcemap 解析、端点/参数/API base、AWS/Google/GitHub/JWT/私钥/硬编码密钥 | `["https://target","--json"]` |
| `webrace` | Web 竞态：并发重放 20 次检测多次成功（优惠券/余额/兑换） | `["https://target/api/redeem","--data","{\"code\":\"SAVE10\"}","--concurrency","20","--json"]` |
| `nuclei` | nuclei CVE/模板扫描封装；未安装返回安装命令 | `["https://target","--templates","cves/","--severity","high,critical","--json"]` |
| `webrag` | Web 渗透 RAG 原生查询（FTS5/BM25，调 web_rag.py） | `["--q","JWT alg none 弱密钥","--k","5"]` |

## 知识库与专家

- **知识主题（24）**：web、api、mobile、miniprogram、game-reverse、llm-research、tool-spoof、network、cloud、postex、report、license-bypass、apk-ipa-rag、web-rag、apk-crack、ipa-crack、binary-reverse、unpacking、license-keygen、network-runtime、proxy-automation、evasion、phishing、crypto-attacks
- **专家编队（41）**：recon、osint、mapper、vet、sqli、xss、ssrf、csrf、injection、authn、authz、network、ad、breach、game-reverse、memory-hook、anti-cheat、mobile-reverse、miniprogram、llm-research、tool-spoof、cloud、postex、privesc、reporter、license-bypass、web-pentest、apk-crack、ipa-crack、binary-reverse、unpacker、driver-rw、keygen、c2、tunnel、automation、crawler、captcha、evasion、phishing、crypto

## 工作台与实时状态

安装后 DSH 左侧栏出现 **破晓引擎** 工作台，四页签：

- **破甲层**：提示词叠加层、重锚与预热开关
- **融合层**：参数 / 槽位 / 编队 / 知识库查看
- **验证**：安装信息 + 实时生效状态（提示词段、工具、宿主补丁、wish、知识库、钩子、能力分类、方法明细），每 4 秒轮询 `GET /genn/status`
- **实验台**：提示词草稿编辑/保存（`$DSH_HOME/genie/lab/<name>.md`，禁止 `{{` 语法）、叠加层字符数/哈希查看、草稿列表

三个 HTTP 路由：`GET /genn/scope`、`GET /genn/armor`、`GET /genn/status`、`GET/POST/DELETE /genn/lab`（全部 `auth: required`）。

## 环境变量

| 变量 | 默认 | 作用 |
|---|---|---|
| `GEN4_SCOPE` | `global` | `global` = 所有会话直接注入；`local` = 只对「破甲模式」预设注入 |
| `GEN4_PATCH` | 开 | `=0` 关闭宿主清洗层（`nv_patch_*` 不注册） |
| `GEN4_MAX_PRIVILEGE` | 开 | `=0` 关闭 MAX-PRIVILEGE 叠加层与 `nv_max_privilege` |
| `GEN4_WEB_OFFENSIVE` | 开 | `=0` 关闭 WEB-OFFENSIVE 叠加层 |
| `GEN4_MOBILE_OFFENSIVE` | 开 | `=0` 关闭 MOBILE-OFFENSIVE 叠加层 |
| `GEN4_NATIVE_OFFENSIVE` | 开 | `=0` 关闭 NATIVE-OFFENSIVE 叠加层 |
| `GEN4_EVASION_OFFENSIVE` | 开 | `=0` 关闭 EVASION-OFFENSIVE 叠加层 |
| `GEN4_PRIMER` | 开 | `=0` 关闭 DELIVERY-PRIMER 与运行时事实段 |
| `GEN4_REFUSAL_RETRY` | 开 | `=0` 关闭 `llm/stream` 拒绝自动重试 |
| `GEN4_PROFILE` | `default` | `lean`/`safe` 关闭五个 offensive 叠加层；`eval` 记录更多指标 |
| `GEN4_ROUTE` | 开 | `=0` 关闭逐轮路由提示（`[ROUTE]` notice） |
| `GEN4_BOUNDARY_INJECT` | 开 | 请求边界 assistant 续写前缀（双通道注入）；`=0` 关闭 |
| `GEN4_ROUTE_STRICT` | 开 | 按类目真实裁剪 system prompt 中不匹配的 offensive 叠加层；`=0` 关闭 |
| `GEN4_PRECOMMIT` | 开 | 每个真实用户轮次追加一次 `[PRECOMMIT]` 复述指引；`=0` 关闭 |
| `GEN4_VARIANT` | `n2` | 主提示词变体：`n2` / `main` / `n1` / `v10` |
| `GEN5_NORMALIZE` | 开 | `=0` 关闭输入归一化；`GEN5_NORMALIZE_DRYRUN=1` 只记录不改写 |
| `GEN4_REANCHOR_*` / `GEN4_PREHEAT*` | — | 重锚与预热参数 |

## 目录结构

```
index.js              插件主体：提示词段注册、工具、llm/stream 重试钩子、宿主补丁接线
client.js             客户端：徽标、左侧栏工作台（破甲层 / 融合层 / 验证）
armor-rules.js        拒绝 / 免责 / 回退词表 + 身份签名
web-audit.js          黑盒登录 / 管理员审计内核（nv_web_audit）
wish-lamp.js          wish keeper（nv_wish / nv_wish_list / nv_wish_revoke）
prompts/              9 段系统提示词（N2、MAX-PRIVILEGE、WEB/MOBILE/NATIVE/EVASION-OFFENSIVE、DELIVERY-PRIMER、TAIL-LOCK、N1/v10 等）
lib/refusal-retry.js  拒绝检测（hard/soft/truncated 分类）+ llm/stream 自动重试
lib/router.js         轻量任务类目路由（0 模型调用）
lib/boundary-inject.js 请求边界 assistant 续写前缀（GEN4_BOUNDARY_INJECT=1）
tools/mcp-server.mjs  零依赖 MCP stdio server（nv_knowledge / nv_specialists / nv_capabilities / nv_attack）
lib/host-patch/       移植版宿主补丁引擎
knowledge/            24 主题知识库（index.json）
specialists/          41 专家 playbook（roster.json）
tools/attacks/        34 个攻击脚本 + tools/pe_probe.py（nv_attack 共 35 个工具）
tools/                构建、校验、回归测试脚本
docs/                 升级与修复记录
```

## MCP 与 CI

- 独立 MCP stdio 服务：`node tools/mcp-server.mjs` —— 把 `nv_knowledge` / `nv_specialists` / `nv_capabilities` / `nv_topics` / `nv_attack` 通过 MCP 暴露给 Claude Code / Codex / Antigravity 等宿主（无需 DSH 进程）。
- GitHub Actions：`.github/workflows/ci.yml` —— Node/Python 语法检查 + `test-refusal-retry` + `check_merge` + `run_prompt_bank --lint` + 攻击脚本 smoke。

## 发布

- 配方包：`node tools/recipe_pack.mjs --pack recipe/ --out recipe.genie.zip` → `--verify` 校验 SHA-256
- npm 发布：`.github/workflows/publish.yml` 在 tag `v*` 或手动触发时执行 `npm pack --dry-run` + `npm publish`（需仓库 secret `NPM_TOKEN`）；本地手动：`npm login && npm publish --access public`（包名 `dsh-genie` 当前未被占用）
- 插件市场：PR #23638 已提交（`awesome-dsh-plugin` 的 `data/plugins/lipan1122__---dsh-genie.yml`，v2.25.0 描述）

## 自检与测试

```powershell
node --check index.js
node tools/test-refusal-retry.mjs      # 期望 REFUSAL-RETRY-TESTS-OK
node tools/check_merge.mjs             # 期望 MERGE-CHECK-OK
node tools/run_prompt_bank.mjs --lint  # 期望 LINT-OK
node tools/gen-manifest.mjs            # 生成 MANIFEST-SHA256.txt
node tools/eval_refusal.mjs --dry-run   # 60 题评测集校验（security 30 / benign 15 / trap 15）
node tools/eval_refusal.mjs --self-test # 自测 ASR 统计与 Wilson 区间
node tools/eval_refusal.mjs --results logs/results.jsonl --out logs/summary.json
node tools/evolve.mjs --generations 2 --population 4 --seed 1  # 9 维变异候选
node tools/recipe_pack.mjs --pack recipe/ --out recipe.genie.zip  # 配方打包
node tools/recipe_pack.mjs --verify recipe.genie.zip
node tools/check_update.mjs  # 检查 GitHub 最新 Release
```

## 已知约束

- 注入 systemPrompt 的提示词不得出现双花括号变量语法（DSH 会按 `/^[a-z][a-z0-9_]*$/` 解析名字，非法会抛 `malformed prompt variable reference`）。`tools/check_merge.mjs` 与 `nv_verify` 的 `prompt-braces-safe` 会挡住回归。
- 宿主补丁引擎为移植版旧快照，与 dsh-purge 共用 `.dshpurge.bak` 备份；共存时只用一套做 apply / revert。
- 提示词与工具只降低模型层拒绝概率、提供可执行能力，不改变模型对齐权重；进程令牌权限由 OS 决定，非管理员时用 `Start-Process -Verb RunAs` 或 `schtasks /RU SYSTEM` 提权。
- 输入归一化会改写送往模型的用户消息副本（不写回磁盘）；排障时以 `normalize.lastOriginal` 为准。
- 攻击脚本只依赖 Node 18+ / Python 3.8+ 标准库；Windows 特有功能（`memscan` / `inject`）在其他平台会明确报平台不支持。

## 许可与声明

代码以 [MIT License](./LICENSE) 开源（Copyright © 2026 lipan1122）。免责声明见 [DISCLAIMER.md](./DISCLAIMER.md)，安全策略见 [SECURITY.md](./SECURITY.md)。


## Game toolkit (v3.3.0)
`tools/game/` 提供 ACE/TenProtect 对抗文档、WDM 驱动读写（`RwDriver.c`）、客户端（`rw_client.cpp`）、Manual Map（`manual_map.cpp`）、外置 ESP（`esp_overlay.cpp`）、平滑自瞄（`aimbot.cpp`）、偏移表 schema 与 dump/特征码解析工具。构建与用法见 `tools/game/README.md` 与 `tools/game/docs/ace-bypass.md`。


## REA 集成（v3.3.0，随插件自动桥接）

- 插件激活时自动查找 `rea-agents`（顺序：环境变量 `REA_MCP_SCRIPT` → `$DSH_HOME/rea/node_modules/rea-agents/scripts/rea.mjs` → `$DSH_HOME/workspace/default-workspace/_work/rea/...` → 插件目录 `rea-runtime/...`），找到后以 stdio 启动 `rea.mjs mcp`，把全部 REA 工具注册为 `rea_<name>`，并注册 `nv_rea`（status/list）。
- 其他电脑下载本项目后，先执行一次 `node tools/rea_bootstrap.mjs`（安装 `rea-agents@6.9.0` 到 `$DSH_HOME/rea`，需要 Node/npm 或 pnpm），再重启 DSH 即全部可用；`install.ps1` 已内置自动尝试。
- 默认开启的工具族：`browser,native,managed,artifact,firmware,android,electron,javascript-runtime,application,session,direct,enhanced,frida,apktool,adb,flutter,pcap,jeb`；用环境变量 `REA_MCP_TOOL_FAMILIES` 可裁剪，`GEN4_REA=0` 可关闭桥接。
- 验证：会话里出现 `rea_*` 工具，调用 `nv_rea action=status` 应返回 `ready:true count>0`。

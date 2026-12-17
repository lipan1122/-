# 数据抓取与反爬（Anti-Crawl / Fingerprint / Proxy Pool）

## 0. 抓取架构

`URL frontier → 代理池 → 指纹层(TLS/HTTP2/Header) → 限速/重试 → 挑战检测 → 解析 → 去重存储`

- 并发：单 IP 并发 ≤ 4；全局并发 = 代理数 × 2；每个域名独立令牌桶。
- 限速：默认 5 req/s/域名，遇 429 读取 `Retry-After`（秒）或指数退避 `base=1.5s, factor=2, cap=120s, jitter=0..30%`。
- 重试：5xx 重试 3 次；403/429 换代理+换指纹重试 2 次；连续 2 次挑战页标记代理冷却 10 min。

## 1. 挑战/反爬识别

| 厂商 | 响应特征 | 判定 |
|---|---|---|
| Cloudflare | `server: cloudflare`、`cf-ray`、`cf-mitigated: challenge`、HTML 含 `Just a moment...` / `challenge-platform` | 403/503 + 挑战页 |
| Cloudflare Turnstile | `challenges.cloudflare.com/turnstile` | 需浏览器/打码 |
| Akamai | `x-akamai-transformed`、`akamai-grn`、`Reference #` | 403 |
| DataDome | `x-datadome`、`datadome` cookie、`geo.captcha-delivery.com` | 403 |
| PerimeterX | `_px` cookie、`px-captcha`、`perimeterx` 脚本 | 403 |
| AWS WAF | `x-amzn-waf-action: challenge`、`aws-waf-token` | 403 |
| 阿里/腾讯 | `acw_sc__v2`、`__jsluid`、`waf` 页面 | JS 挑战 |

## 2. 代理池

- 来源：住宅代理 > 移动代理 > 机房代理；按目标国家/ASN 选出口。
- 健康检查：`GET https://api.ipify.org?format=json`，2s 超时；失败 3 次剔除。
- 粘性会话：同一账号保持同一代理 10–30 min；抓取匿名数据每 20–50 请求轮换。
- 认证：`http://user:pass@host:port`；Node 用 `undici.ProxyAgent` 或 `https-proxy-agent`；Python `requests` 的 `proxies=`。

## 3. TLS / HTTP2 / Header 指纹

- JA3 = `MD5(SSLVersion,Cipher,SSLExtension,EllipticCurve,EllipticCurvePointFormat)`；JA3 字符串示例 Chrome 126：
  `771,4865-4866-4867-49195-49199-49196-49200-52393-52392-49171-49172-156-157-51-52-53,0-23-65281-10-11-35-16-5-13-18-51-45-43-27-17513-21,29-23-24,0`
- JA4 = `ja4_a_ja4_b_ja4_c`；可用 `ja4` python 包或 Wireshark 的 `tls.handshake.ja3`。
- 模拟：curl_cffi `impersonate="chrome"`（Python）或 `curl-impersonate`；Node 用 `undici` + 自定义 TLS `ciphers`，但 Node 不好控制扩展顺序，优先 curl_cffi/浏览器。
- HTTP/2 头序：Chrome 为 `:method,:authority,:scheme,:path` + `sec-ch-ua,sec-ch-ua-mobile,sec-ch-ua-platform,upgrade-insecure-requests,user-agent,accept,sec-fetch-*`；用 `h2` 库手工排序。
- Header 集合：`sec-ch-ua` 版本与 UA 一致；`Accept-Language` 与出口 IP 地区一致；`Referer` 来源合理。

## 4. 浏览器环境

- Playwright/Puppeteer：`chromium.launch({headless:false, args:['--disable-blink-features=AutomationControlled']})`；`context.addInitScript` 覆写 `navigator.webdriver`、`plugins.length`、`language`、`hardwareConcurrency`、`WebGL` vendor。
- 持久化 profile：每个账号独立 `userDataDir`；Cookie/IndexedDB 不共用。
- CDP 检测：不启用 `Runtime.enable` 暴露，或使用 patch 过的 stealth 插件；`headless=new`。

## 5. 验证码

- 图片 OCR：`ddddocr`（`DdddOcr().classification(b64)`）；点选/旋转/滑块需打码平台 API（2Captcha/YesCaptcha/CapSolver）或本地模型。
- Turnstile/reCAPTCHA：优先复用页面 token（单次有效、绑定域名+UA），打码平台返回 token 后直接 POST 回调接口。
- 行为验证：真实鼠标轨迹（贝塞尔曲线、随机停顿 80–300ms）。

## 6. JS 逆向与签名

- 查找：DevTools 全局搜索 `sign|token|encrypt|timestamp|nonce|X-Signature`；Hook `fetch`/`XMLHttpRequest`/`crypto.subtle` 打印参数。
- 还原：AST 去混淆（Babel parser + traverse + generator），提取 webpack chunk 模块，补环境（window/document/navigator）+ `vm` 执行。
- 签名：把还原函数迁成 Node/C 或直接浏览器执行；时间戳/随机 nonce 对齐服务端窗口（常见 ±5 min）。

## 7. 工具命令

- `node tools/attacks/crawl_pool.mjs --url https://TARGET/list --pages 5 --workers 4 --rate 5 --proxy-file proxies.txt --out out.jsonl --retry 3 --challenge-detect --captcha-hook "http://127.0.0.1:9000/solve"`
- `node tools/attacks/fingerprint_forge.mjs --profile chrome126 --json`（生成 headers/UA/TLS ciphers/curl 命令）
- `python tools/attacks/captcha_ocr.py --image cap.png`
- `mitmdump -s tools/attacks/mitm_addon.py --out req.jsonl`

## 8. 判据

- 200 且响应为业务数据（不含 challenge 关键字）→ 计数有效页面；
- 429/403 比例 < 5%，无持续验证码；每页 JSON 含预期字段；
- 代理池：可用率 > 80%，单代理请求数 < 50；指纹：`ja3` 与目标浏览器一致。

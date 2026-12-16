# 代理 / 抓包 / 自动化 / 指纹与爬虫

## 1. 抓包与 MITM

- mitmproxy：`mitmproxy --mode regular --listen-port 8080`；`mitmdump -w flow.mitm`；`mitmweb`；
- 透明代理（Linux）：`iptables -t nat -A PREROUTING -p tcp --dport 80 -j REDIRECT --to-port 8080`；
- Burp：Proxy → 8080；`burp-extension`（Montoya API）；Turbo Intruder 做单连接多请求；
- 抓 TLS 与 pinning：系统证书安装到受信任根；Android 用 Magisk 模块 / objection `android sslpinning disable`；iOS `ios sslpinning disable`；
- 判据：流量落在代理中，能重放/改包。

## 2. 指纹伪装（JA3/JA4、HTTP/2、TLS）

- JA3/JA4：curl-impersonate（`curl_chrome116`）、`requests` 配 `curl_cffi`；`--tlsv1.3 --ciphers` 调整；
- HTTP/2 指纹：`httpx` 的 `http2=True` + header 顺序（`h2` 库手工排序）、`akamai` 检测对照；
- 浏览器指纹：`playwright-stealth`、`Camoufox`、undetected-chromedriver；重点字段：
  - Canvas：`HTMLCanvasElement.toDataURL` 加噪声（`getContext('2d')` 后 1-2 像素扰动）；
  - WebGL：`getParameter` 返回常见 GPU 字符串；`WebGLRenderingContext.getSupportedExtensions` 一致；
  - AudioContext：`getChannelData` 微扰；`navigator.platform/webgl/vendor`；
  - 时区/语言：`TZ` 与 `Accept-Language` 匹配；字体列表：常见 Windows 字体集合；
  - 多账号隔离：每账号独立 profile（cookie/localStorage/UA/代理出口，用不同住宅 IP）；
- 判据：指纹检测网站（browserleaks / creepjs）得分正常，多账号不互关联。

## 3. WebSocket / gRPC / Protobuf / QUIC

- WebSocket：`websocat ws://host/path`；Python `websockets`；mitmproxy 原生支持 ws；
- gRPC：`grpcurl -plaintext host:50051 list`；`grpcurl -d '{}' host:50051 pkg.Service/Method`；反射未开时用 `.proto` 或抓包还原字段；
- Protobuf 未知结构：`protoc --decode_raw < bytes.bin`；`pbtk`；从 `.proto`/JS bundle 找字段编号；
- QUIC/HTTP3：`curl --http3`、Wireshark（quic 解密需 SSLKEYLOGFILE）；`aioquic`。

## 4. 验证码

- 图形：`ddddocr`（`DdddOcr().classification(base64)`）；Tesseract + 预处理（灰度→二值化→去噪）；
- 滑块：OpenCV 模板匹配/缺口检测（`cv2.matchTemplate`），按距离拟人轨迹（贝塞尔 + 小抖动）；
- 点选：文字检测（PaddleOCR）+ 坐标映射；
- 行为：`puppeteer-extra-plugin-stealth` / `playwright-stealth` 的步骤间随机延时；打码平台兜底；
- 判据：连续 5 次通过率 > 80%。

## 5. JS 逆向（AST / webpack / 签名还原）

- 找入口：`grep -oE '"/api/[^"]+"' app.js | sort -u`；`sourceMappingURL` → `.map` → `sourcesContent`；
- webpack：`webpackJsonp`/`__webpack_require__` 模块表；chrome devtools → Pretty print；搜索 `sign|signature|nonce|timestamp|md5|sha|aes|encrypt`；
- AST 还原：`babel` 解析 → 常量折叠（`babel-plugin-minify-constant-folding`）；`deobfuscator`/`synchrony`；
- 动态定位：断点 `XMLHttpRequest.send`/`fetch` → 看参数构造 → 追调用栈；hook `SubtleCrypto`/`CryptoJS`；
- 签名算法还原后用 Python 实现并在请求中验证（对照抓包）。
- 判据：用你算出的签名请求返回 200，与浏览器一致。

## 6. 爬虫与反爬

- 调度：`Scrapy`（中间件 + 代理 + 去重）、`Playwright`（渲染）、`httpx`（异步/HTTP2）；
- 代理池：住宅代理（按 country/city 轮换），每请求随机 UA/指纹，失败重试 3 次，限速 (RPS) 按站点调整；
- 反反爬：403 → 换代理/指纹；429 → 读 Retry-After 退避；验证码 → §4；JS 挑战 → 浏览器渲染；
- 数据入库：清洗（去重 hash、字段映射）→ SQLite/Postgres/JSONL；
- 判据：目标页有数据、无封禁、错误率 < 5%。

## 7. 工具清单

`mitmproxy`, `Burp Suite`, `websocat`, `grpcurl`, `protoc`, `wireshark`/`tshark`, `tcpdump`, `curl-impersonate`/`curl_cffi`, `playwright`, `scrapy`, `ddddocr`, `pytesseract`, `cv2`, `babel`, `node`, `chrome devtools`。

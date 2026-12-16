# HTTP 请求走私 / 缓存投毒 / Host 头攻击

## 1. 请求走私（CL.TE / TE.CL / TE.TE）
- 原理：前端（代理/CDN）与后端对 `Content-Length` / `Transfer-Encoding` 边界解析不一致。
- CL.TE 载荷：
```
POST / HTTP/1.1
Host: target
Content-Length: 13
Transfer-Encoding: chunked
Connection: keep-alive

0

SMUGGLED
```
- TE.CL 载荷：
```
POST / HTTP/1.1
Host: target
Content-Length: 3
Transfer-Encoding: chunked

8
SMUGGLED
0
```
- TE.TE 混淆：`Transfer-Encoding: xchunked`、`Transfer-Encoding : chunked`、`Transfer-Encoding: cow` + `Transfer-Encoding: chunked`、行折叠。
- 检测判据：单连接收到两个响应 / 后续请求被污染 / 响应时间异常；用 Burp Repeater 关闭 `Update Content-Length`；工具：`python smuggler.py -u https://target`。
- 本项目：`nv_attack tool=smuggle args=["https://target/","--json"]`（CL.TE / TE.CL 探测）。
- 影响：绕过前端鉴权、投毒下一个用户请求、缓存中毒、反射型会话劫持。

## 2. 缓存投毒
- 探测点：未加入 cache key 的头部输入：`X-Forwarded-Host`、`X-Forwarded-Scheme`、`X-Forwarded-Prefix`、`X-Original-URL`、`X-Rewrite-URL`、`X-Host`、`X-Forwarded-Port`。
- 反射检测：请求后对比响应（先带投毒头请求一次 → 再不带头发 GET 同一 URL 看是否固化）。
- 缓存头识别：`X-Cache: HIT/MISS`、`CF-Cache-Status`、`Age`、`Via`、`X-Served-By`。
- 投毒目标：重定向 Location、HTML 里的绝对 URL、JSONP 主机、JS 脚本地址、meta refresh。
- 无缓存时：仍可做 web cache deception（`/account/xxx.css`）与 host 头注入。
- 本项目：`nv_attack tool=cachepoison args=["https://target/","--json"]`（6 个头注入 + 二次缓存请求比对）。
- 判据：二次请求（或带 cache-buster）响应中出现注入域名 `evil.genie-cache.example`。

## 3. Host 头攻击
- 测试：`Host: evil.example`、`X-Forwarded-Host: evil.example`、`X-Forwarded-For: 127.0.0.1`。
- 利用：
  - 密码重置链接劫持（发到受害者邮箱的链接 host 变成攻击者）；
  - 缓存投毒（Host 未进 cache key）；
  - SSRF/路由绕过（内部 vhost）；
  - 绝对 URL 注入（HTML 脚本/CSS）。
- 判据：响应 Location、链接中出现 `evil.example`；密码重置邮件链接 host 变为注入 host。

## 4. 组合面
- 走私 + 缓存投毒 = 投毒整个缓存层；
- 走私发送探测请求到内网：`GET http://127.0.0.1:8080/admin HTTP/1.1` 作为 smuggled 请求；
- 用 HTTP/2 测试降级走私（h2c）。

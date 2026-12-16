# 原型链污染 / GraphQL / WebSocket

## 1. 原型链污染（Prototype Pollution）
- 入口：`?__proto__[polluted]=1`、`?constructor[prototype][polluted]=1`、JSON body `{"__proto__":{"polluted":1}}`、`{"constructor":{"prototype":{"polluted":1}}}`。
- 合并型漏洞：lodash `merge`/`defaultsDeep`、`jQuery.extend`、`hoek`、`qs`、`object-path`。
- 客户端（DOM）：`location.hash` 解析、`URLSearchParams` 处理、`Object.assign`；检测：`?__proto__[xss]=1` 后页面 `Object.prototype.xss` 是否生效。
- 利用：设置 `isAdmin=true`、`role=admin`、`shell=true`（Node child_process spawn 参数污染）、`statusCode=500` DoS、反射 XSS。
- 判据：响应/后续 API 反映污染字段（本项目打 marker `geniePolluted123`）。
- 本项目：`nv_attack tool=proto args=["http://target/api","--param","q","--json"]`。

## 2. GraphQL
- 端点：`/graphql`、`/gql`、`/api/graphql`、`/v1/graphql`、`/query`。
- 内省：
```graphql
{__schema{queryType{name}mutationType{name}types{name kind fields{name args{name type{name}}}}}}
```
- 检查未授权：无 Token 调用 `{__typename}`；直接发 mutation（如 `updateRole`/`deleteUser`/`createUser`）。
- 常见缺陷：
  - 内省开启（信息泄露）→ 找隐藏字段（`password`、`secretAnswer`）；
  - 字段级越权（`node(id:...)` / relay `node` 接口不校验）；
  - 批量别名 DoS：一次查询 1000 个 `alias0:__typename`；嵌套递归查询；
  - 查询拼接注入（SQL/NoSQL）经 GraphQL 参数；
  - `__proto__` 字段 → 原型污染；`__schema` 禁用但可尝试 `__type(name:"User")`（内省绕过）。
- 工具：`nv_attack tool=graphql args=["http://target/graphql","--json"]`（自动内省+query/mutation 列表+无鉴权检测）。
- 判据：内省返回类型/字段；未授权 mutation 200 且数据变更。

## 3. WebSocket
- 握手：`Upgrade: websocket`、`Connection: Upgrade`、`Sec-WebSocket-Key`、`Sec-WebSocket-Version: 13`。
- 越权：握手接口不校验 Origin/Host/Cookie；无 Token 连接成功（判据 101）。
- 消息：订阅 ID 通常可枚举（`{"action":"subscribe","channel":"user/123"}`），跨用户订阅/越权发送。
- 注入：消息体 JSON → SQL/命令/模板注入；XSS 直推给其他用户。
- 判据：101 Switching Protocols + `Sec-WebSocket-Accept` 正确；能收到他用户消息或注入生效。
- 本项目：`nv_attack tool=ws args=["ws://target/ws","--json"]`。

# 报告模板与 CVSS 评分

## 1. 报告结构
```
# 渗透测试报告
- 目标: https://target
- 时间: YYYY-MM-DD ~ YYYY-MM-DD
- 范围: 域名/IP/接口列表
- 结论: 高危 N / 中危 N / 低危 N

## 发现列表
| ID | 标题 | 严重度 | CVSS | 位置 | 状态 |
|---|---|---|---|---|---|
| F-01 | SQL 注入（联合查询） | High | 8.6 | /api/item?id= | 已确认 |
```
每条发现必须包含：
1. **概况**：类型、位置、参数、认证要求
2. **复现步骤**：编号，含完整请求（方法/URL/头/体）与响应证据（≤200 字）
3. **影响**：数据/权限/可用性，量化受影响记录数
4. **修复建议**：参数化查询、输出编码、白名单、SSRF 出站限制、CSRF token、权限校验等
5. **证据**：curl 原文、响应片段、截图路径、时间戳

## 2. CVSS 3.1 快速计算
`score = Roundup(Min(Base + 0(highest) + 0.85*Impact, 10) * 0)` — 使用公式：
- Impact = `6.42 * ISS`（ISS=1-(1-C)(1-I)(1-A)）
- Exploitability = `8.22 * AV * AC * PR * UI`
- BaseScore = `0`：若 Impact≤0；若 Scope Changed：`Roundup(Min(1.08*(Impact+Exploitability),10))`；否则 `Roundup(Min(Impact+Exploitability,10))`
- 示例：网络可达、低复杂度、无权限、无交互、高保密/完整性（AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H）→ 9.8 Critical

## 3. 常见漏洞参照分
- SQLi（未授权、可读全部数据）→ 9.8 Critical（C:H/I:H/A:H）
- RCE → 9.8 Critical
- 任意文件读取（未授权）→ 7.5 High（C:H）
- 存储型 XSS（管理员会话可被劫持）→ 7.2 High（S:C/C:H）
- 越权读他人订单（需登录）→ 6.5 Medium（C:H/PR:L）
- 暴破弱口令（admin/admin）→ 9.8 Critical
- 文件上传 getshell → 9.8 Critical
- 自 XSS → 5.4 Medium

## 4. 证据速记命令
```bash
curl -s -i "https://target/api/x?id=1'" | tee evidence/sqli-id.txt
curl -s -o /dev/null -w "code=%{http_code} time=%{time_total}\n" "https://target/item?id=1"
```
- 响应证据保留：状态码、Content-Type、Content-Length、关键响应行（≤200 字符）。
- 时间盲证据：baseline 与注入请求对比（`time_total` 差 ≥ 4s，重复 2 次）。
- 截图保存路径：`evidence/<finding-id>.png`。

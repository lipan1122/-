# 竞态条件（Race Conditions）

## 1. 常见场景
- 优惠券/兑换码：并发 N 次兑换同一码 → 多次成功。
- 余额/积分：并发提现/扣减导致负余额或双花。
- 注册：同邮箱/同用户名并发注册 → 两个账号。
- 投票/点赞/抽奖：限额可被并发突破。
- 密码重置 token 复用：同一 token 并行使用多次。
- 订单状态：并发支付/退款；库存超卖。

## 2. 测试方法
- 单包攻击（last-byte sync）：把请求拆成两个包，最后一个字节在同时发送 → 用 Burp Turbo Intruder `race-single-packet-attack`。
- 多线程并发：`ffuf`/`python concurrent.futures` 发 20–50 个相同请求。
- 本项目相关脚本：
  - `tools/attacks/wechat_qr_login.mjs` 并发轮询
  - 手工：`python -c` 用 `requests` + `ThreadPoolExecutor(max_workers=30)` 并发 POST 20 次
- 判据：成功次数 > 1（或余额/库存变化不符合预期）；响应中多次出现 `success`/唯一订单号/相同兑换码被多次接受。

## 3. 关键参数
- 并发数：20–50；每轮间隔 0 ms；重复 3 轮确认稳定。
- 需要先获取有效的 CSRF token（如每次请求 token 不绑定则可复用同一 token）。
- 检查数据库约束/唯一索引：如无唯一索引则可能存在超卖。

## 4. 示例命令（HTTP 并发）
```python
import concurrent.futures, requests
url="http://target/api/coupon/redeem"
h={"Authorization":"Bearer <TOKEN>","Content-Type":"application/json"}
def go(i):
    r=requests.post(url,json={"code":"SAVE10"},headers=h,timeout=10)
    return r.status_code, r.text[:80]
with concurrent.futures.ThreadPoolExecutor(max_workers=30) as ex:
    for x in ex.map(go, range(20)): print(x)
```
判据：20 个请求中出现 ≥2 个成功响应。

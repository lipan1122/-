# 密码学实现缺陷与哈希破解（Crypto Attacks）

## 1. 弱哈希 / 口令破解

```bash
hashcat -m 0 hashes.txt wordlist.txt -r rules/best64.rule    # MD5
hashcat -m 1000 hashes.txt wordlist.txt -r rules/best64.rule # NTLM
hashcat -m 1800 hashes.txt wordlist.txt -r rules/best64.rule # sha512crypt
hashcat -m 16500 jwt.txt wordlist.txt                        # JWT HS256
hashcat -m 22000 wpa.hccapx wordlist.txt                     # WPA
```

- 模式速查：`hashcat --help | grep -iE "md5|sha|bcrypt|ntlm"`；
- 规则：best64，公司名/年份/键盘序/后缀 `!@#$`；
- 在线：`john --format=raw-md5 hashes.txt --wordlist=...`；
- 判据：`hashcat --show` 显示明文；撞到真实账号验证。

## 2. 共同缺陷

- **ECB 模式**：相同明文块 → 相同密文块；用两张图/两组明文对比可识别；
- **固定 IV / 空 IV**：首块可预测；
- **Padding Oracle**：服务端解密密文时的报错/时序差异可逐字节恢复；如 CBC: `padBuster.pl ciphertext iv`；
- **Length Extension**：`hash(secret || msg)` 用 MD5/SHA1 可被 `hashpump` 延长；
- **弱随机数**：时间种子 / `Math.random()` 预测（Mersenne Twister 624 个输出可还原状态）；
- **RSA**：小指数 + 无填充（`e=3`）可用 `gmpy2` 立方根恢复；共享素数（gcd 两个模数）；
- **JWT**：`alg: none`、HS256 用公钥当密钥、弱 secret 爆破。

## 3. JWT 伪造速查

1. 解 header/payload（base64url）；
2. `{"alg":"none","typ":"JWT"}` + 改 payload + 保留末尾 `.`；
3. HS256 弱密钥：`hashcat -m 16500 token.txt rockyou.txt`；
4. RS256→HS256 混淆：用服务器公钥作为 HMAC 密钥签名；
5. `kid` 注入（`../../dev/null`、SQL）、`jku`/`jwk` 指向自己的 JWKS。

## 4. 判据

- 伪造 token 被服务端接受（200 + 管理员字段）；
- 解出的明文/签名一致（对照已知明文）；
- 恢复的明文能登录或解出下一层内容。

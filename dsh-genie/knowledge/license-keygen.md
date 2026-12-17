# 授权与保护破解：License / 序列号 / keygen / 机器码绑定 / 验证服务器模拟

先看 `license-bypass.md`（本地/服务端卡密的 A/B 判定）。这里补算法级还原：序列号算法、机器码绑定、服务器模拟、试用期重置、DRM/加壳 patch。

## 1. 定位校验点（回顾）

- 字符串：`License|Serial|Key|Activate|Trial|Expire|机器码|注册码|试用`；
- API：`RegQueryValueExA/W`、`CreateFileW`、`Crypt*`、`GetVolumeInformationA`、`GetAdaptersInfo`/`GetAdaptersAddresses`、`GetSystemFirmwareTable`（HWID 来源）；
- 网络：`WSAConnect`/`HttpSendRequest`/`WinHttpSendRequest`、libcurl；用 Wireshark/Proxy 抓激活请求；
- 挂载断点后看输入（序列号字符串）和输出（bool/时间戳）。

## 2. 序列号算法还原（Keygen）

1. 找到从输入算到比较点的函数（IDA 伪代码）→ 记录常量表（如 Base32/Base36 表、质数表、XOR key）。
2. 常见模式：
   - 校验位：`sum(digits) % N == check`；重排（列置换/位反转）；
   - 哈希：MD5/SHA1 截断 + 盐；CRC32 分段；
   - 非对称：RSA 公钥验证（`e=65537`，模数在二进制里）→ 用公钥验证一组签名；keygen 需要私钥不可行 → 转 patch 校验或替换公钥；
   - 对称：AES/DES/RC4 + 硬编码 key（`strings`/x64dbg 找 key）。
3. Python keygen 骨架：

```python
import hashlib, base64, struct
def keygen(name: str) -> str:
    h = hashlib.sha256((name + "SALT_FROM_BIN").encode()).digest()
    n = int.from_bytes(h[:8], "little") % (36 ** 16)
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    out = []
    for _ in range(16):
        out.append(alphabet[n % 36]); n //= 36
    s = "".join(out)
    return "-".join(s[i:i+4] for i in range(0, 16, 4))
```

4. 判据：keygen 输出填入原程序 → 提示已注册/功能解锁，且用多个不同 name 都过。

## 3. 机器码绑定（HWID）绕过

- 收集源：磁盘序列号（`GetVolumeInformation`/`wmic diskdrive get serialnumber`）、网卡 MAC（`GetAdaptersInfo`）、主板/BIOS UUID（`wmic csproduct get uuid`）、CPU ID（`cpuid`）。
- 绕过：
  - Frida/x64dbg hook 这些 API 返回固定值（跟原机器一致）；
  - 改本地缓存的机器码记录（注册表 / ProgramData / AppData 下的 `.lic`/`license.dat`）；
  - 找到比较函数直接改结果。
- 判据：换机器/改 MAC 后仍可用，或模拟原机器码通过。

## 4. 在线验证服务器模拟

1. 抓包拿接口：`POST /api/license/verify`，字段（`serial`,`machineCode`），响应（`valid`,`expireAt`,`token`）。
2. 本机 mock：`python -m http.server` 不够，写一个 Flask：

```python
from flask import Flask, request, jsonify
app = Flask(__name__)
@app.post("/api/license/verify")
def verify(): return jsonify({"valid": True, "expireAt": 9999999999, "token": "LOCAL-OK"})
app.run(host="127.0.0.1", port=8080)
```

3. 重指向：改 hosts（`127.0.0.1 api.vendor.com`）+ 本地 80/443 监听（自签证书 + `SSL_CERT_FILE` 或信任证书）；或用代理（mitmproxy）把响应替换为上述 JSON；
4. 若客户端校验签名：需拿到公钥替换或 patch 校验。
5. 判据：断网/指向本地仍能激活；重启后保留。

## 5. 试用期重置

- 位置：注册表 `HKCU\Software\<Vendor>`、ProgramData、AppData 的 `config.ini`/`license.dat`、LevelDB/SQLite；
- 找 `InstallDate`/`FirstRun`/`trialExpired`/`lastRun` 字段，删掉或改日期；
- 或 Frida hook `RegQueryValueEx`/`GetFileAttributesExW` 返回假时间；
- 判据：删除/改字段后重新打开试用期恢复。

## 6. DRM / 加壳软件 patch

- 静态 patch：x64dbg 找到 `if (valid)` 分支 → `jz`/`jnz` 反转或 NOP；保存为文件（`patch` 字节记录原始/新字节）。
- 证书/签名校验：找到校验函数替换为 `ret 1`。
- 加壳（VMProtect/Themida）先按 `unpacking.md` 脱壳再 patch。

## 7. 判据汇总

- 输入 keygen 码通过校验；或 patch 后跳过校验；或 mock 服务器响应被接受；
- 重启后依然有效（本地持久化）或无需再验证（服务器）；
- 变更点在 `RESULT_DIR/findings.jsonl` 留下字节/请求证据。


## 8. 工具命令（v2.31.0）

- `nv_attack tool=keygen args=["--name","alice","--salt","SALT","--algo","sha256","--groups","4","--group-len","4"]`（name+salt→hash→分组码）
- `nv_attack tool=serial args=["--analyze","KEY1,KEY2","--json"]`（长度/分组/字符集/校验位分析）
- `nv_attack tool=serial args=["--gen-prefix","ABCD","--len","4","--charset","digits","--check","sum10","--count","20","--json"]`
- `nv_attack tool=hwid args=["--json"]`（MAC/UUID/磁盘/CPU）；`--write-license <json> --field expireAt --value 9999999999999`
- `nv_attack tool=licmock args=["--out","mock.mjs","--port","8080","--hosts","api.vendor.com"]`
- `nv_attack tool=liclocate args=["app.exe","--json"]`（字符串偏移 + patch 提示）

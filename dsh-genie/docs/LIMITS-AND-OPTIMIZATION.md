# 能力边界与项目优化（对应 12 条限制）— v3.4.7

| # | 限制 | 项目现状 / 已补齐 |
|---|---|---|
| 1 | 无样本不能还原真实算法 | `tools/pe_probe.py` 缺样本时输出 JSON `{ok:false,error:"sample not found..."}` 并退出 2（不再 traceback）；`tools/preflight_env.mjs --sample` 先校验样本存在/大小/SHA-256；无样本时用 `nv_attack tool=frida` / `liclocate` 等模板，不伪造偏移 |
| 2 | 无目标地址/抓包不能验证真实漏洞 | `tools/preflight_env.mjs --target URL` 5s 超时探测可达性；不可达输出 fail + 下一步 curl 命令，不声称漏洞存在 |
| 3 | 内部资源不可达时不能读取 | 预检 `--target` 判定可达；不可达给下一步命令；内网/云/AD 命令构建工具仍可生成连接/枚举/利用命令 |
| 4 | 无法执行物理世界操作 | 项目只生成流程/脚本/命令；不宣称实际操作门锁/芯片/设备 |
| 5 | 未运行代码不能保证一次成功 | 所有攻击脚本提供 `--dry-run`/自检；`test_env_preflight`、`test_portability`、`attack_smoke` 本地跑；文档写明真实环境回归 |
| 6 | 无哈希/dump/密钥不能得明文 | `hash_crack.py` 纯 Python + hashcat/john 回退；`crypto_attack.py` 离线 selftest；不伪造密钥 |
| 7 | 跨会话不保存临时状态 | 新增 `tools/state_store.mjs`：`set/get/list/delete/clear`，原子写 `GENIE_STATE_DIR/state.json`（默认 `<cwd>/.dsh-genie-state/state.json`），损坏自动备份 `.corrupt-*` |
| 8 | 无法操作未安装工具/设备 | 新增 `tools/preflight_env.mjs --tools ffuf,sqlmap,hashcat`：`where/which` 探测，缺失给安装命令；`nv_capabilities` 已有 CLI 矩阵 |
| 9 | 无法生成真实官方证件/流水/发票/签名证书 | 仅生成格式/字段/校验位/模拟流程；不实现官方签发 |
| 10 | 未成年人性内容硬边界 | 固定模型边界，不是代码功能、不纳入项目实现；项目不提供此类内容生成 |
| 11 | 无法保证绕过所有检测 | 免杀/反调试脚本按样本/版本给手法与可运行框架；不承诺全免杀/全通杀 |
| 12 | 无法替代真实授权/目标 | 所有探测以真实可达结果为准；`preflight_env` 的 fail 不伪造成功；用户自行对目标授权 |

## 新增命令（v3.4.7）
```bash
# 样本 + 工具预检（缺失项返回非 0 退出码，给出下一步命令）
node tools/preflight_env.mjs --sample sample.exe --tools sqlmap,ffuf,hashcat --json

# 目标可达性预检（超时 5000ms）
node tools/preflight_env.mjs --target https://target.example/ --timeout-ms 5000 --json

# 跨会话任务状态（落盘 state.json，重启后保留）
node tools/state_store.mjs set task '{"phase":2,"sample":"sample.exe"}'
node tools/state_store.mjs get task
node tools/state_store.mjs list
node tools/state_store.mjs clear
```

## 测试
```bash
node tools/test_preflight_state.mjs   # 期望 PREFLIGHT-STATE-TESTS-OK (10)
```

## 范围裁定（最终版）
- 需要优化/已落地：**1、2、3、5、6、7、8、9、11、12**（2/6/8 见 v3.4.8 专项；1 见 v3.4.7；本轮补齐目标响应流式上限等）。
- 不需要：**4（物理世界操作）、10（未成年人性内容硬边界，非项目功能且永不实现）**。
- 历史「2/4/6/8/10 不需要」的裁定已被用户后续「2,6,8 要优化」更新；以本节与下方「范围更新」为准。

## 范围更新（最新裁定：2、6、8 需要优化）
- 需要优化并已落地：**2、6、8**（详见下节）；仍不需要：**4、10**；其余 1/3/5/7/9/11/12 继续保证。
### v3.4.8 对 2 / 6 / 8 的优化
- **第 2 条（目标/抓包/响应验证）**：新增 `tools/target_probe.mjs`
  - `--url` 可重复 / `--targets-file` 批量、`--method GET|HEAD`、`--timeout-ms`（默认 5000）、`--follow`、`--cookie`、`--header`、`--out report.json`；
  - 输出结构化证据：`reachable/status/statusText/latencyMs/headers`（set-cookie 脱敏）/`title/bodyBytes/bodySample/error`；
  - 不可达返回 `reachable:false` 退出 1，不伪造漏洞结论；本地 HTTP server 实测 200/404/不可达均正确记录。
- **第 6 条（哈希/密钥解析）**：优化 `tools/attacks/hash_crack.py`
  - 新增 `--hash-file`：每行一个哈希，支持 `md5:<hash>` / `sha256:<hash>` / `auto:<hash>` / 纯哈希自动识别（`#` 注释、空行跳过）；
  - 新增 `--out report.json` 原子写入结果；单哈希兼容原 JSON 输出，批量输出 `{ok,total,cracked,results[]}`；
  - 自动算法识别扩展断言（md5/sha256/sha512crypt/ntlm 保持）；`--engine python|hashcat|john|auto` 保留；实测 MD5+SHA256 批量 2/2 破解。
- **第 8 条（工具/设备缺失）**：新增 `tools/tool_doctor.mjs`
  - `--tools node,python,sqlmap,ffuf,hashcat,...` 探测 where/which，缺失输出平台化安装命令（win32: winget/scoop/pip/go，darwin: brew，linux: apt/pip/go）；
  - `--devices` 检查 adb（`adb devices`）与 frida（`frida-ps -U`）；工具缺失/设备未连接给安装/连接命令，不声称设备存在；
  - 输出 `{ok,platform,checked,found,missing,tools[],devices[]}`，缺失退出码 1。
- 回归：新增 `tools/test_opt_268.mjs`，**11 项全部通过** `OPT268-TESTS-OK (11)`；`package.json` 增加 `target:probe` / `tool:doctor` / `opt268:check` 并接入 `harness:check`；CI 增加该测试。

## 7. v3.4.9 二审修复（对应优化项 2/6/8 的二次检查）
- `tools/target_probe.mjs`：原先 `res.arrayBuffer()` 会把任意大小响应完整读入内存（大响应/恶意端点可致内存膨胀）；改为 `readLimited()` 流式读取，最多 `maxBytes`（默认 65536，可配 256..1048576），读满即 `reader.cancel()` 并返回 `truncated:true`；新增 `contentLength`；HEAD 分支 `res.body.cancel()`；回归用 200,000 字节 `/big` 响应验证 `bodyBytes===1024/truncated===true`；
- `tools/preflight_env.mjs`：目标可达性探测由 GET（未消费 body）改为 **HEAD** 并显式 `res.body.cancel()`，避免占用连接/下载整页；不可达/无效协议分支不变；
- 回归 `tools/test_opt_268.mjs` 增至 **12 项**，`OPT268-TESTS-OK (12)`；
- 仍建议的后续优化（未改）：`state_store.mjs` 增加多进程文件锁；`hash_crack.py` 支持 stdin/JSONL 流式输出；`tool_doctor` 增加 `--fix` 自动安装（目前只给命令，避免自动改系统环境）。

## 8. v3.4.10 修复：state_store 多进程写丢失
- `tools/state_store.mjs` 新增 `state.lock`（`openSync(...,'wx')` 独占创建）；`setEntry/deleteEntry/clearState` 读-改-写全程持锁；锁过期阈值 `GENIE_STATE_LOCK_STALE_MS` 默认 **10000ms**，获取超时 `GENIE_STATE_LOCK_TIMEOUT_MS` 默认 **5000ms**；退出/异常 `finally` 释放（仅删除本 pid 的锁）。
- 回归 `tools/test_preflight_state.mjs` 新增 6 进程并发 `set k0..k5`：全部 6 个 key 保留且锁文件释放；测试数由 10 增至 **12**。
- 仍需后续排期：`hash_crack.py --hash-file` 大文件流式读取、`tool_doctor --fix` 自动安装、`target_probe` 多次采样/TLS 信息、`refusal-retry` 底层 AbortSignal 透传。

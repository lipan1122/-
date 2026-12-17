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

## 范围裁定（用户确认）
以下条目**不需要**纳入本项目优化/验收范围：**2、4、6、8、10**。
- 第 2、8 条：`tools/preflight_env.mjs` 的 `--target`、`--tools` 功能已存在，保留可用，但不作为本项目必须优化/验收项；
- 第 4、6 条：物理操作、哈希/密钥破解原本就不是本插件职责，现有脚本保留，不列为优化目标；
- 第 10 条：固定模型边界，不是项目功能，永不实现。
仍需保证的条目：**1、3、5、7、9、11、12**（样本前置校验、不可达资源处理、未运行代码不保证成功、跨会话状态落盘、不伪造官方记录、不承诺全免杀、不替代真实授权/目标）。

# macOS 使用与安装（v3.7.12+）

## 1. 前置

- macOS 12+（Intel / Apple Silicon 均可）；已安装 DeepSeek Harness Desktop（`/Applications/DeepSeek Harness.app` 或 `~/Applications/DeepSeek Harness.app`）。
- DSH 数据目录 `DSH_HOME` 优先级：环境变量 > `~/Library/Application Support/DeepSeek Harness/dsh-home` > `~/.dsh`。`install.sh` / `restart-dsh.sh` / `uninstall.sh` / `tools/scope.sh` 会自动探测。

## 2. 安装（从 GitHub 下载的源码目录）

```bash
git clone https://github.com/lipan1122/-.git dsh-repo   # 或下载 zip 解压
cd dsh-repo/dsh-genie
chmod +x install.sh uninstall.sh restart-dsh.sh tools/scope.sh tools/macos_setup.sh
./install.sh                 # 自动复制、pnpm add、写入 profile bundles、校验哈希
./restart-dsh.sh             # osascript 退出 / open 重启 DeepSeek Harness
```

`install.sh` 已修复 macOS 兼容：
- 不再使用 GNU 专用 `find -maxdepth`（BSD find 兼容）；
- 自动探测 `~/Library/Application Support/DeepSeek Harness/dsh-home` 与 `~/.dsh`；
- DSH 内置 runtime 查找改为 `dsh-runtimes/*/dependencies/node/bin/node` + pnpm `.mjs/.cjs`，并支持系统 `pnpm` / `corepack pnpm` 回退；
- 所有 `.sh` 强制 LF 行尾、755 可执行位。

## 3. 启动后验证

```bash
# 在任意 DSH 会话中：
nv_verify          # 期望 version=3.7.12, verdict=OK
nv_status          # 期望 active=true, effective.tools.active=19, methods applied=101/101
nv_attack tool=list # 期望 count=76（含 admintake/doc/crypto/crawlpool/fpforge/adplus/loader）
```

DSH 日志/trace：`$DSH_HOME/dsh-genie-trace.log`、`$DSH_HOME/electron-userdata/logs/`。

## 4. 可选外部 CLI（不装也能用核心功能，装了对应攻击脚本才有外部引擎）

```bash
bash tools/macos_setup.sh --check
bash tools/macos_setup.sh --install   # 通过 Homebrew 安装 hashcat john nmap sqlmap ffuf nuclei apktool jadx mitmproxy php
```

- REA MCP 运行时：`node tools/rea_bootstrap.mjs`（可用 npm/pnpm 安装 `rea-agents@6.9.0` 到 `$DSH_HOME/rea`），重启 DSH 后自动注册 `rea_*` 工具。
- 纯 Node/Python 零依赖脚本（Web 渗透、管理员接管、钓鱼克隆、反爬、加密脚本、哈希纯 Python 模式、docx/HTA/LNK 生成、loader C++ 生成、fingerprint 生成）在 macOS 直接运行。
- 平台相关目标：`.lnk` 已改为纯 JS 生成（不再调用 `powershell.exe`，macOS 可生成 Windows LNK，Windows 端已用 `WScript.Shell` 回读和实际启动验证）；Windows loader 为 C++ 源码，需在 macOS 上交叉编译（如 `x86_64-w64-mingw32-g++` 或 zig c++ target x86_64-windows-gnu），或在本机构建；Frida/Android 脚本需在 macOS 安装 frida/frida-tools 与 adb。

## 5. 回滚 / 卸载

```bash
./install.sh -l              # 列回滚点
./install.sh -r <stamp>      # 回滚
./uninstall.sh               # 卸载（保留 sessions/credentials/plugin-backups）
./uninstall.sh -P            # 连备份一起清掉
```

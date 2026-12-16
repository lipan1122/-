# 脱壳（UPX / Themida / VMProtect / 自研壳 / 内存 dump）

先判壳：`diec sample.exe`（DIE）、`pe_probe.py sample.exe`（节名/熵）、`strings` 找壳名（UPX!、PELock、Themida、VMProtect、ASPack、Enigma、Obsidium）。

## 1. UPX（最简单）

```bash
upx -d sample.exe -o unpacked.exe          # 标准 UPX
# 非标准（改魔数/节名）：找 UPX 签名 "UPX!"，修复魔数后 upx -d；或手工脱壳（见 §4）
```
判据：`file unpacked.exe` 显示正常 PE/ELF；`strings` 能见原程序字符串；可运行。

## 2. Themida / WinLicense / VMProtect（商业壳）

**通用思路**：壳在运行时自解密 → 到 OEP 时 dump 内存 → 修复 IAT → 处理 VM 段。

1. x64dbg 载入，`bp VirtualProtect`、`bp GetProcAddress`、`bp LoadLibraryA`（观察壳初始化）；
2. 找 OEP：`Options → Preferences → Events → Entry breakpoint`；或对 `.text` 段设内存访问断点（硬件执行断点）；或用 `Scylla` 的 "IAT Autosearch"；
3. OEP 处 `Process Hacker → Create dump`（或 `Scylla → Dump`）；
4. IAT 修复：`Scylla → IAT Autosearch → Get Imports → Fix Dump`；
5. VMProtect 部分函数被虚拟化（`.vmp0/.vmp1`）：静态/devirtualize 极耗时；优先在运行时 hook 虚拟化函数入口/出口，或在调用点断点改结果；
6. Themida 有反调试/反 dump（窗口检测、异常、`NtSetInformationThread`）：先 `bp NtSetInformationThread` 跳过，或用 x64dbg 的 Hide Debugger 插件（ScyllaHide）。

判据：dump 文件能运行/能到达原功能；IAT 完整（OEP 处无 `??` import）。

## 3. 内存 dump 与重建

- 工具：`Frida`（`Memory.readByteArray` 读模块）、`x64dbg dump`、`Process Hacker`、`MiniDumpWriteDump`。
- 重建：节表按 VirtualSize/分页对齐写回；重建 PE 头（`AddressOfEntryPoint`、`SizeOfImage`、`Import Directory` RVA）。
- 修复导入：`Scylla`、`ImportREC`。
- 校验：`objdump -p` 看 import；`diec` 看是否仍判壳。

## 4. 自研壳 / 简单加壳（CTF 常见）

1. 入口段在 `.text` 外（如 `.packed`/`.vmp0`），EP 处跳进壳代码；
2. 单步 `F8` 跟解密循环，直到 `jmp`/`ret` 跳到原 OEP（`.text` 段）；
3. OEP 处 dump + 修 IAT；
4. 若壳解密后直接调用原入口（`call [orig_entry]`），在 `call` 处断，跳转到目标点；
5. UPX 变种：`pushad` → 解密循环 → `popad` → `jmp OEP`，`popad` 之后即 OEP。

## 5. Frida 辅助（快速验证）

```javascript
// 模块基址与导入解析
Process.enumerateModules().filter(m => /app/i.test(m.name)).forEach(m => console.log(m.name, m.base));
// hook 壳的 LoadLibrary/GetProcAddress 看动态解析
Interceptor.attach(Module.findExportByName("kernel32.dll","GetProcAddress"), {
  onEnter(args) { this.name = args[1].readCString(); },
  onLeave(ret) { console.log("GetProcAddress", this.name, ret); }
});
```

## 6. 常见失败点与绕法

| 现象 | 原因 | 绕法 |
|---|---|---|
| dump 后跑不起来 | OEP 不对 / 节区未修复 | 用 Scylla 的 OEP 识别；检查 `SizeOfImage`/节 RawSize |
| IAT 全是 `??` | 未修 IAT | Scylla Autosearch + Get Imports → Fix Dump |
| 壳反调试 | Themida/VMProtect | ScyllaHide / hook 反调试 API |
| 找不到 OEP | 多层壳 / TLS 回调 | 断 TLS 回调；跳到内存断点法（`.text` 执行断点） |
| 脱壳后函数是乱码 | 被虚拟化（VMProtect） | 运行时 hook 替代静态 devirt |

## 7. 判据

`diec` 不再判壳/`file` 为正常可执行；`objdump -p` IAT 完整；程序跑到正常入口/功能；patch 后行为可复现。

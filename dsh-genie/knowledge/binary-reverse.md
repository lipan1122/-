# 逆向与二进制安全（Binary Reverse Engineering）

工具：`IDA Pro/Hopper/Ghidra`、`x64dbg`/`WinDbg`、`radare2`/`rizin`、`objdump`/`readelf`/`otool`、`PE-bear`/`CFF Explorer`、`Detect It Easy (DIE)`、`Scylla`（IAT dump）、`Frida`、`Process Hacker`、`API Monitor`、`Wireshark`。

## 0. 快速指纹

- 文件类型：`file sample`、`DIE` / `diec sample` / `pefile` 看编译器、语言（C++/Go/Rust/Delphi/.NET/易语言）、壳。
- 节区/熵：`pe_probe.py sample.exe`（随项目提供，见 `tools/pe_probe.py`）→ 节名 UPX0/UPX1 或 `.vmp0/.vmp1`、`.themida`、熵 > 7.2 提示加壳。
- 导入表：`objdump -p sample.exe | grep -A50 "The Import Tables"` / CFF Explorer。
- 字符串：`strings -n 6 sample.exe | head -50`；宽字符 `strings -el`。

## 1. PE / ELF / Mach-O 结构要点

- PE：`DOS header (e_lfanew @0x3C)` → `PE\0\0` → COFF FileHeader → OptionalHeader（PE32 magic 0x10B / PE32+ 0x20B）→ Section Table；RVA→文件偏移需查节表。
- ELF：`readelf -h -S -s`；`.plt`/`.got` 看导入；Mach-O：`otool -L -l`、`nm -U`。
- 找入口点：PE `AddressOfEntryPoint`；ELF `readelf -h`（Entry point）；反调试入口常见 `push ebp; mov ebp,esp` 以外的混淆序言。

## 2. 静态分析流程

1. 定位主逻辑：字符串 xref → 关键函数 → 交叉引用；GUI/CLI 提示语、"许可证"、"卡密"、"注册"。
2. 识别校验：比较（`strcmp`/`memcmp`/`lstrcmp`）、长度检查、循环逐位、哈希（MD5/SHA/AES 常量）。
3. 算法还原：IDA/Ghidra 伪代码 → 重命名为 `check_serial` / `verify_license`；记录常量/表。
4. 协议逆向：搜索 `send`/`recv`、`WSAConnect`、`WinHttp`、`curl`；抓包对照；解析 JSON/Protobuf 字段。
5. 编译器识别：MSVC 运行时特征、Go buildinfo（`go version -m`）、Rust panic 字符串、.NET（dnSpy/ILSpy）。

## 3. 动态调试（x64dbg / WinDbg / gdb）

- 断点：入口点 `bp entry`；API 断点 `bp CreateFileW` / `bp RegQueryValueExW`；硬件断点 `bp 0x...`；字符串参考断点。
- 反调试绕过：`PUSH_POP` 检查、`IsDebuggerPresent`/`CheckRemoteDebuggerPresent`/`NtQueryInformationProcess` 直接改返回值（EAX=0/1）或 patch 分支。
- TLS 回调/SEH：入口前下断，跟进 `.tls` 回调、`AddVectoredExceptionHandler`。
- 内存 dump：到 OEP 后 `Process Hacker → Create dump` 或 `x64dbg → dump`；IAT 重建用 Scylla（找 IAT 的 RVA/大小 → 修复 → 保存）。

## 4. 常见对抗与处理

| 手法 | 处理 |
|---|---|
| IsDebuggerPresent | hook/改返回值（EAX=0） |
| NtQueryInformationProcess(ProcessDebugPort) | 改返回 0；或 hook ntdll |
| 硬件断点检测 | 清 DR0–DR7；单步后恢复 |
| 时间差（rdtsc） | 单步跳过 / hook |
| 父进程/窗口名检测 | 断点后强制返回 |
| VM 检测（CPUID/注册表/进程） | 虚拟机内修改或 patch 分支 |
| 自校验（CRC/哈希 .text） | 断点跳过校验或改哈希缓存 |
| 壳 | 见 `unpacking.md` |

## 5. 注入与 hook

- DLL 注入：`CreateRemoteThread + LoadLibraryW`（`VirtualAllocEx`+`WriteProcessMemory` 写 DLL 路径）；APC 注入 `QueueUserAPC`；`SetWindowsHookEx`；`NtCreateThreadEx`。
- Manual map：手动解析 PE、`VirtualAlloc` 映射节、修复重定位/导入表、`NtCreateThreadEx` 调用 entry。
- Inline hook：5 字节 `jmp rel32` 覆盖函数首字节（或 12 字节 `mov rax, addr; jmp rax`，x64）；先 `VirtualProtect` PAGE_EXECUTE_READWRITE；保存原始字节（trampoline）。
- IAT hook：改导入表指针；`Detours`/`MinHook` 库。
- Syscall 直调：从 `ntdll` 提取 syscall number（按系统版本），汇编 stub `mov r10,rcx; mov eax,<ssn>; syscall; ret`。

## 6. 输出规范

发现 → 文件偏移/RVA/VA → 原始字节 → 修改字节（patch）→ 验证命令与预期输出；每步给可复现输入。

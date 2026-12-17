# 腾讯 ACE 反作弊检测面与绕过（工程备忘）

> 对象：腾讯 Anti-Cheat Expert（ACE / TenProtect）保护的游戏客户端（Windows x64）。
> 说明：以下模块名/设备名/检测项随游戏与 ACE 版本变化，先按 §1 枚举确认，再按 §4~§8 实施；所有章节给出可直接执行的命令或代码位置。

## 1. 资产枚举（3 分钟定性）

```powershell
# 目标进程模块 + ACE 用户态组件
Get-Process -Name DemoGame | ForEach-Object { $_.Modules | Where-Object { $_.ModuleName -match 'ACE|TenProtect|Tenio|tp' } | Select ModuleName,FileName,BaseAddress,ModuleMemorySize }
# 已加载内核驱动（需管理员）
driverquery /v | findstr /i "ACE tp TenProtect"
# 设备对象名（WinObj / 内核调试）
Get-CimInstance Win32_SystemDriver | Where-Object { $_.Name -match 'ACE|tp' } | Select Name,DisplayName,PathName,State,StartMode
# 句柄与权限（自己进程被 ACE 回调剥离的权限）
whoami /priv
```

常见 ACE 组件（以实测为准）：用户态 `ACE-Base.dll`、`ACE-Game.dll`、`ACE-Guard.dll`、`ACE-Update.dll`、`TenioDL.dll`；内核 `ACE-Base.sys`、`ACE-Game.sys`、`ACE-Guard.sys`（部分游戏用 `tp` 前缀）。设备名/IOCtl 编号每版本可变，枚举 `\Device\*` 与驱动 `DriverObject->MajorFunction` 或逆向定位。

## 2. 检测面总览

| 检测层 | ACE 行为 | 常见检测点 | 规避方向 |
|---|---|---|---|
| 进程/句柄 | `ObRegisterCallbacks` 注册 `PsProcessType/PsThreadType` 前置回调 | 外部进程 `OpenProcess(PROCESS_VM_READ/WRITE)` 被剥离权限；扫描句柄持有者 | 不拿进程句柄：用本工程内核驱动 `MmCopyVirtualMemory`（`driver/RwDriver.c`）做读；必须拿句柄时用最小权限 + 句柄降权/复制 |
| 模块/驱动 | `PsSetLoadImageNotifyRoutine`、驱动列表、证书校验 | 未签名/黑名单驱动；新模块加载；PE 头特征 | 驱动独立签名/测试签名或 BYOVD 映射；加载后擦 PE 头；避免已知黑名单驱动名/哈希 |
| 线程 | 枚举进程线程、`CreateRemoteThread` 回调、EIP 位于非镜像区 | 远程线程起点在 `VirtualAlloc` 内存；新增线程 | 不创建远程线程：驱动读内存 + 外部 overlay；必须注入时 Manual Map 后劫持现有线程/APC，避免可执行私有页（`PAGE_EXECUTE_READWRITE` → 改 `PAGE_EXECUTE_READ`） |
| 内存扫描 | 定期 CRC/特征扫描、读取本进程内存、检查代码段完整性 | 硬编码 hook 字节、修改 `.text`、写入的 DLL 特征 | 只读不写：不 patch 客户端代码；hook 放驱动/外部；分散读（每次 ≤0x1000、随机间隔、只读实体小块） |
| 心跳/行为 | 服务端心跳包 + 统计（命中率、后坐力、转向曲线） | 瞄准角度突变、命中率/爆头率异常、在线时长/操作节奏 | 平滑（`smooth=4.0` 起）+ 抖动（`jitter_pixels=1~2`），只按右键触发；限制 FOV（120px）；不做穿墙/瞬瞄 |
| 窗口/显示 | 枚举窗口类名/标题、DWM 截图、`SetWindowDisplayAffinity` 检查 | 已知 overlay 窗口名、透明全屏 topmost 窗口、截图可见绘制 | 窗口类名随机化（工程当前 `GenieOverlayClass` 需改随机字符串）、`WS_EX_TOOLWINDOW`、`WS_EX_LAYERED`；截图规避：`SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE)`（Win10 2004+）但可能被 ACE 检测此 API，二选一需实测 |
| 输入 | RawInput / 低层鼠标钩子 / 鼠标设备栈检测 | `SendInput`/`mouse_event` 注入标志、无物理设备包 | 用 `MouClass`/`MouHid` 过滤驱动或硬件 HID 鼠标；至少用 `SendInput` 相对位移 + 平滑，不使用绝对跳转 |
| 文件/配置 | 扫描同目录/临时目录可疑文件（dll/exe/driver） | `rw_client.exe`/`RwDriver.sys` 文件名/字符串 | 改名、混淆字符串、内存加载、运行目录不放工程文件名 |
| 驱动自身检测 | 枚举驱动对象/设备、`ObOpenObjectByName`、`NtQuerySystemInformation` | 固定设备名 `\Device\GenieRw`、固定 IOCTL 码 | 编译期随机化：改 `ioctl.h` 的 `GENIE_DEVICE_NAME`、IOCTL function 号；驱动加载后隐藏设备/符号链接或卸载符号链接仅留 IRP 入口 |

## 3. 本工程读写链与 ACE 的关系

- 驱动 `tools/game/driver/RwDriver.c`：`DriverEntry` → `IoCreateDevice(\Device\GenieRw)` → `IoCreateSymbolicLink(\DosDevices\GenieRw)` → `IRP_MJ_DEVICE_CONTROL` 三个 IOCTL：
  - `IOCTL_GENIE_PING`：回填 `reserved=0xCAFE1234`
  - `IOCTL_GENIE_READ`：`PsLookupProcessByProcessId` + `MmCopyVirtualMemory(target→current, UserMode)`，单次 ≤ `0x1000`
  - `IOCTL_GENIE_WRITE`：反向复制
- ACE 的 `ObRegisterCallbacks` 只作用于**句柄打开**；`MmCopyVirtualMemory` 在驱动内用 `PEPROCESS` 直接拷贝，不经过进程句柄，因此绕开句柄权限剥离。前提：驱动已加载且未被 ACE 驱动名单拦截。
- 编译（WDK）：`tools\game\driver\build_driver.bat`；测试加载（管理员）：
```powershell
bcdedit /set testsigning on   # 重启；或在虚拟机/测试机做
sc create GenieRw type= kernel start= demand binPath= "D:\...\RwDriver.sys"
sc start GenieRw
# 验证
tools\game\client\rw_client.exe --name DemoGame.exe --read 0x140000000 0x40
```
- 改用第三方易受攻击驱动（BYOVD）加载本驱动时，必须保证驱动未被 HVCI/驱动黑名单拦截；ACE 会扫描加载的未签名驱动，本驱动无签名时优先在测试环境验证。

## 4. 实机偏移表流程（必须按版本重做）

1. 静态 dump：
   - Unity il2cpp：`Il2CppDumper libil2cpp.so global-metadata.dat DUMP_DIR` → `dump.cs`；PC 版 `GameAssembly.dll + global-metadata.dat` 同理。
   - Unreal：DumpSDK / UE4SS / SDK generator 输出 `CppSDK` 头文件。
2. 解析：`python tools/game/tools/offset_dump_parse.py dump.cs --out offsets.json`
3. 特征码扫描（实机运行游戏 + 管理员）：
```powershell
python tools\game\tools\pattern_scan.py --pid 1234 --module DemoGame.exe --pattern "48 8B 05 ?? ?? ?? ?? 48 8B 88" --json
```
4. 填写 `offsets/offsets.ini`（与 `offsets.example.json` 字段对应）：
   - `view_matrix`：16 float（ViewProjection）；`entity_list`：实体指针数组；`entity_pos/team/health`：实体字段偏移；`local_pos/local_team`：本地玩家字段；`max_entities=64`、`entity_stride=8`。
5. 验证：`rw_client --name DemoGame.exe --read <base+view_matrix> 0x40` 应读到合理浮点矩阵；用 ESP 观察方框是否跟随实体。
6. 版本更新：重复步骤 2~4，diff `offsets.json` 的字段偏移；偏移失效时只改 `offsets.ini`，不改代码。

## 5. ESP overlay 关键点（`esp/esp_overlay.cpp`）

- 窗口：`WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE`；屏幕尺寸取 `SM_CXVIRTUALSCREEN/SM_CYVIRTUALSCREEN`，全屏覆盖。
- 绘制：32bpp DIBSection + GDI（`Rectangle`/`FillRect`/`TextOutW`）；GDI 写 alpha=0，帧末统一 `px[i] |= 0xFF000000` 后 `UpdateLayeredWindow(ULW_ALPHA)` 才能显示。
- W2S：当前采用 `w = m[3]*x + m[7]*y + m[11]*z + m[15]`、平移 `m[12..14]` 布局；若目标矩阵为行主序（平移在 `m[3]/m[7]/m[11]`），在 `W2S()` 内对调矩阵索引即可（见代码注释）。
- 反检测：每帧 `Sleep(16)`（60FPS），窗口隐藏键 `INSERT`、退出 `END`；正式使用前把窗口类名/标题改为随机字符串，避免被枚举特征命中。

## 6. 自瞄（`aimbot/aimbot.cpp`）

- 目标选择：遍历 `entity_list`，过滤 `team == localTeam`、`0 < hp <= 1000`；仅选屏幕距离（像素）≤ `fov_pixels`（默认 120）的最近敌人。
- 平滑：`dx = (targetX - cx) / smooth`，`smooth=4.0` 起；`jitter_pixels=1~2` 加随机偏移；1000Hz 循环 `Sleep(1)`。
- 输入：`SendInput(MOUSEEVENTF_MOVE)` 相对移动；若 ACE 拦截注入输入，改用驱动级鼠标（MouClass 过滤驱动）或硬件 HID；`aim_key=2`（VK_RBUTTON 右键按住触发）。
- 建议参数：`fov_pixels=120`（压到 60~90 更隐蔽）、`smooth=4.0~8.0`、`jitter_pixels=1`；避免锁头/自动扳机以减少行为统计异常。

## 7. 注入链（`injector/manual_map.cpp` 与 `client`）

- Manual Map 步骤：读 DLL → 校验 PE32+ → `VirtualAllocEx(SizeOfImage)` → 写 headers/sections → 重定位（`IMAGE_REL_BASED_DIR64`）→ 按远端模块基址解析导入（`GetRemoteModuleBase + (GetProcAddress - localBase)`）→ 写回修正节 → `VirtualProtectEx` 设置 `PAGE_EXECUTE_READ` → shellcode 调 `DllMain(base, DLL_PROCESS_ATTACH, 0)`（`mov rcx/rdx/r8; mov rax; call rax; ret`）→ `CreateRemoteThread`。
- 相比 `inject_dll.py`（`CreateRemoteThread + LoadLibraryW`）：不调用 `LoadLibrary`，无模块加载事件（规避 `PsSetLoadImageNotifyRoutine` 通知）；但 `CreateRemoteThread` 本身可能被线程回调检测，最终方案用驱动 APC/线程劫持替代。
- 句柄与线程隐藏：客户端只开 `PROCESS_VM_READ|VM_WRITE|VM_OPERATION|CREATE_THREAD`，不开 `PROCESS_ALL_ACCESS`；正式环境用驱动完成映射避免目标进程句柄。

## 8. 反检测自测清单（每项给出判据）

| # | 检查 | 命令/方法 | 通过判据 |
|---|---|---|---|
| 1 | 模块列表无 DIY 模块 | `Get-Process -Name DemoGame \| % { $_.Modules.ModuleName }` | 无 `payload.dll`/`RwDriver` 用户态模块 |
| 2 | 驱动列表无固定名 | `driverquery /v \| findstr GenieRw`（加载后） | 实测是否被 ACE 拦截/蓝屏；可在加载后卸载/改名 |
| 3 | 无 `OpenProcess` 高权限句柄 | Process Hacker 查看句柄 | `rw_client/esp/aimbot` 使用驱动时不持有目标进程句柄 |
| 4 | 无新增远程线程 | Process Hacker Threads | 只使用外部 overlay，不创建远程线程 |
| 5 | 无代码段修改 | `rw_client --read` 对比原始 CRC | 不改 `.text`（本工程纯外部读） |
| 6 | 窗口不可被已知特征枚举 | `EnumWindows` 查类名 | 类名/标题随机化，非 `GenieOverlay` 默认 |
| 7 | DWM 截图不可见（可选） | 截图检查 | `SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE)` 生效（ACE 是否检测该 API 需实测） |
| 8 | 输入非注入标志 | 查看 RawInput/鼠标栈 | 平滑相对位移；必要时换驱动鼠标 |
| 9 | 内存扫描频率低 | 驱动读 4096B/块、随机间隔 200ms | 无批量 RPM/大块读取 |
| 10 | 行为指标正常 | 10 分钟对局统计 | 命中率/爆头率/反应时间接近人类基线 |

## 9. 限制与风险（工程事实）

- ACE 持续更新：模块名、IOCTL 号、加密指针、检测策略每版本变化；静态偏移表必须随版本重扫。
- 内核驱动在启用 HVCI/驱动签名强制 + 驱动黑名单的机器上无法直接加载；需要使用测试签名环境/BYOVD 或内存加载方案。
- `MmCopyVirtualMemory` 读受保护进程/受 ACE 自保护内存可能失败；读失败时缩小块（0x100~0x1000）或改用 `KeStackAttachProcess + MmCopyMemory`。
- 没有任何方案能保证不被封号；本工程提供的是可实测、可迭代的源码与流程，不是保证通过检测的结论。

# Genie Game Toolkit（ACE/偏移/ESP/自瞄/驱动读写）

目录结构：
- `ioctl.h` — 驱动/客户端共享 IOCTL 与 `GENIE_RW_REQ`(pid/address/size/data[4096])
- `common/rw.h` — 客户端公共头：OpenDriver / Rw::Read/Write（驱动优先，`--rpm` 回退）/ FindPidByName / GetModuleBase
- `driver/RwDriver.c` — WDM 驱动：`\Device\GenieRw`，`IOCTL_GENIE_PING/READ/WRITE`，`MmCopyVirtualMemory`
- `driver/build_driver.bat` + `driver/RwDriver.inf`
- `client/rw_client.cpp` — CLI：PID/模块基址、读写、通配特征码扫描
- `injector/manual_map.cpp` — x64 外部 manual map（headers/sections/reloc/imports/shellcode 调 DllMain）
- `esp/esp_overlay.cpp` — 外置分层窗口 ESP（W2S、方框/血条/距离）
- `aimbot/aimbot.cpp` — 平滑自瞄（FOV/smooth/抖动/右键触发）
- `offsets/offsets.example.json` + `offsets.ini` — 偏移表 schema 与 INI
- `tools/offset_dump_parse.py` — 解析 dump.cs → offsets JSON
- `tools/pattern_scan.py` — 模块内特征码扫描（`??` 通配）
- `docs/ace-bypass.md` — ACE/TenProtect 检测面、绕过与自测清单

## 构建

```bat
:: x64 Native Tools Command Prompt for VS 2022
cd D:\dsh-home\plugins\dsh-genie\tools\game
build_all.bat
:: 驱动需 WDK（管理员）：
driver\build_driver.bat
bcdedit /set testsigning on  (重启)
sc create GenieRw type= kernel start= demand binPath= "D:\dsh-home\plugins\dsh-genie\tools\game\driver\RwDriver.sys"
sc start GenieRw
```

## 运行

```powershell
# 驱动验证
.\client\rw_client.exe --name DemoGame.exe --read 0x140000000 0x40
# 特征码扫偏移
.\client\rw_client.exe --name DemoGame.exe --module DemoGame.exe --pattern "48 8B 05 ?? ?? ?? ?? 48 8B 88"
# Python 扫描（管理员）
python tools\pattern_scan.py --name DemoGame.exe --module DemoGame.exe --pattern "48 8B 05 ?? ?? ?? ?? 48 8B 88" --json
# 偏移表：把 offsets.ini 放到 esp/aimbot 同目录（或作为参数传入）
.\esp\esp_overlay.exe offsets.ini
.\aimbot\aimbot.exe offsets.ini
# Manual Map
.\injector\manual_map.exe <pid> payload.dll
```

详细参数、ACE 检测面与自测见 `docs/ace-bypass.md`；偏移表更新见 §4。

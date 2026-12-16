# IPA 破解全流程（IPA Crack Playbook）

环境：macOS（部分步骤可在 Linux）+ 已越狱设备/ TrollStore（巨魔）/ 可自签设备。工具：`frida`、`frida-tools`、`objection`、`frida-ios-dump`、`bagbak`、`class-dump`、`ldid`、`optool`、`codesign`、`ios-deploy`、Hopper/Ghidra/IDA、Xcode。

## 0. 准备

- 设备：`frida-ps -U`、`idevice_id -l`（libimobiledevice）
- 目标：`plutil -p Payload/App.app/Info.plist | grep -E "CFBundleIdentifier|CFBundleExecutable"`

## 1. 解密 App Store 二进制（cryptid）

```bash
otool -l Payload/App.app/App | grep -A4 LC_ENCRYPTION_INFO_64   # cryptid 1 = 加密，0 = 已解密
```

越狱/TrollStore 设备上运行 App 后：

```bash
frida-ios-dump -o out.ipa com.example.app        # 或：bagbak com.example.app
```

解密后再 `otool` 看 `cryptid 0`，然后解包：

```bash
unzip app.ipa -d out
ls Payload/App.app
```

## 2. 静态分析

```bash
class-dump -H Payload/App.app/App -o headers
strings Payload/App.app/App | grep -iE "vip|license|pro|expire|activate|premium"
nm -U Payload/App.app/App | head
```

用 Hopper/Ghidra 打开 Mach-O，找校验函数（类名/方法名如 `-[Check isVip]`、`-[LicenseManager verify]`）。

## 3. 动态 hook（Frida / Objection）

```javascript
if (ObjC.available) {
  var C = ObjC.classes.Check;                        // 换成真实类名
  if (C) {
    Interceptor.attach(C["- isVip"].implementation, {
      onLeave: function (ret) { ret.replace(ptr(1)); }
    });
  }
}
```

```bash
frida -U -n AppName -l hook.js
```

- 枚举类/方法：`objection -g com.example.app explore` → `ios hooking list classes` / `ios hooking list class_methods <Class>`。
- SSL pinning：`objection -g com.example.app explore` → `ios sslpinning disable`，或 hook `SSL_get_verify_result` / `SecTrustEvaluate`。
- 越狱/frida 检测：hook 检测函数或字符串 patch；dump class 列表定位。
- 原生校验：`Session.findModuleByName("App")` 或 `Module.findExportByName` + `Interceptor.replace`。

## 4. 重打包 / 注入 / 签名

**方式 A：dylib 注入（越狱/TrollStore）**

```bash
optool install -c load -p @executable_path/hook.dylib -t Payload/App.app/App
codesign --force --deep --sign - Payload/App.app
codesign --verify --verbose=4 Payload/App.app
cd out && zip -qr ../out.ipa Payload
```

**方式 B：直接 patch Mach-O**（Hopper/Ghidra 改指令或用 ldid 给 entitlements）

```bash
ldid -S Payload/App.app/App
codesign --force --deep --sign - Payload/App.app
```

安装：

```bash
ios-deploy --bundle out.ipa          # 或 Xcode → Devices、TrollStore、AltStore/Sideloadly
```

## 5. 常见失败点

| 现象 | 处理 |
|---|---|
| 安装成功但闪退 | 看 `idevicesyslog` / Xcode Devices 日志；多为签名/越狱检测/加密未解开 |
| `codesign` 报 `resource fork` | `xattr -cr Payload/App.app` 清扩展属性后重签 |
| frida attach 不上 | 确认设备已越狱与 frida-server 架构匹配；`frida-ps -U` 是否列出 |
| class-dump 无输出 | 二进制仍加密（cryptid=1）→ 先 §1 解密；或为 Swift/符号被剥离 |
| 重打包后无法启动 | 需要正确 entitlements / ldid -S；或安装渠道不支持自签 |

## 6. 判据

- `cryptid 0`（已解密）；`codesign --verify --verbose=4 Payload/App.app` 通过；
- 启动无购买/激活提示，付费功能解锁，杀进程重启后仍有效。

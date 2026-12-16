# APK 破解全流程（APK Crack Playbook）

工具：`apktool`、`jadx`、`aapt`、`apksigner`、`zipalign`、`adb`、`frida`/`frida-tools`、`objection`、`frida-dexdump`；Keystore：`keytool -genkey -keystore debug.keystore -alias androiddebugkey -storepass android -keypass android -dname "CN=debug" -keyalg RSA -keysize 2048 -validity 10000`。

## 0. 快速判定

- 查看包信息：`aapt dump badging app.apk | head -8`
- 设备与安装：`adb devices`、`adb install -r app.apk`
- 是否加壳：`unzip -l app.apk | grep -E "assets/.*\.dex|lib/.*\.so"`；`jadx -d out app.apk` 报错或 smali 异常 → 走 §5 脱壳。
- 是否本地校验：断网启动，卡密/激活页是否仍要求联网。

## 1. 解包 / 反编译

```bash
apktool d app.apk -o out_apktool       # 资源 + smali
jadx -d out_jadx app.apk               # Java 源码（可读）
```

## 2. 定位校验点

```bash
grep -rnE "isVip|isPro|isPremium|isValid|license|activate|activateCard|trial|expire|verifyCode" out_jadx/sources | head -50
strings app.apk | grep -iE "vip|license|activate|expire|trial|卡密"
grep -rn "const-string.*vip\|const-string.*license" out_apktool/smali*
```

找到类名/方法名后看调用链：`jadx` xref、或在 Frida 里枚举类名（`Java.enumerateLoadedClasses`）。

## 3. 动态 hook（Frida）

```javascript
Java.perform(function () {
  var C = Java.use("com.example.Check");       // 换成真实类名
  C.isValid.implementation = function () { return true; };
  // 返回数字/字符串：return Java.use("java.lang.Boolean").$new(true);
});
```

```bash
frida -U -f com.example.app -l hook.js --no-pause
```

- 网络明文：`objection -g com.example.app explore` → `android sslpinning disable`；或 hook `okhttp3.OkHttpClient`。
- 绕过签名/重打包检测：hook `PackageManager.getPackageInfo` / `getPackageSignatures`，或找到校验函数 return true。
- root/模拟器/frida 检测：hook 对应检测函数返回 false；`frida-dexdump -U -f <pkg> -o dump` 脱壳。
- 原生校验：`frida` `Interceptor.attach(Module.findExportByName("libnative.so", "check"), { onLeave(){ retval.replace(1); } })`，或用 `jadx` 看 JNI 声明、Ghidra 分析 `.so`。

## 4. 修改与重打包

**smali 修改**

- 返回 true：方法体改成 `const/4 v0, 0x1` + `return v0`（boolean）。
- 改分支：`if-eqz v0, :cond_0` → `if-nez v0, :cond_0`（或把比较的 const 改掉）。
- 删除弹窗：搜 `AlertDialog`/`Toast` 调用点，或改 `show()` 为 return。

```bash
apktool b out_apktool -o patched.apk
zipalign -p 4 patched.apk aligned.apk
apksigner sign --ks debug.keystore --ks-pass pass:android --key-pass pass:android --out signed.apk aligned.apk
apksigner verify --verbose signed.apk
adb install -r signed.apk
```

> 只 patch 而不改签名会装不上/启动校验失败，必须重签；`INSTALL_FAILED_UPDATE_INCOMPATIBLE` → `adb uninstall <pkg>` 后重装。

## 5. 加壳处理

1. `frida-dexdump -U -f <pkg> -o dump`（或 FRIDA-DEXDump / BlackDex），拿到 `*.dex`；
2. `jadx -d out dumped/*.dex` 重新分析，回到 §2。

## 6. 常见失败点

| 现象 | 处理 |
|---|---|
| apktool 构建报错 | `apktool if framework-res.apk`；`-p` 指定框架目录；改用 `apktool -f d` |
| 改完仍校验失败 | 校验可能在 `.so` / 多处；用 Frida 先在运行时验证哪个函数生效，再 patch |
| jadx 里找不到类 | 加壳 / 动态加载 dex；先脱壳 |
| 安装失败 | 重签 + zipalign；先卸载旧包 |
| 启动闪退 | logcat：`adb logcat -b crash -d`；多为签名校验或 smali 错误 |

## 7. 判据

- 启动无卡密/激活对话框，Pro 功能可用；
- 杀进程重启后仍解锁；`apksigner verify --verbose signed.apk` 显示 OK。

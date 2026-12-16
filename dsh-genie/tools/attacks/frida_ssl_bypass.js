// frida_ssl_bypass.js — Android/iOS SSL Pinning + root/jailbreak 检测绕过（Frida 脚本）
// 用法: frida -U -f <pkg> -l frida_ssl_bypass.js --no-pause
// 或在已附加进程: frida -U -n <App> -l frida_ssl_bypass.js

function log(s) { console.log("[ssl-bypass] " + s); }

Java.perform(function () {
  try {
    var SSLContext = Java.use("javax.net.ssl.SSLContext");
    var TrustManager = Java.use("javax.net.ssl.X509TrustManager");
    var tm = Java.registerClass({
      name: "com.genie.TrustAllManager",
      implements: [TrustManager],
      methods: {
        checkClientTrusted: function () {},
        checkServerTrusted: function () {},
        getAcceptedIssuers: function () { return []; },
      },
    });
    var sslInit = SSLContext.init.overload("[Ljavax.net.ssl.KeyManager;", "[Ljavax.net.ssl.TrustManager;", "java.security.SecureRandom");
    sslInit.implementation = function (km, tms, sr) {
      var trustAll = [tm.$new()];
      this.init(km, trustAll, sr);
      log("SSLContext.init replaced with TrustAll");
    };
  } catch (e) { log("SSLContext hook failed: " + e); }

  try {
    var X509TrustManager = Java.use("javax.net.ssl.X509TrustManager");
    X509TrustManager.checkClientTrusted.implementation = function () {};
    X509TrustManager.checkServerTrusted.implementation = function () {};
    log("X509TrustManager hooked");
  } catch (e) {}

  try {
    var OkHostname = Java.use("okhttp3.internal.tls.OkHostnameVerifier");
    OkHostname.verify.overload("java.lang.String", "javax.net.ssl.SSLSession").implementation = function () { return true; };
    log("OkHttp hostname verifier bypassed");
  } catch (e) {}

  try {
    var HttpsURLConnection = Java.use("javax.net.ssl.HttpsURLConnection");
    var hv = Java.use("org.apache.http.conn.ssl.SSLConnectionSocketFactory");
  } catch (e) {}

  // Root / Frida detection bypass
  try {
    var RootCheck = ["android.os.Build", "java.lang.System"];
    var isRooted = Java.use("java.io.File").exists;
    // common root binaries: intercept Runtime.exec "which su"
    var Runtime = Java.use("java.lang.Runtime");
    Runtime.exec.overload("java.lang.String").implementation = function (cmd) {
      if (/su|magisk|frida|busybox/i.test(cmd)) { return this.exec("/bin/true"); }
      return this.exec(cmd);
    };
    log("Runtime.exec root-check bypassed");
  } catch (e) {}

  try {
    var PackageManager = Java.use("android.app.ApplicationPackageManager");
    var getPM = Java.use("android.content.pm.PackageManager");
    PackageManager.getPackageInfo.overload("java.lang.String", "int").implementation = function (name, flags) {
      if (/com\.noshufou\.android\.su|eu\.chainfire\.supersu|top\.johnwu\.magisk|de\.robv\.android\.xposed\.installer|re\.frida\.server/i.test(name)) {
        throw this.getPackageInfo("com.android.settings", flags);
      }
      return this.getPackageInfo(name, flags);
    };
    log("Root package checks bypassed");
  } catch (e) {}
});

if (ObjC.available) {
  try {
    var NSURLSession = ObjC.classes.NSURLSession;
    if (NSURLSession) {
      var sel = "- URLSession:didReceiveChallenge:completionHandler:";
      if (NSURLSession[sel]) {
        Interceptor.attach(NSURLSession[sel].implementation, {
          onEnter: function (args) {
            var challenge = new ObjC.Object(args[2]);
            var completion = args[3];
            if (challenge && challenge.respondsToSelector_("protectionSpace")) {
              var space = challenge.protectionSpace();
              if (space && String(space.authenticationMethod()) === "NSURLAuthenticationMethodServerTrust") {
                var cred = ObjC.classes.NSURLCredential.credentialForTrust_(space.serverTrust());
                var block = new ObjC.Block(completion);
                block(1, cred);
                log("iOS NSURLSession challenge bypassed");
              }
            }
          },
        });
      }
    }
  } catch (e) { log("iOS hook failed: " + e); }
  try {
    if (ObjC.classes.SSLKill) log("SSLKillSwitch available");
    var NSURLConnection = ObjC.classes.NSURLConnection;
    // common class method: + (BOOL)canHandleRequest / custom pinning
  } catch (e) {}
}
log("loaded");

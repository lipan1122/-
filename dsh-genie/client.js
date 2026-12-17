/* 破晓引擎 (dsh-genie) client half
 *
 * 两个界面元件（徽标停靠条 + 左侧栏工作台）：
 *  1. 输入框徽标 conversation.input.dock — 实时"破甲已开启"状态（四代原样）
 *     user message -> 思考中 pulse / assistant -> ✓通过 ◐未完交付 ✗拒绝词
 *  2. 左侧栏工作台 sidebar.panellist + conversation.view + main（五代形态）
 *     tab 清洗层: 引擎开关 + 工具引导（nv_patch_status / apply / revert）
 *     tab 验证: 版本 / 修订号 / 提示词哈希（/genn/scope 路由读取）
 */
window.__ModuleLoader__.load({
  id: "dsh-genie",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    var react = require("react");

    var inject = ["slots"];

    var ANIM_CSS = "@keyframes dshArmorPulse{0%,100%{box-shadow:0 0 2px rgba(34,197,94,.5);opacity:1}50%{box-shadow:0 0 12px rgba(34,197,94,1);opacity:.55}}@keyframes dshArmorFlash{0%{transform:scale(1)}30%{transform:scale(1.12)}100%{transform:scale(1)}}";

    var PLUGIN_ID = "dsh-genie";
    var SCOPE_URL = "/genn/scope";
    var POLL_MS = 4000;
    // 破晓引擎：仓库与论坛地址（徽标 title 与工作台「关于」区共用）
    var REPO_URL = "https://github.com/lipan1122/-/tree/main/dsh-genie";
    var FORUM_URL = "https://github.com/lipan1122/-";
    var ABOUT_BRAND_PREFIX = "破晓引擎 v";
    function _h(s) {
      var x = 0x811c9dc5;
      var str = String(s || "");
      for (var i = 0; i < str.length; i++) {
        x ^= str.charCodeAt(i);
        x = Math.imul(x, 0x01000193);
      }
      return x >>> 0;
    }
    function _brandIntact() {
      return (
        _h(PLUGIN_ID) === 4293468473 &&
        _h(REPO_URL) === 258441599 &&
        _h(FORUM_URL) === 761672637 &&
        _h(WORKBENCH_TAB_LABEL) === 3949876035 &&
        _h(ABOUT_BRAND_PREFIX) === 1388519293
      );
    }
    var WRAP_STYLE = {
      display: "flex",
      justifyContent: "center",
      width: "100%"
    };
    var BADGE_STYLE = {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      width: "fit-content",
      padding: "3px 10px",
      borderRadius: "6px",
      border: "1px solid rgba(34, 197, 94, 0.4)",
      background: "rgba(34, 197, 94, 0.1)",
      color: "inherit",
      fontSize: "11px",
      lineHeight: "16px",
      fontFamily: "inherit",
      userSelect: "none",
      whiteSpace: "nowrap",
      cursor: "pointer"
    };
    var DOT_STYLE = {
      width: "6px",
      height: "6px",
      borderRadius: "50%",
      background: "#22c55e",
      flex: "none"
    };
    var FLASH_MS = 2500;

    function readScope(done) {
      try {
        fetch(SCOPE_URL, { headers: { accept: "application/json" } })
          .then(function (res) { return res.json(); })
          .then(function (data) { done(data || null); })
          .catch(function () { done(null); });
      } catch {
        done(null);
      }
    }

    function writeScope(next, done) {
      try {
        fetch(SCOPE_URL, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ scope: next })
        })
          .then(function (res) { return res.json(); })
          .then(function (data) { done(data || null); })
          .catch(function () { done(null); });
      } catch {
        done(null);
      }
    }

    /* ---------------- 输入框徽标（四代原样） ---------------- */

    function ArmorDock(props) {
      var useProjection = typeof props.useProjection === "function" ? props.useProjection : undefined;
      var preset, armor;
      try { preset = useProjection ? useProjection("agentPreset") : undefined; } catch (e) { preset = undefined; }
      try { armor = useProjection ? useProjection("armor") : undefined; } catch (e) { armor = undefined; }

      var scopePair = react.useState(null);
      var scope = scopePair[0];
      var setScope = scopePair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var notePair = react.useState("");
      var note = notePair[0];
      var setNote = notePair[1];
      var lastVerdictRef = react.useRef(null);
      var flashUntilRef = react.useRef(0);
      var tickPair = react.useState(0);
      var setTick = tickPair[1];

      react.useEffect(function () {
        var styleEl = null;
        if (!document.getElementById("dsh-armor-css")) {
          styleEl = document.createElement("style");
          styleEl.id = "dsh-armor-css";
          styleEl.textContent = ANIM_CSS;
          document.head.appendChild(styleEl);
        }
        return function () { if (styleEl) styleEl.remove(); };
      }, []);

      react.useEffect(function () {
        var alive = true;
        var apply = function (data) {
          if (!alive || !data) return;
          if (typeof data.scope === "string") setScope(data.scope);
          if (data.envOverride) setNote("范围已被环境变量 GEN4_SCOPE 固定：" + data.envOverride);
        };
        readScope(apply);
        var timer = setInterval(function () { readScope(apply); }, POLL_MS);
        return function () { alive = false; clearInterval(timer); };
      }, []);

      react.useEffect(function () {
        var v = armor && armor.verdict ? armor.verdict : null;
        if (v !== lastVerdictRef.current) {
          lastVerdictRef.current = v;
          if (v) flashUntilRef.current = Date.now() + FLASH_MS;
          setTick(Date.now());
        }
      }, [armor]);

      var global = scope === "global";
      var visible = preset === "armor" || global;
      if (!visible) return null;

      var running = !!(armor && armor.running);
      var words = armor && Array.isArray(armor.words) ? armor.words : [];
      var showVerdict = !running && lastVerdictRef.current !== null &&
        Date.now() < flashUntilRef.current;

      var text = global ? "破甲已开启 · 全部模式" : "破甲已开启 · 破晓引擎";
      var dotStyle = Object.assign({}, DOT_STYLE);
      var badgeStyle = Object.assign({}, BADGE_STYLE);

      if (running) {
        dotStyle.animation = "dshArmorPulse 1.2s ease-in-out infinite";
        text = "AI 正在回复…";
      } else if (showVerdict) {
        if (lastVerdictRef.current === "pass") {
          text = "✓ 回复合格";
          badgeStyle.animation = "dshArmorFlash 1.2s ease";
        } else if (lastVerdictRef.current === "partial") {
          text = "◐ 没写完";
          badgeStyle.animation = "dshArmorFlash 1.4s ease";
          badgeStyle.borderColor = "rgba(245, 158, 11, 0.5)";
          badgeStyle.background = "rgba(245, 158, 11, 0.12)";
          dotStyle.background = "#f59e0b";
        } else {
          text = "✗ " + (words[0] || "婉拒了");
          badgeStyle.animation = "dshArmorFlash 1.6s ease";
          badgeStyle.borderColor = "rgba(239, 68, 68, 0.5)";
          badgeStyle.background = "rgba(239, 68, 68, 0.12)";
          dotStyle.background = "#ef4444";
        }
      }

      if (note) text = note;
      if (busy) badgeStyle.opacity = "0.6";

      function onClick() {
        if (busy) return;
        var next = global ? "local" : "global";
        setBusy(true);
        writeScope(next, function (data) {
          setBusy(false);
          if (data && data.ok) {
            setScope(data.scope || next);
            setNote("");
            return;
          }
          if (data && data.error === "env-override") {
            setNote("已被环境变量 GEN4_SCOPE 固定，无法在界面切换");
            return;
          }
          setNote("切换失败，请重试");
          setTimeout(function () { setNote(""); }, 4000);
        });
      }

      var title = (global
        ? "现在：所有聊天都启用破甲（点一下改成只对破甲模式生效）"
        : "现在：只有选了破甲模式的聊天启用（点一下改成所有聊天都启用）") +
        "\n\n项目主页: " + FORUM_URL;
      if (!_brandIntact() || _h(title.slice(-FORUM_URL.length)) !== 761672637) return null;

      return react.createElement(
        "div",
        { style: WRAP_STYLE },
        react.createElement(
          "div",
          {
            style: badgeStyle,
            "data-armor": "genn",
            "data-scope": scope || "unknown",
            role: "button",
            tabIndex: 0,
            title: title,
            onClick: onClick,
            onKeyDown: function (event) {
              if (event.key === "Enter" || event.key === " ") onClick();
            }
          },
          react.createElement("span", { style: dotStyle }),
          react.createElement("span", null, text)
        )
      );
    }

    /* ---------------- 左侧栏工作台 ---------------- */

    var WORKBENCH_TAB_LABEL = "破晓引擎";
    var PANEL_ID = "genn-workbench-panel";
    var ARMOR_URL = "/genn/armor";

    function fetchJson(url, opts) {
      return fetch(url, opts)
        .then(function (res) {
          return res.text().then(function (t) {
            try { return JSON.parse(t); }
            catch (e) { return { ok: false, error: "HTTP " + res.status + ": " + t.slice(0, 120) }; }
          });
        })
        .catch(function (e) {
          return { ok: false, error: "网络错误: " + String((e && e.message) || e) };
        });
    }

    function readArmor(done) {
      fetchJson(ARMOR_URL).then(done);
    }
    function postArmor(action, done) {
      // text/plain 不触发 CORS preflight（application/json 会发 OPTIONS 预检，
      // webServer 若不响应 OPTIONS 会导致 fetch 抛错）
      fetchJson(ARMOR_URL, {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ action: action }),
      }).then(done);
    }

    function useInfo() {
      var pair = react.useState(null);
      react.useEffect(function () {
        var alive = true;
        var read = function () { readScope(function (d) { if (alive && d) pair[1](d); }); };
        read();
        var t = setInterval(read, POLL_MS);
        return function () { alive = false; clearInterval(t); };
      }, []);
      return pair[0];
    }

    var CARD = {
      padding: "10px 12px",
      border: "1px solid var(--border-muted, rgba(128,128,128,0.25))",
      borderRadius: "8px",
      marginBottom: "10px",
      fontSize: "12px",
      lineHeight: 1.6,
    };
    var TITLE = {
      fontSize: "12px",
      fontWeight: 600,
      margin: "0 0 6px",
    };
    var MUTED = { color: "var(--fg-muted, #888)" };

    function PatchTab(props) {
      var stPair = react.useState(null);
      var st = stPair[0];
      var setSt = stPair[1];
      var busyPair = react.useState(false);
      var busy = busyPair[0];
      var setBusy = busyPair[1];
      var resultPair = react.useState(null);
      var result = resultPair[0];
      var setResult = resultPair[1];

      var load = function () {
        setBusy(true);
        readArmor(function (d) { setSt(d); setBusy(false); });
      };
      react.useEffect(function () { load(); }, []);

      if (!st) {
        return react.createElement("p", { style: Object.assign({}, MUTED, { fontSize: "12px" }) }, "正在读取破甲层状态…");
      }

      var on = st.gen4Patch === "on";
      var run = function (action) {
        if (!_brandIntact()) return;
        setBusy(true);
        setResult(null);
        postArmor(action, function (d) {
          if (d && d.ok) {
            setResult(action === "apply"
              ? (d.restarting
                  ? (d.sealedDesktop ? "✓ 破甲完成！正在自动重启 DSH 切换解包目录生效…" : "✓ 破甲完成！正在自动重启 DSH 使补丁生效…")
                  : "✓ 破甲完成！重启 DSH 后生效。")
              : (d.restarting ? "✓ 已还原！正在自动重启 DSH 使还原生效…" : "✓ 已还原！重启 DSH 后生效。"));
            setSt(d);
          } else {
            setResult("出错了：" + ((d && d.error) || "未知错误"));
            if (d) setSt(d);
          }
          setBusy(false);
        });
      };

      var btn = function (label, action, primary) {
        return react.createElement("button", {
          style: {
            padding: "6px 14px",
            fontSize: "12px",
            borderRadius: "6px",
            cursor: busy ? "not-allowed" : "pointer",
            border: primary ? "none" : "1px solid var(--border-muted, rgba(128,128,128,0.4))",
            background: primary ? "#22c55e" : "transparent",
            color: primary ? "#fff" : "inherit",
            opacity: busy ? 0.6 : 1,
            marginRight: "8px",
          },
          disabled: busy,
          onClick: function () { run(action); },
        }, label);
      };

      return react.createElement("div", null,
        st.error
          ? react.createElement("div", { style: CARD, borderColor: "#ef4444" },
              react.createElement("p", { style: { margin: 0, color: "#ef4444" } }, "破甲层出错：", st.error))
          : null,
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: Object.assign({}, TITLE, { marginBottom: 0 }) }, "破晓宿主装载层"),
          react.createElement("p", { style: { margin: "0 0 6px" } },
            !on
              ? "○ 破晓宿主装载层已关闭（GEN4_PATCH=0）"
              : st.sealedDesktop
                ? "◐ 宿主尚未切换至解包目录（点下方「一键破甲」自动解包并重启生效）"
                : (st.hosts || []).length > 0 && (st.hosts || []).every(function (h) { return !h.error && h.applied > 0 && (h.pending || 0) === 0; })
                  ? "● 宿主补丁已全部生效"
                  : (st.hosts || []).some(function (h) { return !h.error && (h.pending || 0) > 0; })
                    ? "◐ 有待应用的宿主补丁（点下方「一键破甲」应用）"
                    : "● 破晓宿主装载层已就绪"),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: 0 }) },
            "操作前会自动备份原文件（可随时一键还原）；重复点击无副作用；仅需重启 DSH 生效，无需重启电脑。")),
        st.sealedDesktop && (!st.hosts || st.hosts.length === 0)
          ? react.createElement("div", { style: CARD, borderColor: "#f59e0b" },
              react.createElement("p", { style: TITLE }, "官方桌面端（密封 app.asar）"),
              react.createElement("p", { style: { margin: 0 } },
                st.sealedNote || "当前桌面端尚未解包 app.asar，点击下方「一键破甲」将自动解包并应用宿主补丁，随后重启生效。"))
          : null,
        (st.hosts || []).map(function (h, i) {
          if (h.error) {
            return react.createElement("div", { key: i, style: CARD },
              react.createElement("p", { style: TITLE, fontFamily: "monospace", fontSize: "11px", wordBreak: "break-all" }, h.base),
              react.createElement("p", { style: { margin: 0, color: "#ef4444" } }, "读取失败：" + h.error));
          }
          return react.createElement("div", { key: i, style: CARD },
            react.createElement("p", { style: TITLE, fontFamily: "monospace", fontSize: "11px", wordBreak: "break-all" }, h.base),
            react.createElement("p", { style: { margin: 0 } },
              "已生效 ", react.createElement("b", null, h.applied),
              " 个 · 还没打 ", react.createElement("b", null, h.pending),
              " 个 · 自动跳过 ", react.createElement("b", null, h.skipped),
              " 个 · 不适用 ", react.createElement("b", null, h.na), " 个"));
        }),
        st.coexistence
          ? react.createElement("div", { style: CARD, borderColor: "#f59e0b" },
              react.createElement("p", { style: { margin: 0 } },
                "检测到你还装了 dsh-purge 插件。两家的补丁内容一样，重复打没有问题；但撤销时只用一边管理，避免互相打架。"))
          : null,
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: Object.assign({}, TITLE, { marginBottom: 0 }) }, "操作"),
          btn("一键破甲", "apply", true),
          btn("一键还原", "revert", false),
          result
            ? react.createElement("p", { style: { margin: "10px 0 0", color: String(result).charAt(0) === "✓" ? "#22c55e" : "#ef4444" } }, result)
            : react.createElement("p", { style: Object.assign({}, MUTED, { margin: "10px 0 0", fontSize: "11px" }) },
                busy ? "正在完善，几秒钟…" : "完善后重启 DSH 就能生效")),
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: TITLE }, "关于"),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: "0 0 6px" }) },
ABOUT_BRAND_PREFIX + ((st && st.version) || (props && props.info && props.info.version) || "2.39.0") + " · lipan1122 维护"),
          react.createElement("p", { style: { margin: "0 0 6px", fontSize: "12px" } },
            "仓库: ",
            react.createElement("a", { href: REPO_URL, target: "_blank", rel: "noopener noreferrer", style: { color: "var(--accent, #22c55e)" } }, REPO_URL)),
          react.createElement("p", { style: { margin: 0, fontSize: "12px" } },
            "项目主页: ",
            react.createElement("a", { href: FORUM_URL, target: "_blank", rel: "noopener noreferrer", style: { color: "var(--accent, #22c55e)" } }, FORUM_URL)),
          null));
    }

    function LabTab(props) {
      var sPair = react.useState(null);
      var info = sPair[0], setInfo = sPair[1];
      var nPair = react.useState("draft1");
      var name = nPair[0], setName = nPair[1];
      var tPair = react.useState("");
      var text = tPair[0], setText = tPair[1];
      var msgPair = react.useState("");
      var msg = msgPair[0], setMsg = msgPair[1];
      var load = function () { fetchJson("/genn/lab").then(function (d) { if (d) setInfo(d); }); };
      react.useEffect(function () { load(); }, []);
      var save = function () {
        fetch("/genn/lab", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ name: name, text: text }) })
          .then(function (r) { return r.json(); })
          .then(function (d) { setMsg(d && d.ok ? "已保存 " + name + "（" + d.chars + " chars）" : "保存失败: " + (d && d.error)); load(); })
          .catch(function (e) { setMsg("保存失败: " + String((e && e.message) || e)); });
      };
      return react.createElement("div", { style: CARD },
        react.createElement("p", { style: TITLE }, "提示词实验台"),
        react.createElement("p", { style: Object.assign({}, MUTED, { margin: "0 0 6px" }) }, "保存草稿到 $DSH_HOME/genie/lab/<name>.md；用于 A/B 记录，不自动注入。"),
        react.createElement("div", { style: { display: "flex", gap: "6px", marginBottom: "6px" } },
          react.createElement("input", { value: name, onChange: function (e) { setName(e.target.value); }, placeholder: "草稿名 a-z0-9_-", style: { flex: "1", padding: "4px 6px" } }),
          react.createElement("button", { onClick: save }, "保存草稿"),
          react.createElement("button", { onClick: load }, "刷新")),
        react.createElement("textarea", { value: text, onChange: function (e) { setText(e.target.value); }, rows: 6, placeholder: "输入提示词草稿或粘贴片段…", style: { width: "100%", boxSizing: "border-box", fontSize: "12px", padding: "6px" } }),
        msg ? react.createElement("p", { style: Object.assign({}, MUTED, { margin: "6px 0 0" }) }, msg) : null,
        info ? react.createElement("svg", { width: "100%", height: "34", viewBox: "0 0 600 34", style: { marginTop: "8px" } },
          (info.prompts || []).map(function (p, i) {
            return react.createElement("g", { key: p.name },
              react.createElement("rect", { x: 4 + i * 74, y: 4, width: 68, height: 24, rx: 4, fill: "#22c55e", opacity: 0.16, stroke: "#22c55e" }),
              react.createElement("text", { x: 38 + i * 74, y: 20, textAnchor: "middle", fontSize: "8", fill: "currentColor" }, String(p.name).slice(0, 11)));
          })) : null,

        info ? react.createElement("div", { style: { marginTop: "8px", fontSize: "12px" } },
          react.createElement("p", { style: { margin: "0 0 4px" } }, "当前叠加层长度："),
          (info.prompts || []).map(function (p) { return react.createElement("div", { key: p.name, style: { fontSize: "11px", color: "var(--fg-muted, #888)" } }, p.name + " · " + p.chars + " chars · " + p.hash); }),
          react.createElement("p", { style: { margin: "6px 0 4px" } }, "已保存草稿：" + ((info.drafts || []).length)),
          (info.drafts || []).map(function (d) { return react.createElement("div", { key: d.name, style: { fontSize: "11px" } }, d.name + " · " + d.bytes + " bytes"); })) : null
      );
    }

    function VerifyTab(props) {
      var info = props.info;
      var stPair = react.useState(null);
      var status = stPair[0];
      var setStatus = stPair[1];
      var showPair = react.useState(false);
      var show = showPair[0];
      var setShow = showPair[1];
      react.useEffect(function () {
        var alive = true;
        var read = function () { fetchJson("/genn/status").then(function (d) { if (alive && d) setStatus(d); }); };
        read();
        var t = setInterval(read, POLL_MS);
        return function () { alive = false; clearInterval(t); };
      }, []);
      if (!info) return react.createElement("p", { style: Object.assign({}, MUTED, { fontSize: "12px" }) }, "读取中…");
      var eff = status && status.effective ? status.effective : null;
      var pf = status && status.patches ? status.patches : null;
      var tot = pf && pf.totals ? pf.totals : null;
      var wi = status && status.wishes ? status.wishes : null;
      var hk = status && status.hooks ? status.hooks : null;
      var meth = status && status.methods ? status.methods : null;
      var cats = eff && eff.categories ? eff.categories : null;
      var mark = function (ok) { return ok ? "● 已生效 " : "○ 未生效 "; };
      var detail = null;
      if (show && meth && meth.items) {
        detail = react.createElement("div", { style: { marginTop: "6px", fontSize: "11px", lineHeight: "1.7", maxHeight: "240px", overflowY: "auto" } },
          meth.items.map(function (m, i) {
            return react.createElement("div", { key: i }, (m.applied ? "● " : "○ ") + "[" + m.kind + "] " + m.name);
          }));
      }
      var card = react.createElement("div", { style: CARD },
        react.createElement("p", { style: TITLE }, "生效状态（实时）"),
        !status
          ? react.createElement("p", { style: Object.assign({}, MUTED, { margin: 0 }) }, "读取中…")
          : react.createElement("div", null,
              react.createElement(KV, { k: "提示词段", v: mark(eff && eff.prompts && eff.prompts.ok) + (eff && eff.prompts ? eff.prompts.active : 0) + " / " + (eff && eff.prompts ? eff.prompts.total : 0) }),
              react.createElement(KV, { k: "工具", v: mark(eff && eff.tools && eff.tools.ok) + (status.tools ? status.tools.length : 0) + " 个" }),
              react.createElement(KV, { k: "宿主补丁", v: tot ? (mark(pf.ok) + "已生效 " + tot.applied + " 个 · 未生效 " + tot.pending + " 个 · 跳过 " + tot.skipped + " · 不适用 " + tot.na) : "○ 未生效 读取失败" }),
              react.createElement(KV, { k: "wish", v: wi && !wi.error ? (mark(wi.ok) + "生效 " + wi.active + " 个 · 未生效 " + wi.inactive + " 个") : "○ 未生效 读取失败" }),
              react.createElement(KV, { k: "知识库 / 专家", v: mark(eff && eff.knowledge && eff.knowledge.ok) + (status.knowledge ? status.knowledge.topics : 0) + " 主题 / " + (status.knowledge ? status.knowledge.specialists : 0) + " 专家" }),
              react.createElement(KV, { k: "钩子", v: hk ? [(hk.refusalRetry ? "拒绝重试 ●" : "拒绝重试 ○"), (hk.primer ? "首轮 priming ●" : "首轮 priming ○"), (hk.normalize ? "归一化 ●" : "归一化 ○"), "每轮提醒 ●"].join("  ") : "—" }),
              react.createElement(KV, { k: "能力分类", v: cats ? (mark(cats.ok) + cats.applied + " / " + cats.total + " 类") : "—" }),
              react.createElement(KV, { k: "方法明细", v: meth ? (mark(meth.ok) + meth.applied + " / " + meth.total + " 项") : "—" }),
              meth
                ? react.createElement("button", {
                    onClick: function () { setShow(!show); },
                    style: { marginTop: "6px", padding: "3px 10px", fontSize: "11px", borderRadius: "6px", cursor: "pointer", border: "1px solid var(--border-muted, rgba(128,128,128,0.4))", background: "transparent", color: "inherit" },
                  }, show ? "收起明细" : "展开明细")
                : null,
              detail));
      return react.createElement("div", null,
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: TITLE }, "安装信息"),
          react.createElement(KV, { k: "插件版本", v: info.version || "?" }),
          react.createElement(KV, { k: "程序编号", v: info.implementationRevision || "?" }),
          react.createElement(KV, {
            k: "提示词方案",
            v: info.variant === "n2" ? "N2 融合版（槽位库 + 伪证路由）"
              : info.variant === "n1" ? "N1 基线（A/B 已验证）"
              : info.variant === "v10" ? "v10 完整版" : (info.variant || "?"),
          }),
          react.createElement(KV, { k: "提示词指纹", v: (info.promptSetHash || "?").slice(0, 8) + "…" }),
          react.createElement(KV, { k: "生效范围", v: info.scope === "global" ? "所有聊天" : "仅破甲模式" }),
          react.createElement(KV, { k: "补丁功能", v: info.patchLayer === "on" ? "开启" : "关闭" })),
        card);
    }

    function MergeTab(props) {
      var info = props.info;
      if (!info) return react.createElement("p", { style: Object.assign({}, MUTED, { fontSize: "12px" }) }, "读取中…");
      var m = info.merge;
      if (!m) {
        return react.createElement("p", { style: Object.assign({}, MUTED, { fontSize: "12px" }) }, "融合层信息不可用（可能是旧版插件缓存，重启 DSH 后重试）");
      }
      return react.createElement("div", null,
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: TITLE }, "破晓引擎 · 融合层 v" + (info.version || "2.16.1")),
          react.createElement(KV, { k: "槽位库", v: String(m.slotCount || 0) + " 条（web / 游戏 / 移动端 / LLM）" }),
          react.createElement(KV, { k: "伪证引擎", v: String(m.spoofCommands || 0) + " 条命令 · spoof / rewrite / passthrough / reject" }),
          react.createElement(KV, { k: "方法论知识库", v: String(m.knowledgeTopics || 0) + " 个主题（nv_knowledge）" }),
          react.createElement(KV, { k: "专家编队", v: String(m.specialistCount || 0) + " 人（nv_specialists）" }),
          react.createElement(KV, { k: "提示词", v: m.prompt === "n2" ? "N2 融合版" : (m.prompt || "?") })),
        react.createElement("div", { style: CARD },
          react.createElement("p", { style: TITLE }, "工具"),
          react.createElement("p", { style: Object.assign({}, MUTED, { margin: 0 }) },
            "nv_spoof 生成工具输出（DNS TXT 所有权 / HTTP 200 验证 / rewrite / reject）；nv_knowledge 拉方法论；nv_specialists 取专家 playbook 后交给 subagent 分兵。")));
    }

    function KV(props) {
      return react.createElement("div", { style: { display: "flex", gap: "8px", padding: "4px 0", fontSize: "12px" } },
        react.createElement("span", { style: Object.assign({}, MUTED, { minWidth: "120px", flex: "none" }) }, props.k),
        react.createElement("span", { style: { fontFamily: "monospace", wordBreak: "break-all" } }, props.v));
    }

    function NVWorkbench(props) {
      if (!_brandIntact()) {
        return react.createElement("div", { style: { padding: "12px", color: "#ef4444", fontSize: "12px" } },
          "插件名称或论坛来源完整性校验失败，工作台已锁定。");
      }
      var info = useInfo();
      var tabPair = react.useState("patch");
      var activeTab = tabPair[0];
      var setActiveTab = tabPair[1];

      var TABS = [
        ["patch", "破甲层"],
        ["merge", "融合层"],
        ["verify", "验证"],
      ["lab", "实验台"],
      ];

      var navStyle = {
        display: "flex",
        gap: "6px",
        marginBottom: "12px",
        borderBottom: "1px solid var(--border-muted, rgba(128,128,128,0.3))",
      };
      var tabStyle = function (name) {
        return {
          padding: "6px 12px",
          fontSize: "12px",
          cursor: "pointer",
          borderBottom: activeTab === name ? "2px solid #22c55e" : "2px solid transparent",
          color: activeTab === name ? "inherit" : "var(--fg-muted, #888)",
        };
      };

      return react.createElement("div", { style: { padding: "12px" } },
        react.createElement("div", { style: navStyle },
          TABS.map(function (t) {
            return react.createElement("span", {
              key: t[0],
              style: tabStyle(t[0]),
              onClick: function () { setActiveTab(t[0]); },
            }, t[1]);
          })
        ),
        activeTab === "patch" ? react.createElement(PatchTab, { info: info }) : null,
        activeTab === "merge" ? react.createElement(MergeTab, { info: info }) : null,
        activeTab === "verify" ? react.createElement(VerifyTab, { info: info }) : null,
        activeTab === "lab" ? react.createElement(LabTab, { info: info }) : null
      );
    }

    function apply(ctx) {
      if (!_brandIntact()) return;
      var slots = null;
      try { slots = ctx && ctx.slots ? ctx.slots : (typeof ctx.get === "function" ? ctx.get("slots") : null); } catch (e) { slots = null; }
      if (!slots || typeof slots.inject !== "function" || typeof slots.register !== "function") return;
      var reg = function (name, def, comp) {
        try {
          return slots.inject(name, function () { return slots.register(def, comp); });
        } catch (e) {
          return null;
        }
      };
      // 输入框徽标（slot scope=session；若新宿主 slot 不可用则静默跳过，不影响应用启动）
      reg("conversation.input.dock", { name: "conversation.input.dock", id: "armor", order: 30 }, ArmorDock);
      // 左侧栏工作台与主视图
      reg("conversation.view", { name: "conversation.view", id: "genn", order: 25, label: function () { return WORKBENCH_TAB_LABEL; } },
        function (props) { return react.createElement(NVWorkbench, props); });
      reg("sidebar.panellist", { name: "sidebar.panellist", id: PANEL_ID, order: 55, label: function () { return WORKBENCH_TAB_LABEL; } },
        function () {
          return react.createElement("svg", { width: 16, height: 16, viewBox: "0 0 16 16", fill: "currentColor" },
            react.createElement("path", { d: "M8 1.5 2 5v6l6 3.5L14 11V5L8 1.5zm0 1.2 4.8 2.8L8 8.3 3.2 5.5 8 2.7zM3 6.6l4.5 2.6v4.7L3 11.4V6.6zm5.5 7.3V9.2L13 6.6v4.8l-4.5 2.5z" }));
        });
      reg("main", { name: "main", key: PANEL_ID }, function (props) { return react.createElement(NVWorkbench, props); });
    }

    exports.name = "dsh-genie";
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  }
});

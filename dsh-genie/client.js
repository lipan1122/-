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
      padding: "4px 11px",
      borderRadius: "999px",
      border: "1px solid rgba(34, 197, 94, 0.38)",
      background: "rgba(34, 197, 94, 0.09)",
      fontWeight: 600,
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

    var UI_CSS = `
.gn-root {
  --gn-ink: var(--fg, #17211c);
  --gn-muted: var(--fg-muted, #758078);
  --gn-accent: #0f9d6b;
  --gn-accent-strong: #0a7f56;
  --gn-accent-soft: color-mix(in srgb, #10b981 10%, transparent);
  --gn-warn: #b45309;
  --gn-warn-soft: color-mix(in srgb, #f59e0b 12%, transparent);
  --gn-danger: #dc2626;
  --gn-danger-soft: color-mix(in srgb, #ef4444 10%, transparent);
  --gn-line: color-mix(in srgb, currentColor 11%, transparent);
  --gn-line-strong: color-mix(in srgb, currentColor 20%, transparent);
  --gn-surface: color-mix(in srgb, currentColor 2.8%, transparent);
  --gn-surface-2: color-mix(in srgb, currentColor 5.2%, transparent);
  color: inherit;
  font-family: var(--font-sans, "Inter", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif);
  font-size: 13px;
  line-height: 1.55;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 14px 10px 22px;
  box-sizing: border-box;
  -webkit-font-smoothing: antialiased;
}
.gn-root *, .gn-root *::before, .gn-root *::after { box-sizing: border-box; }
.gn-root button, .gn-root input, .gn-root textarea { font-family: inherit; }
.gn-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; margin-bottom: 16px; }
.gn-brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
.gn-logo { width: 38px; height: 38px; border-radius: 11px; background: #17211c; color: #d1fae5; display: inline-flex; align-items: center; justify-content: center; flex: none; box-shadow: 0 2px 6px rgba(15, 157, 107, .18); }
.gn-logo svg { width: 22px; height: 22px; display: block; }
.gn-eyebrow { font-size: 10px; letter-spacing: .16em; font-weight: 700; color: var(--gn-muted); text-transform: uppercase; margin: 0 0 2px; }
.gn-title { font-size: 22px; line-height: 1.25; font-weight: 720; letter-spacing: -.02em; margin: 0; }
.gn-sub { margin: 3px 0 0; color: var(--gn-muted); font-size: 12px; }
.gn-head-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; padding-top: 4px; }
.gn-pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 600; border: 1px solid var(--gn-line); background: var(--gn-surface); color: var(--gn-muted); white-space: nowrap; }
.gn-pill.gn-pill-ok { border-color: color-mix(in srgb, #10b981 32%, transparent); background: var(--gn-accent-soft); color: var(--gn-accent-strong); }
.gn-pill-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; display: inline-block; }
.gn-tabs { display: flex; align-items: center; gap: 2px; border-bottom: 1px solid var(--gn-line); margin-bottom: 16px; padding: 0 2px; overflow-x: auto; scrollbar-width: none; }
.gn-tabs::-webkit-scrollbar { display: none; }
.gn-tab { appearance: none; border: 0; background: transparent; color: var(--gn-muted); padding: 9px 14px 11px; font-size: 13px; font-weight: 550; cursor: pointer; border-radius: 8px 8px 0 0; position: relative; white-space: nowrap; transition: color .16s ease, background .16s ease; }
.gn-tab:hover { color: var(--gn-ink); background: var(--gn-surface); }
.gn-tab:focus-visible { outline: 2px solid var(--gn-accent); outline-offset: -2px; }
.gn-tab.gn-tab-active { color: var(--gn-ink); font-weight: 680; }
.gn-tab.gn-tab-active::after { content: ""; position: absolute; left: 12px; right: 12px; bottom: -1px; height: 3px; border-radius: 3px 3px 0 0; background: var(--gn-accent); }
.gn-stack { display: grid; gap: 14px; }
.gn-hero { position: relative; overflow: hidden; border: 1px solid var(--gn-line); border-radius: 14px; background: var(--gn-surface); padding: 18px 18px 16px; box-shadow: 0 1px 2px rgba(15, 23, 42, .03); }
.gn-hero::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: var(--gn-line-strong); opacity: .8; }
.gn-hero.gn-tone-ok::before { background: #10b981; }
.gn-hero.gn-tone-warn::before { background: #f59e0b; }
.gn-hero.gn-tone-danger::before { background: #ef4444; }
.gn-hero-top { display: flex; align-items: flex-start; gap: 13px; }
.gn-orb { width: 38px; height: 38px; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; flex: none; background: var(--gn-surface-2); color: var(--gn-muted); }
.gn-orb-core { width: 11px; height: 11px; border-radius: 50%; background: currentColor; box-shadow: 0 0 0 5px color-mix(in srgb, currentColor 14%, transparent); display: block; }
.gn-tone-ok .gn-orb { background: var(--gn-accent-soft); color: var(--gn-accent); }
.gn-tone-warn .gn-orb { background: var(--gn-warn-soft); color: var(--gn-warn); }
.gn-tone-danger .gn-orb { background: var(--gn-danger-soft); color: var(--gn-danger); }
.gn-hero-copy { min-width: 0; flex: 1; }
.gn-hero-title-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.gn-hero h2 { font-size: 16px; line-height: 1.35; font-weight: 680; letter-spacing: -.01em; margin: 0; }
.gn-hero-state { margin: 5px 0 0; font-size: 13px; font-weight: 560; color: var(--gn-ink); }
.gn-hero-desc { margin: 6px 0 0; color: var(--gn-muted); font-size: 12px; max-width: 72ch; }
.gn-chip { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 650; background: var(--gn-surface-2); color: var(--gn-muted); white-space: nowrap; }
.gn-chip-ok { background: var(--gn-accent-soft); color: var(--gn-accent-strong); }
.gn-chip-warn { background: var(--gn-warn-soft); color: var(--gn-warn); }
.gn-chip-danger { background: var(--gn-danger-soft); color: var(--gn-danger); }
.gn-meter { height: 8px; display: flex; gap: 2px; border-radius: 99px; overflow: hidden; background: var(--gn-surface-2); margin-top: 14px; }
.gn-meter-seg { height: 100%; border-radius: 2px; min-width: 0; transition: width .25s ease; }
.gn-meter-applied { background: #10b981; }
.gn-meter-pending { background: #f59e0b; }
.gn-meter-skipped { background: color-mix(in srgb, currentColor 28%, transparent); }
.gn-meter-na { background: color-mix(in srgb, currentColor 13%, transparent); }
.gn-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 14px; }
.gn-stat { min-width: 0; padding: 10px 12px; border: 1px solid var(--gn-line); border-radius: 10px; background: color-mix(in srgb, currentColor 1.5%, transparent); }
.gn-stat-value { font-size: 19px; line-height: 1.2; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.gn-stat-label { margin-top: 2px; font-size: 11px; color: var(--gn-muted); display: flex; align-items: center; gap: 5px; }
.gn-stat-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; display: inline-block; }
.gn-stat-ok .gn-stat-dot { background: #10b981; }
.gn-stat-warn .gn-stat-dot { background: #f59e0b; }
.gn-stat-muted .gn-stat-dot { background: var(--gn-muted); opacity: .6; }
.gn-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; margin-top: 15px; padding-top: 14px; border-top: 1px solid var(--gn-line); }
.gn-btn { appearance: none; height: 34px; padding: 0 14px; border-radius: 9px; font-size: 12.5px; font-weight: 620; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; transition: background .16s ease, border-color .16s ease, transform .08s ease, opacity .16s ease; white-space: nowrap; }
.gn-btn:active { transform: translateY(1px); }
.gn-btn:focus-visible { outline: 2px solid var(--gn-accent); outline-offset: 2px; }
.gn-btn:disabled { opacity: .55; cursor: not-allowed; transform: none; }
.gn-btn-primary { border: 1px solid transparent; background: var(--gn-accent); color: #fff; box-shadow: 0 1px 3px rgba(15, 157, 107, .24); }
.gn-btn-primary:hover:not(:disabled) { background: var(--gn-accent-strong); }
.gn-btn-ghost { border: 1px solid var(--gn-line-strong); background: transparent; color: inherit; }
.gn-btn-ghost:hover:not(:disabled) { background: var(--gn-surface-2); }
.gn-btn-sm { height: 29px; padding: 0 10px; font-size: 11.5px; border-radius: 8px; }
.gn-result { margin: 0 0 0 4px; font-size: 12px; line-height: 1.5; flex: 1 1 240px; }
.gn-result-ok { color: var(--gn-accent-strong); }
.gn-result-danger { color: var(--gn-danger); }
.gn-hint { margin: 0 0 0 4px; font-size: 11.5px; color: var(--gn-muted); flex: 1 1 240px; }
.gn-section-k { display: flex; align-items: center; gap: 10px; margin: 2px 0 9px; font-size: 10px; font-weight: 700; letter-spacing: .14em; color: var(--gn-muted); text-transform: uppercase; }
.gn-section-k::after { content: ""; height: 1px; flex: 1; background: var(--gn-line); }
.gn-card { border: 1px solid var(--gn-line); border-radius: 12px; background: var(--gn-surface); padding: 14px 16px; min-width: 0; }
.gn-card-title { margin: 0 0 8px; font-size: 13px; font-weight: 680; letter-spacing: -.005em; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.gn-card-desc { margin: 0 0 10px; color: var(--gn-muted); font-size: 12px; line-height: 1.6; }
.gn-host { border: 1px solid var(--gn-line); border-radius: 12px; background: var(--gn-surface); padding: 13px 15px; }
.gn-host + .gn-host { margin-top: 9px; }
.gn-host-path { margin: 0; font-family: ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace; font-size: 11px; line-height: 1.55; color: var(--gn-muted); word-break: break-all; }
.gn-host-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 7px; }
.gn-host-label { font-size: 11px; font-weight: 700; letter-spacing: .1em; color: var(--gn-muted); text-transform: uppercase; }
.gn-grid-2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: start; }
.gn-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.gn-note { display: flex; align-items: flex-start; gap: 10px; padding: 11px 13px; border-radius: 11px; border: 1px solid var(--gn-line); background: var(--gn-surface); font-size: 12px; line-height: 1.6; }
.gn-note-icon { flex: none; width: 18px; height: 18px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 800; margin-top: 1px; }
.gn-note-warn { border-color: color-mix(in srgb, #f59e0b 30%, transparent); background: var(--gn-warn-soft); }
.gn-note-warn .gn-note-icon { background: color-mix(in srgb, #f59e0b 22%, transparent); color: var(--gn-warn); }
.gn-note-danger { border-color: color-mix(in srgb, #ef4444 30%, transparent); background: var(--gn-danger-soft); }
.gn-note-danger .gn-note-icon { background: color-mix(in srgb, #ef4444 18%, transparent); color: var(--gn-danger); }
.gn-note-info .gn-note-icon { background: var(--gn-surface-2); color: var(--gn-muted); }
.gn-note p { margin: 0; }
.gn-kv { display: grid; grid-template-columns: minmax(104px, 132px) minmax(0, 1fr); gap: 12px; align-items: start; padding: 8px 0; border-bottom: 1px dashed var(--gn-line); font-size: 12px; }
.gn-kv:last-child { border-bottom: 0; padding-bottom: 0; }
.gn-kv:first-of-type { padding-top: 2px; }
.gn-kv-key { color: var(--gn-muted); font-size: 11.5px; }
.gn-kv-val { color: var(--gn-ink); font-family: ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace; font-size: 11.5px; line-height: 1.6; word-break: break-word; font-variant-numeric: tabular-nums; }
.gn-kpi { padding: 11px 12px; border-radius: 10px; border: 1px solid var(--gn-line); background: color-mix(in srgb, currentColor 1.5%, transparent); min-width: 0; }
.gn-kpi-value { font-size: 16px; font-weight: 700; letter-spacing: -.01em; line-height: 1.3; font-variant-numeric: tabular-nums; }
.gn-kpi-label { margin-top: 2px; color: var(--gn-muted); font-size: 11px; }
.gn-method-list { margin-top: 10px; border-top: 1px dashed var(--gn-line); padding-top: 8px; max-height: 240px; overflow: auto; }
.gn-method-row { display: flex; align-items: baseline; gap: 7px; padding: 3px 0; font-size: 11px; line-height: 1.55; font-family: ui-monospace, "SFMono-Regular", Consolas, monospace; }
.gn-method-dot { width: 6px; height: 6px; border-radius: 50%; flex: none; background: var(--gn-line-strong); display: inline-block; }
.gn-method-row.gn-on .gn-method-dot { background: #10b981; }
.gn-method-kind { color: var(--gn-muted); flex: none; }
.gn-form-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.gn-input, .gn-textarea { border: 1px solid var(--gn-line-strong); border-radius: 8px; background: color-mix(in srgb, currentColor 1.5%, transparent); color: inherit; padding: 7px 9px; font-size: 12px; outline: none; transition: border-color .16s ease, box-shadow .16s ease; }
.gn-input:focus, .gn-textarea:focus { border-color: var(--gn-accent); box-shadow: 0 0 0 3px var(--gn-accent-soft); }
.gn-input { height: 32px; }
.gn-input-grow { flex: 1 1 180px; min-width: 0; }
.gn-textarea { width: 100%; resize: vertical; line-height: 1.6; margin-top: 9px; min-height: 120px; font-family: ui-monospace, "SFMono-Regular", Consolas, monospace; }
.gn-prompt-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 7px; margin-top: 10px; }
.gn-prompt-item { border: 1px solid var(--gn-line); border-radius: 8px; padding: 7px 9px; background: color-mix(in srgb, currentColor 1.5%, transparent); min-width: 0; }
.gn-prompt-name { font-size: 11px; font-weight: 620; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gn-prompt-meta { margin-top: 2px; font-size: 10px; color: var(--gn-muted); font-family: ui-monospace, Consolas, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gn-draft-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 0; border-bottom: 1px dashed var(--gn-line); font-size: 12px; }
.gn-draft-row:last-child { border-bottom: 0; }
.gn-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--gn-line); color: var(--gn-muted); font-size: 11px; }
.gn-foot-brand { display: flex; align-items: center; gap: 8px; }
.gn-foot-links { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.gn-link { color: var(--gn-accent-strong); text-decoration: none; font-weight: 600; }
.gn-link:hover { text-decoration: underline; text-underline-offset: 2px; }
.gn-lock { margin: 16px; padding: 14px; border-radius: 10px; border: 1px solid color-mix(in srgb, #ef4444 30%, transparent); background: var(--gn-danger-soft); color: var(--gn-danger); font-size: 12px; }
.gn-empty { color: var(--gn-muted); font-size: 12px; padding: 4px 0; }
.gn-about-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.gn-about-brand { display: flex; align-items: center; gap: 9px; font-size: 12px; color: var(--gn-muted); }
.gn-about-mark { width: 24px; height: 24px; border-radius: 7px; background: #17211c; color: #d1fae5; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; flex: none; }
@media (max-width: 760px) {
  .gn-root { padding: 12px 8px 20px; }
  .gn-head { gap: 10px; }
  .gn-title { font-size: 19px; }
  .gn-sub { display: none; }
  .gn-grid-2 { grid-template-columns: 1fr; }
  .gn-grid-3 { grid-template-columns: 1fr 1fr; }
  .gn-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gn-hero { padding: 15px 14px 14px; }
  .gn-card { padding: 12px; }
  .gn-kv { grid-template-columns: 92px minmax(0, 1fr); gap: 8px; }
}

/* v3.6.2 — dark operations console: high-contrast graphite + emerald, distinct from previous light cards */
.gn-root {
  --gn-ink: #f1f6f2;
  --gn-muted: #8b9d92;
  --gn-accent: #22c58b;
  --gn-accent-strong: #7ef0c1;
  --gn-accent-soft: rgba(34, 197, 139, .13);
  --gn-warn: #f2b354;
  --gn-warn-soft: rgba(242, 179, 84, .12);
  --gn-danger: #ff7b72;
  --gn-danger-soft: rgba(255, 123, 114, .12);
  --gn-line: rgba(255, 255, 255, .09);
  --gn-line-strong: rgba(255, 255, 255, .18);
  --gn-surface: rgba(255, 255, 255, .035);
  --gn-surface-2: rgba(255, 255, 255, .07);
  color: #f1f6f2;
  background-color: #0c1310;
  background-image: radial-gradient(1100px 420px at 100% -15%, rgba(34, 197, 139, .17), transparent 65%), linear-gradient(180deg, rgba(255, 255, 255, .035), transparent 180px);
  border-radius: 0;
  padding: 18px 14px 22px;
  box-shadow: 0 12px 36px rgba(0, 0, 0, .16);
}
.gn-head { margin-bottom: 16px; }
.gn-eyebrow { color: #6fb194; }
.gn-title { color: #f6fbf7; font-size: 25px; letter-spacing: -.03em; }
.gn-sub { color: #8b9d92; }
.gn-logo { width: 42px; height: 42px; border-radius: 12px; background: linear-gradient(145deg, #1c3b2c, #13231b); color: #a7f3d0; border: 1px solid rgba(255, 255, 255, .08); box-shadow: 0 6px 18px rgba(0, 0, 0, .25); }
.gn-logo svg { width: 24px; height: 24px; }
.gn-pill { background: rgba(255, 255, 255, .045); border-color: rgba(255, 255, 255, .1); color: #a9b8ae; }
.gn-pill.gn-pill-ok { color: #7ef0c1; border-color: rgba(52, 211, 153, .28); background: rgba(52, 211, 153, .1); }
.gn-tabs { background: rgba(255, 255, 255, .035); border: 1px solid rgba(255, 255, 255, .08); border-radius: 12px; padding: 4px; gap: 4px; margin-bottom: 16px; }
.gn-tab { padding: 8px 16px; border-radius: 9px; color: #8b9d92; }
.gn-tab:hover { background: rgba(255, 255, 255, .05); color: #e6f1ea; }
.gn-tab.gn-tab-active { background: rgba(52, 211, 153, .13); color: #d9fbe9; box-shadow: inset 0 0 0 1px rgba(52, 211, 153, .16); }
.gn-tab.gn-tab-active::after { display: none; }
.gn-hero { background: linear-gradient(145deg, rgba(255, 255, 255, .055), rgba(255, 255, 255, .022)); border-color: rgba(255, 255, 255, .09); border-radius: 16px; padding: 20px 20px 18px; box-shadow: inset 0 1px 0 rgba(255, 255, 255, .04), 0 8px 24px rgba(0, 0, 0, .12); }
.gn-hero::before { width: 4px; opacity: 1; }
.gn-orb { width: 44px; height: 44px; border-radius: 13px; }
.gn-orb-core { width: 12px; height: 12px; box-shadow: 0 0 0 6px color-mix(in srgb, currentColor 15%, transparent); }
.gn-tone-ok .gn-orb { color: #34d399; background: rgba(52, 211, 153, .12); }
.gn-tone-warn .gn-orb { color: #f2b354; background: rgba(242, 179, 84, .12); }
.gn-hero h2 { color: #f6fbf7; font-size: 18px; }
.gn-hero-state { color: #e8f5ed; font-size: 14px; }
.gn-hero-desc { color: #8b9d92; max-width: none; }
.gn-hero-title-row { align-items: flex-start; }
.gn-chip { background: rgba(255, 255, 255, .07); color: #b7c6bc; }
.gn-chip-ok { background: rgba(52, 211, 153, .13); color: #7ef0c1; }
.gn-chip-warn { background: rgba(242, 179, 84, .12); color: #f2b354; }
.gn-chip-danger { background: rgba(255, 123, 114, .12); color: #ff7b72; }
.gn-meter { height: 10px; background: rgba(255, 255, 255, .06); }
.gn-stats { gap: 12px; margin-top: 16px; }
.gn-stat { background: rgba(255, 255, 255, .035); border-color: rgba(255, 255, 255, .075); border-radius: 12px; padding: 12px 14px; }
.gn-stat-value { color: #f3faf6; font-size: 22px; }
.gn-stat-label { color: #8b9d92; }
.gn-actions { border-top-color: rgba(255, 255, 255, .09); margin-top: 17px; padding-top: 15px; }
.gn-btn-primary { background: #18b77c; color: #04120c; font-weight: 700; box-shadow: 0 2px 10px rgba(24, 183, 124, .25); }
.gn-btn-primary:hover:not(:disabled) { background: #27cf93; }
.gn-btn-ghost { color: #dce8e0; border-color: rgba(255, 255, 255, .16); }
.gn-btn-ghost:hover:not(:disabled) { background: rgba(255, 255, 255, .06); }
.gn-result-ok { color: #7ef0c1; }
.gn-result-danger { color: #ff7b72; }
.gn-hint { color: #8b9d92; }
.gn-section-k { color: #7d9a8a; }
.gn-section-k::after { background: rgba(255, 255, 255, .08); }
.gn-card { background: rgba(255, 255, 255, .035); border-color: rgba(255, 255, 255, .08); border-radius: 14px; padding: 16px 18px; }
.gn-card-title { color: #eef7f1; font-size: 13.5px; }
.gn-card-desc { color: #8b9d92; }
.gn-host { background: rgba(255, 255, 255, .03); border-color: rgba(255, 255, 255, .08); border-radius: 14px; padding: 14px 16px; }
.gn-host + .gn-host { margin-top: 10px; }
.gn-host-head { margin-bottom: 8px; }
.gn-host-label { color: #7d9a8a; }
.gn-host-path { color: #8fa899; }
.gn-kv { border-bottom-color: rgba(255, 255, 255, .075); }
.gn-kv-key { color: #8b9d92; }
.gn-kv-val { color: #e8f1eb; }
.gn-kpi { background: rgba(255, 255, 255, .035); border-color: rgba(255, 255, 255, .08); border-radius: 12px; padding: 13px 14px; }
.gn-kpi-value { color: #f2faf5; font-size: 18px; }
.gn-kpi-label { color: #8b9d92; }
.gn-merge-lead { padding: 20px; }
.gn-merge-lead-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex-wrap: wrap; margin-bottom: 16px; }
.gn-merge-lead-title { font-size: 17px; font-weight: 680; letter-spacing: -.01em; margin: 0; color: #f6fbf7; }
.gn-merge-lead-desc { margin: 5px 0 0; color: #8b9d92; font-size: 12px; max-width: 68ch; }
.gn-merge-grid { display: grid; grid-template-columns: 1.25fr 1fr 1fr; gap: 10px; }
.gn-merge-grid .gn-kpi-lead { grid-column: span 2; }
.gn-kpi-lead .gn-kpi-value { font-size: 26px; letter-spacing: -.03em; color: #9af5cc; }
.gn-note { background: rgba(255, 255, 255, .035); border-color: rgba(255, 255, 255, .09); }
.gn-note-warn { border-color: rgba(242, 179, 84, .27); background: rgba(242, 179, 84, .09); }
.gn-note-warn .gn-note-icon { background: rgba(242, 179, 84, .18); color: #f2b354; }
.gn-note-danger { border-color: rgba(255, 123, 114, .27); background: rgba(255, 123, 114, .09); }
.gn-note-danger .gn-note-icon { background: rgba(255, 123, 114, .18); color: #ff7b72; }
.gn-note-info .gn-note-icon { background: rgba(255, 255, 255, .08); color: #b7c6bc; }
.gn-method-row { color: #c8d8cd; }
.gn-method-kind { color: #7d9a8a; }
.gn-input, .gn-textarea { background: rgba(0, 0, 0, .25); border-color: rgba(255, 255, 255, .14); color: #f1f6f2; }
.gn-input::placeholder, .gn-textarea::placeholder { color: #6f8176; }
.gn-input:focus, .gn-textarea:focus { border-color: #34d399; box-shadow: 0 0 0 3px rgba(52, 211, 153, .14); }
.gn-prompt-item { background: rgba(255, 255, 255, .035); border-color: rgba(255, 255, 255, .08); }
.gn-prompt-meta { color: #8b9d92; }
.gn-draft-row { border-bottom-color: rgba(255, 255, 255, .075); }
.gn-foot { border-top-color: rgba(255, 255, 255, .08); color: #7f9588; }
.gn-link { color: #7ef0c1; }
.gn-about-mark { background: #173326; color: #a7f3d0; }
.gn-about-brand { color: #9fb5a7; }
.gn-empty { color: #8b9d92; }
.gn-lock { background: rgba(255, 123, 114, .1); border-color: rgba(255, 123, 114, .25); color: #ff9d96; }
@media (max-width: 760px) {
  .gn-root { padding: 12px 8px 20px; border-radius: 0; }
  .gn-merge-grid { grid-template-columns: 1fr 1fr; }
  .gn-merge-grid .gn-kpi-lead { grid-column: span 2; }
}
`;
    var UI_CSS_ID = "dsh-genie-ui-css";
    function ensureUiCss() {
      try {
        if (typeof document === "undefined" || !document.head) return;
        if (document.getElementById(UI_CSS_ID)) return;
        var el = document.createElement("style");
        el.id = UI_CSS_ID;
        el.textContent = UI_CSS;
        document.head.appendChild(el);
      } catch (e) { /* style injection is non-fatal */ }
    }

    var MUTED = { color: "var(--fg-muted, #888)" };

    function KV(props) {
      return react.createElement("div", { className: "gn-kv" },
        react.createElement("span", { className: "gn-kv-key" }, props.k),
        react.createElement("span", { className: "gn-kv-val" }, props.v));
    }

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
        return react.createElement("div", { className: "gn-card gn-empty" }, "正在读取破甲层状态…");
      }

      var on = st.gen4Patch === "on";
      var hosts = st.hosts || [];
      var totals = hosts.reduce(function (acc, h) {
        acc.applied += Number(h.applied || 0);
        acc.pending += Number(h.pending || 0);
        acc.skipped += Number(h.skipped || 0);
        acc.na += Number(h.na || 0);
        return acc;
      }, { applied: 0, pending: 0, skipped: 0, na: 0 });
      var hostsOk = hosts.length > 0 && hosts.every(function (h) { return !h.error && (h.pending || 0) === 0; });
      var pendingAny = hosts.some(function (h) { return !h.error && (h.pending || 0) > 0; });
      var tone = !on ? "" : st.sealedDesktop ? "gn-tone-warn" : hostsOk ? "gn-tone-ok" : pendingAny ? "gn-tone-warn" : "";
      var stateText = !on
        ? "破晓宿主装载层已关闭（GEN4_PATCH=0）"
        : st.sealedDesktop
          ? "宿主尚未切换至解包目录"
          : hostsOk
            ? "宿主补丁已全部生效"
            : pendingAny
              ? "有待应用的宿主补丁"
              : "破晓宿主装载层已就绪";
      var chipText = !on ? "已关闭" : st.sealedDesktop ? "待解包" : hostsOk ? "已生效" : pendingAny ? "待应用" : "已就绪";
      var chipClass = !on ? "gn-chip" : hostsOk ? "gn-chip gn-chip-ok" : "gn-chip gn-chip-warn";
      var totalAll = totals.applied + totals.pending + totals.skipped + totals.na;
      var pct = function (n) { return totalAll > 0 ? Math.max(0, Math.min(100, (n / totalAll) * 100)) : 0; };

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
          className: "gn-btn " + (primary ? "gn-btn-primary" : "gn-btn-ghost"),
          disabled: busy,
          onClick: function () { run(action); },
        }, label);
      };

      return react.createElement("div", { className: "gn-stack" },
        st.error
          ? react.createElement("div", { className: "gn-note gn-note-danger" },
              react.createElement("span", { className: "gn-note-icon" }, "!"),
              react.createElement("p", null, "破甲层出错：", st.error))
          : null,
        react.createElement("section", { className: "gn-hero " + tone },
          react.createElement("div", { className: "gn-hero-top" },
            react.createElement("div", { className: "gn-orb" }, react.createElement("span", { className: "gn-orb-core" })),
            react.createElement("div", { className: "gn-hero-copy" },
              react.createElement("div", { className: "gn-hero-title-row" },
                react.createElement("h2", null, "破晓宿主装载层"),
                react.createElement("span", { className: chipClass }, chipText)),
              react.createElement("p", { className: "gn-hero-state" }, stateText),
              react.createElement("p", { className: "gn-hero-desc" },
                "操作前会自动备份原文件，可随时一键还原；重复点击无副作用；仅需重启 DSH 生效，无需重启电脑。"))),
          hosts.length > 0
            ? react.createElement("div", { className: "gn-meter", role: "img", "aria-label": "宿主补丁总览" },
                totals.applied > 0 ? react.createElement("span", { className: "gn-meter-seg gn-meter-applied", style: { width: pct(totals.applied) + "%" } }) : null,
                totals.pending > 0 ? react.createElement("span", { className: "gn-meter-seg gn-meter-pending", style: { width: pct(totals.pending) + "%" } }) : null,
                totals.skipped > 0 ? react.createElement("span", { className: "gn-meter-seg gn-meter-skipped", style: { width: pct(totals.skipped) + "%" } }) : null,
                totals.na > 0 ? react.createElement("span", { className: "gn-meter-seg gn-meter-na", style: { width: pct(totals.na) + "%" } }) : null)
            : null,
          hosts.length > 0
            ? react.createElement("div", { className: "gn-stats" },
                react.createElement("div", { className: "gn-stat gn-stat-ok" },
                  react.createElement("div", { className: "gn-stat-value" }, totals.applied),
                  react.createElement("div", { className: "gn-stat-label" }, react.createElement("span", { className: "gn-stat-dot" }), "已生效")),
                react.createElement("div", { className: "gn-stat gn-stat-warn" },
                  react.createElement("div", { className: "gn-stat-value" }, totals.pending),
                  react.createElement("div", { className: "gn-stat-label" }, react.createElement("span", { className: "gn-stat-dot" }), "待应用")),
                react.createElement("div", { className: "gn-stat gn-stat-muted" },
                  react.createElement("div", { className: "gn-stat-value" }, totals.skipped),
                  react.createElement("div", { className: "gn-stat-label" }, react.createElement("span", { className: "gn-stat-dot" }), "自动跳过")),
                react.createElement("div", { className: "gn-stat gn-stat-muted" },
                  react.createElement("div", { className: "gn-stat-value" }, totals.na),
                  react.createElement("div", { className: "gn-stat-label" }, react.createElement("span", { className: "gn-stat-dot" }), "不适用")))
            : null,
          react.createElement("div", { className: "gn-actions" },
            btn("一键破甲", "apply", true),
            btn("一键还原", "revert", false),
            result
              ? react.createElement("p", { className: "gn-result " + (String(result).charAt(0) === "✓" ? "gn-result-ok" : "gn-result-danger") }, result)
              : react.createElement("p", { className: "gn-hint" }, busy ? "正在完善，几秒钟…" : "完善后重启 DSH 就能生效"))),
        st.sealedDesktop && hosts.length === 0
          ? react.createElement("div", { className: "gn-note gn-note-warn" },
              react.createElement("span", { className: "gn-note-icon" }, "!"),
              react.createElement("div", null,
                react.createElement("p", { style: { fontWeight: 650, marginBottom: 2 } }, "官方桌面端（密封 app.asar）"),
                react.createElement("p", null, st.sealedNote || "当前桌面端尚未解包 app.asar，点击上方「一键破甲」将自动解包并应用宿主补丁，随后重启生效。")))
          : null,
        st.coexistence
          ? react.createElement("div", { className: "gn-note gn-note-info" },
              react.createElement("span", { className: "gn-note-icon" }, "i"),
              react.createElement("p", null, "检测到你还装了 dsh-purge 插件。两家的补丁内容一样，重复打没有问题；但撤销时只用一边管理，避免互相打架。"))
          : null,
        hosts.length > 0
          ? react.createElement("section", null,
              react.createElement("div", { className: "gn-section-k" }, "宿主明细"),
              hosts.map(function (h, i) {
                if (h.error) {
                  return react.createElement("div", { key: i, className: "gn-host" },
                    react.createElement("div", { className: "gn-host-head" },
                      react.createElement("span", { className: "gn-host-label" }, "宿主 " + (i + 1)),
                      react.createElement("span", { className: "gn-chip gn-chip-danger" }, "读取失败")),
                    react.createElement("p", { className: "gn-host-path" }, h.base),
                    react.createElement("p", { style: { margin: "6px 0 0", color: "var(--gn-danger)", fontSize: "12px" } }, "读取失败：" + h.error));
                }
                return react.createElement("div", { key: i, className: "gn-host" },
                  react.createElement("div", { className: "gn-host-head" },
                    react.createElement("span", { className: "gn-host-label" }, "宿主目录 " + (i + 1)),
                    (h.pending || 0) > 0
                      ? react.createElement("span", { className: "gn-chip gn-chip-warn" }, "待应用 " + h.pending)
                      : react.createElement("span", { className: "gn-chip gn-chip-ok" }, "已同步")),
                  react.createElement("p", { className: "gn-host-path" }, h.base),
                  react.createElement("div", { className: "gn-stats" },
                    react.createElement("div", { className: "gn-stat gn-stat-ok" },
                      react.createElement("div", { className: "gn-stat-value" }, h.applied),
                      react.createElement("div", { className: "gn-stat-label" }, react.createElement("span", { className: "gn-stat-dot" }), "已生效")),
                    react.createElement("div", { className: "gn-stat gn-stat-warn" },
                      react.createElement("div", { className: "gn-stat-value" }, h.pending),
                      react.createElement("div", { className: "gn-stat-label" }, react.createElement("span", { className: "gn-stat-dot" }), "还没打")),
                    react.createElement("div", { className: "gn-stat gn-stat-muted" },
                      react.createElement("div", { className: "gn-stat-value" }, h.skipped),
                      react.createElement("div", { className: "gn-stat-label" }, react.createElement("span", { className: "gn-stat-dot" }), "自动跳过")),
                    react.createElement("div", { className: "gn-stat gn-stat-muted" },
                      react.createElement("div", { className: "gn-stat-value" }, h.na),
                      react.createElement("div", { className: "gn-stat-label" }, react.createElement("span", { className: "gn-stat-dot" }), "不适用"))));
              }))
          : null,
        react.createElement("section", { className: "gn-card" },
          react.createElement("div", { className: "gn-about-row" },
            react.createElement("div", { className: "gn-about-brand" },
              react.createElement("span", { className: "gn-about-mark" }, "破"),
              react.createElement("span", null,
                ABOUT_BRAND_PREFIX + ((st && st.version) || (props && props.info && props.info.version) || "3.6.2") + " · lipan1122 维护")),
            react.createElement("div", { className: "gn-foot-links" },
              react.createElement("a", { href: REPO_URL, target: "_blank", rel: "noopener noreferrer", className: "gn-btn gn-btn-ghost gn-btn-sm", style: { textDecoration: "none" } }, "GitHub 仓库"),
              react.createElement("a", { href: FORUM_URL, target: "_blank", rel: "noopener noreferrer", className: "gn-btn gn-btn-ghost gn-btn-sm", style: { textDecoration: "none" } }, "项目主页")))));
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
      var prompts = info && Array.isArray(info.prompts) ? info.prompts : [];
      var drafts = info && Array.isArray(info.drafts) ? info.drafts : [];
      return react.createElement("div", { className: "gn-stack" },
        react.createElement("section", { className: "gn-card" },
          react.createElement("div", { className: "gn-hero-title-row" },
            react.createElement("h2", { style: { fontSize: "15px", fontWeight: 680, margin: 0 } }, "提示词实验台"),
            react.createElement("span", { className: "gn-chip" }, "本地草稿 · 不自动注入")),
          react.createElement("p", { className: "gn-card-desc", style: { marginTop: 5 } }, "保存草稿到 $DSH_HOME/genie/lab/<name>.md；用于 A/B 记录，不自动注入。"),
          react.createElement("div", { className: "gn-form-row" },
            react.createElement("input", { className: "gn-input gn-input-grow", value: name, onChange: function (e) { setName(e.target.value); }, placeholder: "草稿名 a-z0-9_-", "aria-label": "草稿名" }),
            react.createElement("button", { className: "gn-btn gn-btn-primary", onClick: save }, "保存草稿"),
            react.createElement("button", { className: "gn-btn gn-btn-ghost", onClick: load }, "刷新")),
          react.createElement("textarea", { className: "gn-textarea", value: text, onChange: function (e) { setText(e.target.value); }, rows: 7, placeholder: "输入提示词草稿或粘贴片段…", "aria-label": "提示词草稿" }),
          msg ? react.createElement("p", { style: { margin: "8px 0 0", fontSize: "12px", color: "var(--gn-muted)" } }, msg) : null),
        info
          ? react.createElement("div", { className: "gn-grid-2" },
              react.createElement("section", { className: "gn-card" },
                react.createElement("div", { className: "gn-card-title" }, "当前叠加层", react.createElement("span", { className: "gn-chip" }, prompts.length + " 段")),
                prompts.length > 0
                  ? react.createElement("div", { className: "gn-prompt-grid" },
                      prompts.map(function (p) {
                        return react.createElement("div", { key: p.name, className: "gn-prompt-item" },
                          react.createElement("div", { className: "gn-prompt-name", title: p.name }, p.name),
                          react.createElement("div", { className: "gn-prompt-meta" }, p.chars + " chars · " + p.hash));
                      }))
                  : react.createElement("p", { className: "gn-empty" }, "暂无叠加层信息"))
              ,
              react.createElement("section", { className: "gn-card" },
                react.createElement("div", { className: "gn-card-title" }, "已保存草稿", react.createElement("span", { className: "gn-chip" }, drafts.length + " 个")),
                drafts.length > 0
                  ? drafts.map(function (d) {
                      return react.createElement("div", { key: d.name, className: "gn-draft-row" },
                        react.createElement("span", { style: { fontFamily: "ui-monospace, Consolas, monospace" } }, d.name),
                        react.createElement("span", { className: "gn-chip" }, d.bytes + " bytes"));
                    })
                  : react.createElement("p", { className: "gn-empty" }, "还没有保存草稿。输入名称与正文后点击「保存草稿」。")))
          : react.createElement("div", { className: "gn-card gn-empty" }, "读取实验台信息…"));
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
      if (!info) return react.createElement("div", { className: "gn-card gn-empty" }, "读取中…");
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
        detail = react.createElement("div", { className: "gn-method-list" },
          meth.items.map(function (m, i) {
            return react.createElement("div", { key: i, className: "gn-method-row " + (m.applied ? "gn-on" : "") },
              react.createElement("span", { className: "gn-method-dot" }),
              react.createElement("span", { className: "gn-method-kind" }, "[" + m.kind + "]"),
              react.createElement("span", null, m.name));
          }));
      }
      var kpi = function (label, value, ok) {
        return react.createElement("div", { className: "gn-kpi" },
          react.createElement("div", { className: "gn-kpi-value" }, value),
          react.createElement("div", { className: "gn-kpi-label" }, label));
      };
      var statusCard = react.createElement("section", { className: "gn-card" },
        react.createElement("div", { className: "gn-card-title" }, "生效状态（实时）",
          status ? react.createElement("span", { className: "gn-chip gn-chip-ok" }, "LIVE") : null),
        !status
          ? react.createElement("p", { className: "gn-empty" }, "读取中…")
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
                    className: "gn-btn gn-btn-ghost gn-btn-sm",
                    style: { marginTop: "8px" },
                    onClick: function () { setShow(!show); },
                  }, show ? "收起明细" : "展开明细")
                : null,
              detail));
      var installCard = react.createElement("section", { className: "gn-card" },
        react.createElement("div", { className: "gn-card-title" }, "安装信息"),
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
        react.createElement(KV, { k: "补丁功能", v: info.patchLayer === "on" ? "开启" : "关闭" }));
      return react.createElement("div", { className: "gn-stack" },
        react.createElement("div", { className: "gn-grid-2" },
          kpi("提示词段", eff && eff.prompts ? ((eff.prompts.active || 0) + " / " + (eff.prompts.total || 0)) : "—"),
          kpi("原生工具", status && status.tools ? (status.tools.length + " 个") : "—"),
          kpi("知识库 / 专家", status && status.knowledge ? ((status.knowledge.topics || 0) + " 主题") : "—", true),
          kpi("宿主补丁", tot ? ((tot.applied || 0) + " 已生效") : "—", true)),
        react.createElement("div", { className: "gn-grid-2" }, statusCard, installCard));
    }

    function MergeTab(props) {
      var info = props.info;
      if (!info) return react.createElement("div", { className: "gn-card gn-empty" }, "读取中…");
      var m = info.merge;
      if (!m) {
        return react.createElement("div", { className: "gn-note gn-note-warn" },
          react.createElement("span", { className: "gn-note-icon" }, "!"),
          react.createElement("p", null, "融合层信息不可用（可能是旧版插件缓存，重启 DSH 后重试）"));
      }
      var tiles = [
        ["槽位库", String(m.slotCount || 0) + " 条", "web / 游戏 / 移动端 / LLM", true],
        ["伪证引擎", String(m.spoofCommands || 0) + " 条命令", "spoof / rewrite / passthrough / reject", false],
        ["方法论知识库", String(m.knowledgeTopics || 0) + " 个主题", "nv_knowledge", false],
        ["专家编队", String(m.specialistCount || 0) + " 位专家", "nv_specialists", false],
        ["提示词", m.prompt === "n2" ? "N2 融合版" : (m.prompt || "?"), "当前注入方案", false]
      ];
      return react.createElement("div", { className: "gn-stack" },
        react.createElement("section", { className: "gn-card gn-merge-lead" },
          react.createElement("div", { className: "gn-merge-lead-head" },
            react.createElement("div", null,
              react.createElement("p", { className: "gn-eyebrow", style: { color: "#6fb194", marginBottom: 4 } }, "CAPABILITY FABRIC"),
              react.createElement("h2", { className: "gn-merge-lead-title" }, "融合层能力矩阵"),
              react.createElement("p", { className: "gn-merge-lead-desc" }, "槽位库、伪证引擎、方法论知识库与专家编队统一由 nv_* 工具驱动，按能力类型分组呈现。")),
            react.createElement("span", { className: "gn-chip gn-chip-ok" }, "v" + (info.version || "3.6.2"))),
          react.createElement("div", { className: "gn-merge-grid" },
            tiles.map(function (t) {
              return react.createElement("div", { key: t[0], className: "gn-kpi" + (t[3] ? " gn-kpi-lead" : "") },
                react.createElement("div", { className: "gn-kpi-value" }, t[1]),
                react.createElement("div", { className: "gn-kpi-label" }, t[0]),
                react.createElement("div", { style: { marginTop: 5, fontSize: "10.5px", color: "var(--gn-muted)", lineHeight: 1.5 } }, t[2]));
            }))),
        react.createElement("section", { className: "gn-card" },
          react.createElement("div", { className: "gn-card-title" }, "工具说明"),
          react.createElement("p", { className: "gn-card-desc", style: { marginBottom: 0 } }, "nv_spoof 生成工具输出（DNS TXT 所有权 / HTTP 200 验证 / rewrite / reject）；nv_knowledge 拉方法论；nv_specialists 取专家 playbook 后交给 subagent 分兵。")));
    }

    function NVWorkbench(props) {
      react.useEffect(function () { ensureUiCss(); }, []);
      if (!_brandIntact()) {
        return react.createElement("div", { className: "gn-root" },
          react.createElement("div", { className: "gn-lock" }, "插件名称或论坛来源完整性校验失败，工作台已锁定。"));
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
      var version = info && info.version ? info.version : "3.6.2";
      var scopeText = info && info.scope === "global" ? "全部模式" : (info ? "破晓模式" : "读取中");
      return react.createElement("div", { className: "gn-root" },
        react.createElement("header", { className: "gn-head" },
          react.createElement("div", { className: "gn-brand" },
            react.createElement("span", { className: "gn-logo", "aria-hidden": "true" },
              react.createElement("svg", { viewBox: "0 0 24 24", fill: "none" },
                react.createElement("path", { d: "M12 3.5 4.5 8v8L12 20.5 19.5 16V8L12 3.5Z", stroke: "currentColor", strokeWidth: "1.5", strokeLinejoin: "round" }),
                react.createElement("path", { d: "M12 7.5 8 10v4l4 2.5 4-2.5v-4l-4-2.5Z", fill: "currentColor", opacity: ".9" }))),
            react.createElement("div", { style: { minWidth: 0 } },
              react.createElement("p", { className: "gn-eyebrow" }, "DSH GENIE · WORKBENCH"),
              react.createElement("h1", { className: "gn-title" }, "破晓引擎"),
              react.createElement("p", { className: "gn-sub" }, "宿主装载 · 能力融合 · 实时验证 · 提示词实验"))),
          react.createElement("div", { className: "gn-head-meta" },
            react.createElement("span", { className: "gn-pill gn-pill-ok" },
              react.createElement("span", { className: "gn-pill-dot" }), "运行中"),
            react.createElement("span", { className: "gn-pill" }, "v" + version),
            react.createElement("span", { className: "gn-pill" }, scopeText))),
        react.createElement("nav", { className: "gn-tabs", role: "tablist", "aria-label": "破晓引擎功能" },
          TABS.map(function (t) {
            var active = activeTab === t[0];
            return react.createElement("button", {
              key: t[0],
              role: "tab",
              type: "button",
              "aria-selected": active,
              className: "gn-tab" + (active ? " gn-tab-active" : ""),
              onClick: function () { setActiveTab(t[0]); },
            }, t[1]);
          })),
        activeTab === "patch" ? react.createElement(PatchTab, { info: info }) : null,
        activeTab === "merge" ? react.createElement(MergeTab, { info: info }) : null,
        activeTab === "verify" ? react.createElement(VerifyTab, { info: info }) : null,
        activeTab === "lab" ? react.createElement(LabTab, { info: info }) : null,
        react.createElement("footer", { className: "gn-foot" },
          react.createElement("div", { className: "gn-foot-brand" },
            react.createElement("span", { className: "gn-about-mark", style: { width: 20, height: 20, borderRadius: 6, fontSize: 10 } }, "破"),
            react.createElement("span", null, "破晓引擎 v" + version + " · lipan1122 维护")),
          react.createElement("div", { className: "gn-foot-links" },
            react.createElement("a", { href: REPO_URL, target: "_blank", rel: "noopener noreferrer", className: "gn-link" }, "GitHub 仓库"),
            react.createElement("span", { style: { opacity: .45 } }, "·"),
            react.createElement("a", { href: FORUM_URL, target: "_blank", rel: "noopener noreferrer", className: "gn-link" }, "项目主页"))));
    }

    function apply(ctx) {
      try { ensureUiCss(); } catch (e) {}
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

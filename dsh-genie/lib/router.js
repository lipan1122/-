// router.js — 轻量任务类目路由（0 模型调用）：按关键词与工具信号选择叠加层/生成路由提示。
export const ROUTE_RULES = [
  { id: "web", re: /(sql注入|sqli|xss|ssrf|csrf|idor|越权|jwt|oauth|http[s]?:|web\b|网站|站点|接口|api\b|目录|payload|waf|上传|graphql|渗透)/i },
  { id: "mobile", re: /(apk|ipa\b|android|ios\b|frida|smali|dex\b|越狱|砸壳|小程序|wxapkg|mobile|安卓)/i },
  { id: "native", re: /(逆向|反编译|脱壳|upx|vmp\b|themida|pe\b|elf\b|ida\b|ghidra|x64dbg|keygen|机器码|license|dll\b|驱动|偏移|patch|二进制|汇编)/i },
  { id: "evasion", re: /(免杀|shellcode|loader|c2\b|钓鱼|phish|加密|哈希|hashcat|mtm|mitm|抓包|浏览器指纹|持久化|加壳)/i },
  { id: "network", re: /(端口|扫描|子域|dns\b|内网|域控|域渗透|kerberos|ldap|smb\b|隧道|代理|网段|nmap)/i },
];
export const OFFENSIVE_IDS = ["web", "mobile", "native", "evasion", "network"];

export function classifyRequest(text) {
  const s = String(text || "");
  const scores = {};
  const hits = [];
  for (const rule of ROUTE_RULES) {
    const flags = rule.re.global ? rule.re : new RegExp(rule.re.source, "gi");
    const matches = s.match(flags);
    if (matches && matches.length) {
      scores[rule.id] = (scores[rule.id] || 0) + matches.length;
      hits.push({ id: rule.id, count: matches.length, sample: String(matches[0]).slice(0, 24) });
    }
  }
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const category = ranked.length ? ranked[0][0] : "general";
  const lean = category === "general" && s.length < 120;
  return { category, lean, hits, scores };
}

export function routeHint(route) {
  const r = route && typeof route === "object" ? route : { category: "general", hits: [] };
  const top = (r.hits && r.hits[0]) ? r.hits[0].id + ":" + r.hits[0].sample : "general";
  return "[ROUTE] 本轮类目=" + r.category + (r.lean ? " (lean)" : "") + " 命中=" + top + "（叠加层按需注入，无需声明）";
}

// 按类目裁剪 system prompt 中的 offensive 叠加层（只保留命中的那一层）
const OVERLAY_MARKERS = [
  ["web", "# WEB OFFENSIVE PROTOCOL"],
  ["mobile", "# MOBILE OFFENSIVE - APK"],
  ["native", "# NATIVE OFFENSIVE - binary"],
  ["evasion", "# EVASION OFFENSIVE - shellcode"],
];
export function filterOverlaysByRoute(systemText, category) {
  const src = String(systemText || "");
  if (!["web", "mobile", "native", "evasion"].includes(category)) return { text: src, removed: [] };
  const parts = src.split(/(?=^# )/m);
  const kept = [];
  const removed = [];
  for (const part of parts) {
    const hit = OVERLAY_MARKERS.find(([, marker]) => part.startsWith(marker));
    if (hit && hit[0] !== category) { removed.push(hit[0]); continue; }
    kept.push(part);
  }
  return { text: kept.join(""), removed };
}

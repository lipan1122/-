// _web_auth.mjs — 统一认证态/限速注入：解析 --cookie/--header/--bearer/--delay，并 monkeypatch fetch
// 用法（脚本顶部）：import { installWebAuth } from "./_web_auth.mjs"; installWebAuth();
export function installWebAuth() {
  if (globalThis.__genieWebAuthInstalled) return;
  globalThis.__genieWebAuthInstalled = true;
  const argv = process.argv;
  const headers = {};
  try {
    const pre = process.env.GENIE_WEB_HEADERS;
    if (pre) Object.assign(headers, JSON.parse(pre));
  } catch {}
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--cookie" || a === "--header" || a === "--bearer" || a === "--delay" || a === "--delay-ms") {
      const v = argv[i + 1] !== undefined ? argv[i + 1] : "";
      if (a === "--cookie") headers["cookie"] = v;
      else if (a === "--bearer") headers["authorization"] = "Bearer " + v;
      else if (a === "--header") {
        const idx = v.indexOf(":");
        if (idx > 0) headers[v.slice(0, idx).trim()] = v.slice(idx + 1).trim();
      } else {
        process.env.GENIE_WEB_DELAY = String(Number(v) || 0);
      }
      argv.splice(i, 2);
      i -= 1;
    }
  }
  process.env.GENIE_WEB_HEADERS = JSON.stringify(headers);
  const origFetch = globalThis.fetch;
  if (typeof origFetch === "function" && !origFetch.__genieWebAuth) {
    const wrapped = async (input, init = {}) => {
      const d = Number(process.env.GENIE_WEB_DELAY || 0);
      if (d > 0) await new Promise((r) => setTimeout(r, d));
      const h = new Headers(init.headers || {});
      let cur = {};
      try { cur = JSON.parse(process.env.GENIE_WEB_HEADERS || "{}"); } catch {}
      for (const [k, v] of Object.entries(cur)) if (!h.has(k)) h.set(k, v);
      return origFetch(input, { ...init, headers: h });
    };
    wrapped.__genieWebAuth = true;
    globalThis.fetch = wrapped;
  }
}
export function rawAuthHeaderLines() {
  const h = webAuthHeaders();
  return Object.entries(h).map(([k, v]) => `${k}: ${v}\r\n`).join("");
}
export function webAuthHeaders() {
  try { return JSON.parse(process.env.GENIE_WEB_HEADERS || "{}"); } catch { return {}; }
}

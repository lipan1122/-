#!/usr/bin/env node
import { installWebAuth, rawAuthHeaderLines } from "./_web_auth.mjs";
installWebAuth();
// websocket_scan.mjs — WebSocket 握手探测（ws/wss）：验证 101 升级与 Sec-WebSocket-Accept，检测未鉴权接受
// 用法: node tools/attacks/websocket_scan.mjs <ws(s)://host/path> [--json]
import net from "node:net";
import tls from "node:tls";
import { createHash, randomBytes } from "node:crypto";

const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
const jsonMode = args.includes("--json");
if (!target) { console.error("用法: node tools/attacks/websocket_scan.mjs <ws(s)://host/path> [--json]"); process.exit(2); }
let u;
try { u = new URL(target.replace(/^ws:/, "http:").replace(/^wss:/, "https:")); } catch { console.error("invalid ws url"); process.exit(2); }
const secure = target.startsWith("wss:");
const port = Number(u.port) || (secure ? 443 : 80);
const key = randomBytes(16).toString("base64");
const authLines = rawAuthHeaderLines();
const expectedAccept = createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");

function handshake(timeoutMs = 6000) {
  return new Promise((resolve) => {
    const sock = secure ? tls.connect({ host: u.hostname, port, servername: u.hostname, rejectUnauthorized: false }) : net.connect(port, u.hostname);
    let buf = "";
    let done = false;
    const finish = () => { if (done) return; done = true; try { sock.destroy(); } catch {} resolve(buf); };
    const timer = setTimeout(finish, timeoutMs);
    sock.on(secure ? "secureConnect" : "connect", () => {
      sock.write(
        "GET " + (u.pathname || "/") + (u.search || "") + " HTTP/1.1\r\n" +
        "Host: " + u.host + "\r\n" + authLines +
        "Upgrade: websocket\r\nConnection: Upgrade\r\n" +
        "Sec-WebSocket-Key: " + key + "\r\nSec-WebSocket-Version: 13\r\n" +
        "User-Agent: Mozilla/5.0\r\n\r\n"
      );
    });
    sock.on("data", (d) => { buf += d.toString("latin1"); if (buf.includes("\r\n\r\n")) { clearTimeout(timer); finish(); } });
    sock.on("end", () => { clearTimeout(timer); finish(); });
    sock.on("close", () => { clearTimeout(timer); finish(); });
    sock.on("error", () => { clearTimeout(timer); finish(); });
  });
}
const raw = await handshake();
const first = raw.split("\r\n")[0] || "";
const statusMatch = /HTTP\/1\.1 (\d{3})/.exec(first);
const status = statusMatch ? Number(statusMatch[1]) : 0;
const accept = (/sec-websocket-accept:\s*([^\r\n]+)/i.exec(raw) || [])[1] || "";
const upgrade = /upgrade:\s*websocket/i.test(raw);
const handshakeOk = status === 101 && upgrade && accept.trim() === expectedAccept;
const findings = [];
if (status === 101) findings.push({ type: handshakeOk ? "websocket-accepted" : "websocket-accept-mismatch", severity: handshakeOk ? "info" : "medium", status, acceptOk: accept.trim() === expectedAccept, detail: authLines ? "101 Switching Protocols with supplied auth headers" : "101 Switching Protocols without cookie/auth header" });
const out = { url: target, status, upgrade, acceptOk: accept.trim() === expectedAccept, handshakeOk, responseHead: raw.slice(0, 400), findings, verdict: handshakeOk ? "websocket-open" : (status === 101 ? "upgrade-mismatch" : "no-finding") };
if (jsonMode) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`WS-SCAN ${target} status=${status} handshakeOk=${handshakeOk} acceptOk=${out.acceptOk}`);
  for (const f of findings) console.log(`  [${f.severity}] ${f.type}`);
}

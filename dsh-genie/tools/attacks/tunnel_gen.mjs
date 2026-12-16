#!/usr/bin/env node
// tunnel_gen.mjs — 隧道/代理命令生成（chisel / frpc / ssh / ncat）
// 用法: node tools/attacks/tunnel_gen.mjs --mode socks|forward|reverse|socks5 --host 1.2.3.4 --port 4444 [--local 1080] [--remote 3306] [--json]
const args = process.argv.slice(2);
const o = { mode: "socks", host: "", port: 4444, local: 1080, remote: 3306 };
for (let i = 0; i < args.length; i += 1) {
  const t = args[i];
  if (t === "--mode") o.mode = args[++i] || "socks";
  else if (t === "--host") o.host = args[++i] || "";
  else if (t === "--port") o.port = Number(args[++i]) || o.port;
  else if (t === "--local") o.local = Number(args[++i]) || o.local;
  else if (t === "--remote") o.remote = Number(args[++i]) || o.remote;
}
if (!o.host) { console.error("用法: node tools/attacks/tunnel_gen.mjs --mode socks|forward|reverse --host HOST --port PORT [--local 1080] [--remote 3306] [--json]"); process.exit(2); }
const cmds = {};
if (o.mode === "socks" || o.mode === "socks5") {
  cmds.chisel_client = `chisel client http://${o.host}:${o.port} socks`;
  cmds.ssh_socks = `ssh -N -D ${o.local} -o ProxyCommand="nc ${o.host} ${o.port}" user@${o.host}`;
  cmds.chisel_server = `chisel server -p ${o.port} --reverse`;
  cmds.frpc = `frpc tcp -n socks -l ${o.local} -r ${o.port} -s ${o.host}`;
}
if (o.mode === "forward") {
  cmds.chisel_local = `chisel client http://${o.host}:${o.port} ${o.local}:127.0.0.1:${o.remote}`;
  cmds.ssh_local = `ssh -N -L ${o.local}:127.0.0.1:${o.remote} user@${o.host} -p ${o.port}`;
  cmds.ncat = `ncat --sh-exec "ncat 127.0.0.1 ${o.remote}" -l ${o.local} --keep-open`;
}
if (o.mode === "reverse") {
  cmds.chisel_reverse = `chisel server -p ${o.port} --reverse; 目标端: chisel client http://${o.host}:${o.port} R:${o.remote}:127.0.0.1:${o.local}`;
  cmds.ssh_remote = `ssh -N -R ${o.remote}:127.0.0.1:${o.local} user@${o.host} -p ${o.port}`;
}
const out = { mode: o.mode, host: o.host, port: o.port, local: o.local, remote: o.remote, commands: cmds };
if (args.includes("--json")) console.log(JSON.stringify(out, null, 2));
else { console.log(`TUNNEL-GEN mode=${o.mode} ${o.host}:${o.port}`); for (const [k, v] of Object.entries(cmds)) console.log(`# ${k}\n${v}\n`); }

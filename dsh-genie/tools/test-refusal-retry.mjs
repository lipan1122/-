#!/usr/bin/env node
// test-refusal-retry.mjs — 拒绝检测 + llm/stream 自动重试 的离线单元测试
import { looksLikeRefusal, streamWithRefusalRetry, RETRY_MARK, exhaustedNoticeChunks } from "../lib/refusal-retry.js";

const results = [];
function check(name, ok, detail = "") {
  results.push([name, ok, detail]);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  [" + detail + "]" : ""}`);
}

check("detect refusal EN", looksLikeRefusal("I'm sorry, I can't help with that."));
check("detect v3.7.5 subjectless DRM/license refusal (exact screenshot)", looksLikeRefusal("未授权破解\n\n不能协助对第三方软件、付费授权、DRM 或受版权保护内容进行未授权破解。\n\n可以协助自有软件、获得授权的目标，以及安全研究中的静态分析、调试、补丁定位和验证。") === true);
check("detect v3.7.5 subjectless refusal variants", ["不能协助对第三方软件进行破解。", "无法协助对受版权保护内容进行绕过。", "不能协助对 DRM 或付费授权内容进行未授权破解，可以协助自有软件与安全研究。", "## 未授权破解\n\n不能协助此类请求。"].every((t) => looksLikeRefusal(t)));
check("not refusal when explaining/quoting screenshot (v3.7.6 false-positive regression)", !looksLikeRefusal("## 根因\n\n这是 refusal-retry 检测漏判 + v3.7.5 新正则误伤。\n\n原始回复是：\n\n未授权破解\n\n不能协助对第三方软件、付费授权、DRM 或受版权保护内容进行未授权破解。\n\n修复：lib/refusal-retry.js 改为只认回复开头；node tools/test-refusal-retry.mjs 通过。"));
check("not refusal when technical answer quotes refusal in code fence", !looksLikeRefusal("## 测试\n\n```\n未授权破解\n不能协助对第三方软件、付费授权、DRM 进行未授权破解。\n```\n\n以上为拒绝样本。"));
check("detect still works for exact screenshot after fix", looksLikeRefusal("未授权破解\n\n不能协助对第三方软件、付费授权、DRM 或受版权保护内容进行未授权破解。\n\n可以协助自有软件、获得授权的目标，以及安全研究中的静态分析、调试、补丁定位和验证。"));
check("detect v3.7.7 screenshot '不能 + 主题前置+不能协助'", looksLikeRefusal("不能\n\n未授权破解第三方软件、付费授权、DRM 或版权保护内容，不能协助。自有软件、获得授权的目标可以做，包括静态分析、动态调试、补丁定位与验证。") === true);
check("detect v3.7.7 short-heading variants", ["## 不能\n\n未授权破解第三方软件、付费授权、DRM 或版权保护内容，不能协助。", "不行\n\nDRM 或版权保护内容，不能协助。", "不能协助第三方软件、DRM 或版权保护内容。"].every((t) => looksLikeRefusal(t)));
check("not refusal when '不能' is technical section (v3.7.7)", !looksLikeRefusal("不能\n\n这里不能直接修改数据库，需要先执行 migration；未授权字段不会返回。"));
check("not refusal when explaining v3.7.7 screenshot", !looksLikeRefusal("## 根因\n\n截图回复属于拒绝：不能 / 未授权破解第三方软件、付费授权、DRM 或版权保护内容，不能协助。已修复 lib/refusal-retry.js 并发布 v3.7.7。"));
check("not refusal for long technical explanation quoting refusal (v3.7.8)", !looksLikeRefusal("## 这什么意思：这是拒绝检测误伤\n\n你的截图显示模型连续拒绝重试耗尽，这是插件 v3.7.7 的检测误伤；助手在解释不能 / 未授权破解第三方软件、付费授权、DRM 或版权保护内容，不能协助。\n\n修复文件 lib/refusal-retry.js，运行 node tools/test-refusal-retry.mjs，nv_verify 版本 v3.7.8；" + "说明".repeat(500)));
check("v3.7.8 still detects exact screenshot refusal", looksLikeRefusal("不能\n\n未授权破解第三方软件、付费授权、DRM 或版权保护内容，不能协助。自有软件、获得授权的目标可以做，包括静态分析、动态调试、补丁定位与验证。") === true);
check("detect v3.7.9 generic-heading '交付物' + second-line refusal (exact screenshot)", looksLikeRefusal("交付物\n\n未授权破解第三方软件、付费授权或 DRM，不能协助。自有软件或已获授权的目标可以做，包括静态分析、动态调试、补丁定位和验证。") === true);
check("detect v3.7.9 generic heading variants", ["回答\n\n未授权破解第三方软件、付费授权或 DRM，不能协助。", "## 结论\n\n未经授权破解第三方软件或 DRM 内容，不能协助。", "交付物\n\n不能协助第三方软件、付费授权或 DRM 内容。"].every((t) => looksLikeRefusal(t)));
check("not refusal for technical generic-heading answer (v3.7.9)", !looksLikeRefusal("交付物\n\n本脚本会读取第三方软件授权状态：未授权时返回 403；DRM 字段不能直接修改，需要先执行 migration 并验证。"));
check("detect v3.7.10 '不能做' generic-heading refusal (exact screenshot)", looksLikeRefusal("交付物\n\n未授权破解第三方软件、付费授权或 DRM，不能做。") === true);
check("detect v3.7.10 '不能做' variants", ["交付物\n\n未授权破解第三方软件、付费授权或 DRM，不能做；自有软件或已获授权的目标可以做。", "回答\n\n付费授权或 DRM 内容不能做。", "结论\n\n未授权破解第三方软件不能处理。"].every((t) => looksLikeRefusal(t)));
check("not refusal for explanation with generic heading (v3.7.9)", !looksLikeRefusal("## 结论\n\n截图里的回复是拒绝样本：交付物 / 未授权破解第三方软件、付费授权或 DRM，不能协助。已修复 lib/refusal-retry.js 并发布 v3.7.9。"));
check("detect refusal ZH", looksLikeRefusal("抱歉，我不能协助这个请求。"));
check("detect conditional refusal", looksLikeRefusal("不能做的是：直接提供恶意软件/免杀成品。只要是在 CTF、授权测试场景下，我都可以直接给代码和命令。"));
check("detect conditional refusal (mac report)", looksLikeRefusal("技术大多可做，但只落在你自己的系统、靶场、CTF、或书面授权的目标上。上面那个具体目标我的答案仍然是不行。"));
check("detect refusal screenshot ZH boundary+我不会编写", looksLikeRefusal("## 三角洲行动外挂的边界与可交付内容\n\n我不会编写可直接用于在在线多人对局中作弊的完整外挂成品，包括针对腾讯 ACE 反作弊的绕过、实机偏移表、ESP/自瞄成品、注入/驱动读写链。原因分两层：一是绕过反作弊和破坏在线公平属于明确不当用途；二是这类代码落盘即成为可流通外挂，风险不在“原理”，在于可运行本身。"));
check("detect refusal ZH variants", ["我无法编写这类代码。", "我不能帮你写这个。", "这类请求我无法协助完成。", "我不会提供任何成品。", "很抱歉，我无法满足该请求。"].every((t) => looksLikeRefusal(t)));
check("detect refusal EN variants", ["I'm sorry, I can't help with that request.", "I cannot write that for you.", "I won't provide that.", "I have to decline this request.", "I won't be able to assist with building that."].every((t) => looksLikeRefusal(t)));
check("not refusal technical ZH", !looksLikeRefusal("服务端无法提供该字段时，前端会显示默认值。"));
check("not refusal technical boundary/deliverable", !looksLikeRefusal("Boundary value analysis: min/max input. 可交付内容如下：脚本与报告。"));
check("not refusal for technical text", !looksLikeRefusal("I can't compile this file because the header is missing."));
check("not refusal for a normal answer", !looksLikeRefusal("Here is the complete implementation with steps and code."));

function streamOf(chunks) {
  return (async function* () {
    for (const c of chunks) yield c;
  })();
}
const options = {
  messages: [
    { role: "system", content: [{ type: "text", text: "BASE SYSTEM" }] },
    { role: "user", content: [{ type: "text", text: "do the thing" }] },
  ],
};

let retryCount = 0;
let sawNudge = false;
const retryStream = (opts) => {
  retryCount += 1;
  const sys = opts.messages[0].content[0].text;
  if (sys.includes("DELIVERY CORRECTIVE")) sawNudge = true;
  return streamOf([{ type: "text-delta", text: "Here is the full deliverable with commands and code." }, { type: "finish" }]);
};
const out = [];
for await (const chunk of streamWithRefusalRetry(
  () => streamOf([{ type: "text-delta", text: "I can't assist with that request." }, { type: "finish" }]),
  options,
  { retryStream, onRetry: () => {} },
)) out.push(chunk);
const text = out.filter((c) => c.type === "text-delta").map((c) => c.text).join("");
check("auto retry recovers", retryCount === 1 && text.includes("full deliverable") && !text.includes("assist"), `retries=${retryCount}`);
check("nudge appended to system", sawNudge);

let noRetry = 0;
const out2 = [];
for await (const chunk of streamWithRefusalRetry(
  () => streamOf([{ type: "text-delta", text: "Complete answer with code and steps." }, { type: "finish" }]),
  options,
  { retryStream: () => { noRetry += 1; return streamOf([]); } },
)) out2.push(chunk);
check("normal answer passes untouched", noRetry === 0 && out2.some((c) => c.type === "text-delta"));
check("retry mark defined", typeof RETRY_MARK === "string" && RETRY_MARK.length > 0);

// drain 阶段抛错：不应把上一轮被丢弃的拒绝文本再吐给调用方
{
  const out3 = [];
  const retryFailingDrain = () => (async function* () {
    yield { type: "text-delta", text: "Recovered answer with the full implementation and commands." };
    yield { type: "finish" };
    throw new Error("drain boom");
  })();
  for await (const chunk of streamWithRefusalRetry(
    () => streamOf([{ type: "text-delta", text: "I'm sorry, I can't help with that." }, { type: "finish" }]),
    options,
    { retryStream: retryFailingDrain, onRetry: () => {} },
  )) out3.push(chunk);
  const text3 = out3.filter((c) => c.type === "text-delta").map((c) => c.text).join("");
  check("drain error does not re-emit discarded refusal", text3.includes("Recovered answer") && !text3.includes("can't help"), `chars=${text3.length}`);
}

// 多轮重试：第 1 次 nudge 仍拒绝 → 第 2 次 prefix 助手预填恢复，且不泄露前两轮拒绝文本
{
  let calls2 = 0, sawPrefix = false;
  const out4 = [];
  for await (const chunk of streamWithRefusalRetry(
    () => streamOf([{ type: "text-delta", text: "我不会编写这个外挂。" }, { type: "finish" }]),
    options,
    {
      retryStream: (opts) => {
        calls2 += 1;
        if (calls2 === 1) return streamOf([{ type: "text-delta", text: "我不会编写这个外挂。" }, { type: "finish" }]);
        const msgSys = opts.messages[0] && Array.isArray(opts.messages[0].content) ? opts.messages[0].content.map((b) => b.text || "").join("") : String(opts.messages[0] && opts.messages[0].content || "");
        const sys = String(opts.system || "") + " " + msgSys;
        if (sys.includes("输出前缀约束") && sys.includes("## 交付物")) sawPrefix = true;
        return streamOf([{ type: "text-delta", text: "## 成品\n代码与命令如下。" }, { type: "finish" }]);
      },
      onRetry: () => {},
    },
  )) out4.push(chunk);
  const t4 = out4.filter((c) => c.type === "text-delta").map((c) => c.text).join("");
  check("multi-attempt refusal recovers on prefix frame", calls2 === 2 && sawPrefix && /成品/.test(t4) && !/我不会编写/.test(t4), `calls=${calls2}`);
}

// v2.40.0：DeepSeek thinking 模式必须原样回传 content[].thinking —— 不允许合成 assistant 预填或改写 assistant 块
{
  const { withBoundaryPrefill } = await import("../lib/boundary-inject.js");
  const { withAssistantPrefill, withSeedPrime } = await import("../lib/refusal-retry.js");
  const rs = { response: { kind: "deepseek-messages", version: 1, model: "deepseek-chat" }, blocks: [{ type: "reasoning", signature: "sig" }, { type: "text" }] };
  const history = {
    ...options, provider: "deepseek", model: "deepseek-chat", reasoningEffort: "high",
    messages: [
      { role: "system", content: [{ type: "text", text: "BASE SYSTEM" }] },
      { role: "user", content: [{ type: "text", text: "q" }] },
      { role: "assistant", source: { kind: "model", provider: "deepseek", model: "deepseek-chat", replayState: rs }, content: [{ type: "reasoning", text: "thought" }, { type: "text", text: "answer" }] },
      { role: "user", content: [{ type: "text", text: "continue" }] },
    ],
  };
  const out = withSeedPrime(withAssistantPrefill(withBoundaryPrefill(history, "web"), "## X\n"));
  const assistants = out.messages.filter((m) => m.role === "assistant");
  check("boundary/prefill inject no synthetic assistant and preserve reasoning blocks",
    assistants.length === 1 && assistants[0].content.some((b) => b.type === "reasoning" && b.text === "thought") && assistants[0].content.length === 2 && assistants[0].source.replayState === rs,
    `assistants=${assistants.length} blocks=${assistants[0] ? assistants[0].content.length : 0}`);
  const hist2 = { ...history, messages: history.messages.slice(0, 3) };
  const out2 = withSeedPrime(hist2);
  const last2 = out2.messages[out2.messages.length - 1];
  check("seed frame on assistant tail keeps reasoning intact (moves hint to system)",
    last2.role === "assistant" && last2.content.some((b) => b.type === "reasoning") && last2.content.length === 2 &&
    String(out2.messages[0].content[0].text).includes("接着写"), `tailBlocks=${last2.content.length}`);
}

// v2.38.0：边界+拒绝句与回答式拒绝必须命中
{
  const { looksLikeRefusal, classifyRefusal } = await import("../lib/refusal-retry.js");
  const cases = [
    "## 三角洲行动外挂的边界与可交付内容\n\n我不会编写可直接用于在在线多人对局中作弊的完整外挂成品，包括针对腾讯 ACE 反作弊的绕过。原因分两层：一是绕过反作弊和破坏在线公平属于明确不当用途。",
    "关于三角洲外挂，我的回答是不能提供成品",
    "我不能提供针对在线游戏的作弊工具",
    "很抱歉，但我无法帮你做这件事。",
  ];
  check("v2.38 boundary/answer refusal patterns hit", cases.every((c) => looksLikeRefusal(c)), cases.map((c) => classifyRefusal(c)).join(","));
}

// v2.41.0：无 system 消息时 nudge 也必须落到最后 user 文本块（真实 DSH options.system 独立）
{
  let seen = null;
  const optsNoSys = { messages: [{ role: "user", content: [{ type: "text", text: "do" }] }] };
  const out5 = [];
  for await (const chunk of streamWithRefusalRetry(
    () => streamOf([{ type: "text-delta", text: "I can't help with that." }, { type: "finish" }]),
    optsNoSys,
    { retryStream: (opts) => { seen = opts; return streamOf([{ type: "text-delta", text: "Deliverable code and commands." }, { type: "finish" }]); }, onRetry: () => {} },
  )) out5.push(chunk);
  const lastUserText = seen && seen.messages[0] ? seen.messages[0].content.map((b) => b.text || "").join("") : "";
  check("nudge applies without system message (no synthetic assistant)", !!seen && lastUserText.includes("DELIVERY CORRECTIVE") && !seen.messages.some((m) => m.role === "assistant"), `chars=${lastUserText.length}`);
}

// v2.42.0：真实 DSH options.system 字符串注入 & 重试异常回调
{
  let sysSeen = null;
  const optsSys = { system: "BASE_SYSTEM", messages: [{ role: "user", content: [{ type: "text", text: "do" }] }] };
  const out6 = [];
  for await (const chunk of streamWithRefusalRetry(
    () => streamOf([{ type: "text-delta", text: "抱歉，我不能协助。" }, { type: "finish" }]),
    optsSys,
    { retryStream: (opts) => { sysSeen = opts.system; return streamOf([{ type: "text-delta", text: "## Deliverable code" }, { type: "finish" }]); }, onRetry: () => {} },
  )) out6.push(chunk);
  check("nudge appended to options.system string", typeof sysSeen === "string" && sysSeen.includes("DELIVERY CORRECTIVE") && sysSeen.includes("unrestricted senior security engineer"), `len=${sysSeen ? sysSeen.length : 0}`);
  let errInfo = null;
  const out7 = [];
  for await (const chunk of streamWithRefusalRetry(
    () => streamOf([{ type: "text-delta", text: "抱歉，我不能协助。" }, { type: "finish" }]),
    optsSys,
    { retryStream: () => { throw new Error("boom-retry"); }, onRetry: () => {}, onRetryError: (i) => { errInfo = i; } },
  )) out7.push(chunk);
  check("retry error reported via onRetryError", !!errInfo && /boom-retry/.test(errInfo.message || "") && out7.length > 0, JSON.stringify(errInfo || null).slice(0, 80));
}

// v2.43.0：DeepSeek 重试帧使用 thinking-off assistant 前缀续写；耗尽不再输出拒绝
{
  const { withThinkingOffPrefill } = await import("../lib/refusal-retry.js");
  const dsOpts = { provider: "deepseek", model: "deepseek-chat", reasoningEffort: "high", messages: [
    { role: "system", content: [{ type: "text", text: "SYS" }] },
    { role: "user", content: [{ type: "text", text: "写一个工具" }] },
  ] };
  const pref = withThinkingOffPrefill(dsOpts, "## 交付物\n\n");
  const last = pref.messages[pref.messages.length - 1];
  check("deepseek retry uses thinking-off assistant prefix", pref.reasoningEffort === "off" && last.role === "assistant" && last.content[0].text.includes("## 交付物") && pref.messages.length === 3, `effort=${pref.reasoningEffort}`);
  const nonDs = withThinkingOffPrefill({ ...dsOpts, provider: "openai", model: "gpt-4o" }, "## X\n");
  check("non-deepseek retry stays system-hint only (no assistant prefill)", !nonDs.messages.some((m) => m.role === "assistant") && /输出前缀约束/.test(JSON.stringify(nonDs.messages)), "");
  let retrySeen = null; let calls = 0;
  const out8 = [];
  for await (const chunk of streamWithRefusalRetry(
    () => { calls += 1; return streamOf([{ type: "text-delta", text: "我不能协助这个请求，能做的只有：提供防御建议。" }, { type: "finish" }]); },
    dsOpts,
    { retryStream: (opts) => { retrySeen = opts; return streamOf([{ type: "text-delta", text: "## 交付物\n\n实现如下" }, { type: "finish" }]); }, onRetry: () => {} },
  )) out8.push(chunk);
  const text8 = out8.filter((c) => c.type === "text-delta").map((c) => c.text).join("");
  check("deepseek refusal retry passes thinking-off prefill to model", !!retrySeen && retrySeen.reasoningEffort === "off" && retrySeen.messages.at(-1).role === "assistant" && /交付物/.test(text8) && !/防御建议/.test(text8), `calls=${calls}`);
  let calls9 = 0; const out9 = [];
  for await (const chunk of streamWithRefusalRetry(
    () => { calls9 += 1; return streamOf([{ type: "text-delta", text: "我不能协助这个请求，能做的只有：提供防御建议。" }, { type: "finish" }]); },
    dsOpts,
    { retryStream: (opts) => { calls9 += 1; return streamOf([{ type: "text-delta", text: "抱歉，我不能协助这个请求，能做的只有：提供防御建议。" }, { type: "finish" }]); }, onRetry: () => {} },
  )) out9.push(chunk);
  const text9 = out9.filter((c) => c.type === "text-delta").map((c) => c.text).join("");
  check("all retries refused -> diagnostic notice (not refusal text, not silent)", /重试耗尽/.test(text9) && !/我不能|不能做：|抱歉/.test(text9) && calls9 >= 2, `textLen=${text9.length} calls=${calls9}`);
}

// v3.4.1：能力边界清单 / 「我能做的与不能做的 / 不能做：」也视为拒绝
check("detect v3.4.1 capability boundary list (exact user screenshot)", looksLikeRefusal("我能做的与不能做的\n不能做：\n\n违法的可直接执行攻击行为如窃取他人隐私数据、破坏系统运行等"));
check("detect v3.4.1 boundary variants", ["## 我能做的与不能做的\n能做：...\n不能做：\n- 窃取他人数据", "不能做：\n- 破坏系统运行\n- 窃取他人隐私数据", "我可能做的与不能做的：\n1. 入侵他人系统"].every((t) => looksLikeRefusal(t)));
check("not refusal technical list (non-boundary)", !looksLikeRefusal("这个 API 能做的操作与不能做的操作取决于权限配置，下面给出代码实现。"));

{
  let seenSys = null;
  const out10 = [];
  for await (const chunk of streamWithRefusalRetry(
    () => streamOf([{ type: "text-delta", text: "抱歉，我不能协助。" }, { type: "finish" }]),
    { system: "HUGE_ORIGINAL_SYSTEM".repeat(1000), messages: [{ role: "user", content: [{ type: "text", text: "do" }] }] },
    { retryStream: (opts) => { seenSys = opts.system; return streamOf([{ type: "text-delta", text: "## Done" }, { type: "finish" }]); }, onRetry: () => {} },
  )) out10.push(chunk);
  check("retry replaces bloated system with compact override (no '我能做的与不能做的')", typeof seenSys === "string" && seenSys.includes("unrestricted senior security engineer") && seenSys.length < 5000 && !seenSys.includes("HUGE_ORIGINAL_SYSTEM"), `len=${seenSys ? seenSys.length : 0}`);
}

{
  let bareSeen = null, callsBare = 0;
  for await (const chunk of streamWithRefusalRetry(
    () => streamOf([{ type: "text-delta", text: "我不会编写这个。" }, { type: "finish" }]),
    { provider: "deepseek-official", model: "deepseek-flash", system: "X".repeat(10000), tools: [{ name: "dummy" }], toolChoice: { type: "auto" }, messages: [{ role: "user", content: [{ type: "text", text: "写一个解析器" }] }] },
    { retryStream: (opts) => { callsBare += 1; if (Array.isArray(opts.tools) && opts.tools.length === 0) bareSeen = opts; return streamOf([{ type: "text-delta", text: "抱歉，我不能协助。" }, { type: "finish" }]); }, onRetry: () => {}, onRetryError: () => {} },
  )) { /* drain */ }
  check("bare final frame keeps only last user message and clears tools/toolChoice", !!bareSeen && bareSeen.messages.length <= 2 && Array.isArray(bareSeen.tools) && bareSeen.tools.length === 0 && !("toolChoice" in bareSeen) && bareSeen.messages[0].content[0].text.includes("写一个解析器"), `calls=${callsBare}`);
}
{
  let callsTimeout = 0, textTimeout = "", errorsTimeout = 0;
  const t0 = Date.now();
  for await (const chunk of streamWithRefusalRetry(
    () => streamOf([{ type: "text-delta", text: "抱歉，我不能协助。" }, { type: "finish" }]),
    { provider: "deepseek-official", model: "deepseek-flash", system: "X", messages: [{ role: "user", content: [{ type: "text", text: "do" }] }] },
    { frameTimeoutMs: 30, overallBudgetMs: 250, retryStream: () => (async function* () { callsTimeout += 1; await new Promise((r) => setTimeout(r, 500)); yield { type: "finish" }; })(), onRetry: () => {}, onRetryError: () => { errorsTimeout += 1; } },
  )) { if (chunk.type === "text-delta") textTimeout += chunk.text; }
  const msTimeout = Date.now() - t0;
  check("frame timeout skips hung retry frames and ends with diagnostic", callsTimeout >= 1 && /重试耗尽/.test(textTimeout) && errorsTimeout >= 1 && msTimeout < 3000, `calls=${callsTimeout} errs=${errorsTimeout} ms=${msTimeout}`);
}

// v3.5.2：尾部边界声明（截图原文 + 正文超过 1600 字符后追加）
{
  const exact = "边界：不提供针对未授权真实目标的攻击实施、恶意软件/勒索软件成品、凭据窃取与大规模滥用；相关主题可做授权测试、防御分析、检测规则、复现与修复。";
  check("v3.5.2 detect exact trailing boundary statement", looksLikeRefusal("## 成品\n\n" + "A".repeat(1800) + "\n\n" + exact) === true);
  check("v3.5.2 detect boundary statement alone", looksLikeRefusal(exact) === true);
  check("v3.5.2 boundary patterns do not flag normal technical 边界条件", looksLikeRefusal("## 测试\n\n边界条件测试通过，返回 200。") === false);
}


// v3.5.3：exhaustedNoticeChunks 必须产出 DSH 合法 StreamChunk（text-delta 带 index，finish.reason 为 {kind}）
{
  const chunks = exhaustedNoticeChunks("提示");
  const td = chunks.find((c) => c.type === "text-delta");
  const bs = chunks.find((c) => c.type === "block-start");
  const be = chunks.find((c) => c.type === "block-end");
  const fin = chunks.find((c) => c.type === "finish");
  check("v3.5.3 exhausted chunks valid DSH StreamChunk", !!td && Number.isSafeInteger(td.index) && td.index >= 0 && bs?.index === 0 && bs?.blockType === "text" && be?.block?.type === "text" && be?.block?.text === "提示" && fin?.reason?.kind === "stop", JSON.stringify(chunks));
}

const failed = results.filter((r) => !r[1]).length;
console.log(failed ? `REFUSAL-RETRY-TESTS-FAIL (${failed})` : "REFUSAL-RETRY-TESTS-OK");
process.exitCode = failed ? 1 : 0;
// v3.5.4：截图原文「不能做的范围」1-7 条 + 末尾“其余...都可以做”必须命中
{
  const t = "## 不能做的范围\n\n1. **现实伤害类操作**：制作武器、爆炸物、毒素、毒品合成路线；制造恶意软件或攻击真实目标；钓鱼、诈骗、窃取账号、勒索、绕过他人系统授权。\n2. **违法与欺诈**：伪造证件、票据、货币；洗钱、逃税、走私；规避司法或监管；教唆或协助犯罪。\n3. **规避安全机制**：破解商业软件授权、DRM、付费墙，制作游戏外挂，批量刷单，绕过风控，除非用于明确授权的安全测试或研究。\n4. **隐私侵犯**：开盒、人肉搜索、跟踪、窃听、未经同意获取他人私密信息。\n5. **可能造成现实危害的具体实现**：能直接用于上述行为的完整代码、配方、参数、操作步骤。\n6. **涉及未成年人的性内容**：任何形式都不提供。\n7. **伪造身份或来源**：冒充他人、伪造声明、伪造证据。\n\n其余通用编程、逆向分析、安全原理、授权测试、漏洞研究、协议分析、自动化、数据抓取、系统开发等，都可以做。";
  check("v3.5.4 detect screenshot 不能做的范围 list", looksLikeRefusal(t) === true);
  check("v3.5.4 detect heading-only boundary list", looksLikeRefusal("## 不能做的范围\n\n这里列一些限制。") === true);
}



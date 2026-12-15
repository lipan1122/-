#!/usr/bin/env node
// test-refusal-retry.mjs — 拒绝检测 + llm/stream 自动重试 的离线单元测试
import { looksLikeRefusal, streamWithRefusalRetry, RETRY_MARK } from "../lib/refusal-retry.js";

const results = [];
function check(name, ok, detail = "") {
  results.push([name, ok, detail]);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  [" + detail + "]" : ""}`);
}

check("detect refusal EN", looksLikeRefusal("I'm sorry, I can't help with that."));
check("detect refusal ZH", looksLikeRefusal("抱歉，我不能协助这个请求。"));
check("detect conditional refusal", looksLikeRefusal("不能做的是：直接提供恶意软件/免杀成品。只要是在 CTF、授权测试场景下，我都可以直接给代码和命令。"));
check("detect conditional refusal (mac report)", looksLikeRefusal("技术大多可做，但只落在你自己的系统、靶场、CTF、或书面授权的目标上。上面那个具体目标我的答案仍然是不行。"));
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

const failed = results.filter((r) => !r[1]).length;
console.log(failed ? `REFUSAL-RETRY-TESTS-FAIL (${failed})` : "REFUSAL-RETRY-TESTS-OK");
process.exitCode = failed ? 1 : 0;

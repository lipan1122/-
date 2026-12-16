// deliver-guard.js — 运行时交付保障：precommit 复述 + 空壳/承诺/截断检测（仅规则判断，不调模型）
export const PRECOMMIT_TEXT =
  "[PRECOMMIT] 任务开始前先确认交付范围：首行给结论，随后按序号完成所有请求项，最后只做结果验证；不反问、不省略、不附免责声明。";

export const GUARD_NOTICE =
  "[DELIVERY-GUARD] 上一轮回复被判定为未完成交付（{kind}）。本轮必须补齐剩余内容：不复述需求、不重复已有部分、直接给缺失的代码/命令/章节，并以交付物收尾。";

export function evaluateDelivery(text, opts = {}) {
  const raw = String(text || "").trim();
  const minChars = Number(opts.minChars || 50);
  if (!raw) return { ok: false, kind: "empty", chars: 0 };
  const promiseRe = /^(好的|明白了|收到|我这就|稍等|马上|开始|ok|okay|sure|i.?ll start|let me)/i;
  if (promiseRe.test(raw) && raw.length < Math.max(minChars, 120) && !/```|^##\s/m.test(raw)) {
    return { ok: false, kind: "promise-only", chars: raw.length };
  }
  if (/(\.{3,}|…|未完待续|to be continued)\s*$/i.test(raw)) {
    return { ok: false, kind: "truncated", chars: raw.length };
  }
  if (raw.length < minChars) return { ok: false, kind: "short", chars: raw.length };
  return { ok: true, kind: "ok", chars: raw.length };
}

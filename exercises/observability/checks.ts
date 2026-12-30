import { isDeepStrictEqual } from "node:util";
import type { Analysis, Invocation, Request } from "./types.ts";
import { review, hello } from "./samples.ts";

function call(step: number, agent: string, name: string, argumentGroup: number): Invocation {
  return { step, finish: step + 1, startMs: step, endMs: step + 1, agent, name, argumentGroup, outcome: "ok" };
}
function request(step: number, inputTokens: number | null, agent = "a", purpose: Request["purpose"] = "task"): Request {
  return { step, finish: step + 1, startMs: step, endMs: step + 1, agent, purpose, inputTokens, messageCount: 1, toolSteps: [] };
}

export function check(analysis: Analysis) {
  const rows: { area: string; title: string; pass: boolean; expected: unknown; actual: unknown }[] = [];
  function verify(area: "time" | "tools" | "context", title: string, expected: unknown, compute: () => unknown) {
    try {
      const actual = compute();
      rows.push({ area, title, pass: isDeepStrictEqual(actual, expected), expected, actual });
    } catch (error) {
      rows.push({ area, title, pass: false, expected, actual: error instanceof Error ? error.message : "计算中止" });
    }
  }
  verify("time", "没有区间时总长为零", 0, () => analysis.coveredMs([]));
  verify("time", "乱序区间含嵌套、重叠、相接、空档和零长度", 13, () => analysis.coveredMs(Object.freeze([
    { startMs: 7, endMs: 10 }, { startMs: 2, endMs: 4 }, { startMs: 0, endMs: 8 },
    { startMs: 10, endMs: 11 }, { startMs: 15, endMs: 17 }, { startMs: 20, endMs: 20 },
  ])));
  verify("time", "两条子任务同时等模型", 27678, () => analysis.coveredMs(structuredClone(review.requests)));
  verify("time", "三类区间一起去重，保留未覆盖的时间", 41018, () => analysis.coveredMs(structuredClone([
    ...review.requests, ...review.tools, ...review.approvals,
  ])));
  verify("tools", "相同工具读取不同文件", [], () => analysis.repeats(structuredClone(hello.tools)));
  verify("tools", "不要跨执行者、方法或参数组配对", [], () => analysis.repeats([
    call(2, "a", "read", 1), call(4, "b", "read", 1), call(6, "a", "write", 1), call(8, "a", "read", 2),
  ]));
  verify("tools", "每次都与最近一次相同调用配对，失败的尝试也算", [[2, 6], [6, 8]], () => analysis.repeats([
    { ...call(2, "a", "read", 1), outcome: "error" }, call(4, "b", "write", 2), call(6, "a", "read", 1), call(8, "a", "read", 1),
  ]));
  verify("tools", "文档修复中有两次读回和一次复查链接", [[12, 82], [14, 92], [60, 96]], () => analysis.repeats(structuredClone(review.tools)));
  verify("context", "只比较同一执行者、同一用途的相邻请求", { from: 2, to: 8, tokens: 12 }, () => analysis.largestJump([
    request(2, 6), request(4, 400, "b"), request(6, 1000, "a", "summary"), request(8, 18),
  ]));
  verify("context", "未知用量切断这一组的相邻比较，下降不算增长", null, () => analysis.largestJump([
    request(2, 15), request(4, null), request(6, 70), request(8, 50),
  ]));
  verify("context", "零是有效值，增量并列时保留最先出现的结果", { from: 2, to: 4, tokens: 12 }, () => analysis.largestJump([
    request(2, 0), request(4, 12), request(6, 24),
  ]));
  verify("context", "子任务返回前后的主任务输入增长", { from: 10, to: 58, tokens: 1671 }, () => analysis.largestJump(structuredClone(review.requests)));
  return rows;
}

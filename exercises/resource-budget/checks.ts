import { isDeepStrictEqual } from "node:util";
import { scenarios } from "./scenarios.ts";
import { simulate } from "./simulator.ts";
import { amount } from "./types.ts";
import type { Ledger, Limits, Policy, Request } from "./types.ts";

type Area = "reserve" | "refuse" | "settle" | "run";
export type Check = { area: Area; title: string; expected: unknown; actual: unknown; hint: string; pass: boolean };

// 三组小题使用给定的上一步结果，避免前一道题的错误掩盖当前问题。最后才组合完整策略。
export function check(policy: Policy) {
  const rows: Check[] = [];
  function verify(area: Area, title: string, expected: unknown, compute: () => unknown, hint: string) {
    try {
      const actual = compute();
      rows.push({ area, title, expected, actual, hint, pass: isDeepStrictEqual(actual, expected) });
    } catch (error) {
      rows.push({ area, title, expected, actual: error instanceof Error ? error.message : "计算中止", hint, pass: false });
    }
  }
  const request: Request = { kind: "model", purpose: "task", input: 6, maxOutput: 4 };
  const summary: Request = { ...request, purpose: "summary", input: 2, maxOutput: 3 };
  const limits: Limits = { requests: 3, tools: 1, deadlineMs: 20, tokens: 25, credits: 43 };
  const ledger: Ledger = { requests: 2, tools: 0, paid: amount(4, 1), held: amount(6, 4) };
  const next = amount(6, 4);
  const tool = { kind: "tool", name: "read_file" } satisfies Parameters<Policy["refuse"]>[3];

  verify("reserve", "输出上限为零，仍需预留输入", { tokens: 6, credits: 6 },
    () => policy.reserve({ ...request, maxOutput: 0 }), "输入同样消耗额度。");
  verify("reserve", "输入 6，允许最多输出 4", { tokens: 10, credits: 18 },
    () => policy.reserve(request), "输出每个 3 点。先看 types.ts 里的 amount。");
  verify("reserve", "零输入也可能有输出", { tokens: 2, credits: 6 },
    () => policy.reserve({ ...request, input: 0, maxOutput: 2 }), "上限来自请求，不能偷看未来的回执。");
  verify("reserve", "摘要同样占用两类额度", { tokens: 5, credits: 11 },
    () => policy.reserve(summary), "摘要也会发模型请求。");

  verify("refuse", "只剩一次请求，允许用完。摘要与主任务共用次数", [null, "REQUEST_LIMIT"], () => [
    policy.refuse(limits, ledger, 19, request, next),
    policy.refuse(limits, { ...ledger, requests: 3 }, 19, summary, amount(2, 3)),
  ], "达到上限后拒绝下一次，不提前阻止最后一次。");
  verify("refuse", "工具与模型各有次数上限", [null, "TOOL_LIMIT", null], () => [
    policy.refuse(limits, { ...ledger, requests: 3 }, 19, tool, amount(0, 0)),
    policy.refuse(limits, { ...ledger, tools: 1 }, 19, tool, amount(0, 0)),
    policy.refuse(limits, { ...ledger, tools: 1 }, 19, request, next),
  ], "工具失败也算一次尝试，工具和模型各看自己的次数。运行 node budget.ts run tools。");
  verify("refuse", "截止毫秒禁止启动任何新动作", ["DEADLINE", "DEADLINE"], () => [
    policy.refuse(limits, ledger, 20, tool, amount(0, 0)),
    policy.refuse(limits, { ...ledger, requests: 3 }, 21, request, next),
  ], "先查时间，再查次数。运行 node budget.ts run deadline。");
  verify("refuse", "5 已结算，10 在途，再申请 10 个 token", "TOKEN_LIMIT",
    () => policy.refuse({ ...limits, tokens: 24 }, ledger, 5, request, next), "未结算的请求仍占额度。运行 node budget.ts run tokens。");
  verify("refuse", "7 已结算，18 在途，再申请 18 点", "CREDIT_LIMIT",
    () => policy.refuse({ ...limits, credits: 42 }, ledger, 5, request, next), "把在途预留加回来。运行 node budget.ts run parallel 42。");
  verify("refuse", "点数上限与 token 上限分别生效", ["CREDIT_LIMIT", "TOKEN_LIMIT", "REQUEST_LIMIT"], () => {
    const tight = { ...limits, credits: 20 };
    const both = { ...tight, tokens: 20 };
    return [policy.refuse(tight, ledger, 5, request, next), policy.refuse(both, ledger, 5, request, next),
      policy.refuse(both, { ...ledger, requests: 3 }, 5, request, next)];
  }, "几项同时不足时，次数优先于 token，最后查点数。");

  verify("settle", "按实际用量结算，零值有效", [{ kind: "paid", actual: amount(6, 1) }, { kind: "paid", actual: amount(0, 0) }],
    () => [policy.settle(request, { source: "reported", input: 6, output: 1 }), policy.settle(request, { source: "reported", input: 0, output: 0 })],
    "检查 null，避免把 0 当成缺失。");
  verify("settle", "只上报一项时保持未决", [{ kind: "unknown" }, { kind: "unknown" }], () => [
    policy.settle(request, { source: "reported", input: 6, output: null }), policy.settle(request, { source: "reported", input: null, output: 1 }),
  ], "不完整就保留整笔预留。运行 node budget.ts run unknown。");
  verify("settle", "估算和未上报都不能确认支出", [{ kind: "unknown" }, { kind: "unknown" }], () => [
    policy.settle(request, { source: "estimated", input: 6, output: 1 }), policy.settle(request, { source: "unknown", input: null, output: null }),
  ], "只接纳 reported 且两项都有值的回执。");
  verify("settle", "输出超限时完整记账", { kind: "overrun", actual: amount(6, 5) },
    () => policy.settle(request, { source: "reported", input: 6, output: 5 }), "不能把实际支出裁到上限。运行 node budget.ts run overrun。");
  verify("settle", "总额够也要检查每一项的承诺", { kind: "overrun", actual: amount(7, 0) },
    () => policy.settle(request, { source: "reported", input: 7, output: 0 }), "分别核对输入量和最大输出量。");

  verify("run", "并行拒绝后继续收账，串行能完成", { blocked: "guide", requests: 2, paid: 16, held: 0, serial: 34, tools: 1 }, () => {
    const a = simulate(scenarios.parallel, policy);
    const b = simulate(scenarios.serial, policy);
    return { blocked: a.stop?.id, requests: a.ledger.requests, paid: a.ledger.paid.credits, held: a.ledger.held.credits,
      serial: b.ledger.paid.credits, tools: b.ledger.tools };
  }, "对比 parallel 和 serial 的第 5、9 毫秒。");
  verify("run", "四种独立上限", ["REQUEST_LIMIT", "TOOL_LIMIT", "DEADLINE", "TOKEN_LIMIT"],
    () => [scenarios.requests, scenarios.tools, scenarios.deadline, scenarios.tokens].map(s => simulate(s, policy).stop?.reason),
    "按顺序查看 requests、tools、deadline 和 tokens。");
  verify("run", "用量缺失与超出预留都停止，账本处理不同", { unknown: "USAGE_UNKNOWN", held: 18, paid: 25, overrun: "OVER_RESERVATION", actual: 13, tools: 0 }, () => {
    const a = simulate(scenarios.unknown, policy);
    const b = simulate(scenarios.overrun, policy);
    return { unknown: a.stop?.reason, held: a.ledger.held.credits, paid: a.ledger.paid.credits,
      overrun: b.stop?.reason, actual: b.ledger.paid.credits, tools: a.ledger.tools + b.ledger.tools };
  }, "分别运行 unknown 与 overrun。查明哪笔仍在预留，哪笔已据实入账。");
  return rows;
}

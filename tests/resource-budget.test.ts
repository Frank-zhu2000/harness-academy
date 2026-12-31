import { describe, expect, it } from "vitest";
import { policy } from "../exercises/resource-budget/reference.ts";
import { amount } from "../exercises/resource-budget/types.ts";
import type { Ledger, Limits, Request, Usage } from "../exercises/resource-budget/types.ts";

const limits: Limits = { requests: 3, tools: 1, deadlineMs: 20, tokens: 25, credits: 43 };
const book: Ledger = { requests: 2, tools: 0, paid: amount(4, 1), held: amount(6, 4) };
const job: Request = { kind: "model", purpose: "task", input: 6, maxOutput: 4 };
const tool = { kind: "tool", name: "read_file" } satisfies Parameters<typeof policy.refuse>[3];
const quoted = { tokens: 10, credits: 18 };

describe("启动前用同一份账本检查所有执行者", () => {
  it("按完整输入与最大输出同时预留 token 和点数", () => {
    expect(policy.reserve(job)).toEqual(quoted);
    expect(policy.reserve({ ...job, purpose: "summary", maxOutput: 0 })).toEqual({ tokens: 6, credits: 6 });
  });
  it("恰好够时放行，少一个 token 或一个点都要挡住", () => {
    expect(policy.refuse(limits, book, 19, job, quoted)).toBeNull();
    expect(policy.refuse({ ...limits, tokens: 24 }, book, 19, job, quoted)).toBe("TOKEN_LIMIT");
    expect(policy.refuse({ ...limits, credits: 42 }, book, 19, job, quoted)).toBe("CREDIT_LIMIT");
  });
  it("即使本次没有输出也要计一次请求，摘要没有额外额度", () => {
    expect(policy.refuse({ ...limits, requests: 2 }, book, 0, { ...job, purpose: "summary" }, quoted)).toBe("REQUEST_LIMIT");
    expect(policy.refuse({ ...limits, requests: 2 }, book, 0, { ...job, input: 0, maxOutput: 0 }, amount(0, 0))).toBe("REQUEST_LIMIT");
  });
  it("工具次数独立计，截止时刻优先于所有其他上限", () => {
    const full = { ...book, requests: 3 };
    expect(policy.refuse(limits, full, 19, tool, amount(0, 0))).toBeNull();
    expect(policy.refuse(limits, { ...full, tools: 1 }, 19, tool, amount(0, 0))).toBe("TOOL_LIMIT");
    expect(policy.refuse(limits, { ...full, tools: 1 }, 20, tool, amount(0, 0))).toBe("DEADLINE");
    expect(policy.refuse(limits, full, 21, job, quoted)).toBe("DEADLINE");
  });
  it("多种限制同时触发时先判断次数，再判断 token，最后判断点数", () => {
    const noRoom = { ...limits, credits: 0, tokens: 0 };
    expect(policy.refuse(noRoom, book, 2, job, quoted)).toBe("TOKEN_LIMIT");
    expect(policy.refuse(noRoom, { ...book, requests: 3 }, 2, job, quoted)).toBe("REQUEST_LIMIT");
  });
});

describe("回执按上报口径结算", () => {
  it("上报零和用量缺失不同，实际输出小于上限时只计实际用量", () => {
    expect(policy.settle(job, { source: "reported", input: 6, output: 1 })).toEqual({ kind: "paid", actual: { tokens: 7, credits: 9 } });
    expect(policy.settle(job, { source: "reported", input: 0, output: 0 })).toEqual({ kind: "paid", actual: { tokens: 0, credits: 0 } });
    expect(policy.settle(job, { source: "reported", input: 6, output: 4 })).toEqual({ kind: "paid", actual: quoted });
  });
  it("拒绝用估算或缺失字段产生确定支出", () => {
    const incomplete: Usage[] = [
      { source: "unknown", input: null, output: null }, { source: "estimated", input: 6, output: 2 },
      { source: "reported", input: 0, output: null }, { source: "reported", input: null, output: 0 },
    ];
    for (const usage of incomplete) expect(policy.settle(job, usage)).toEqual({ kind: "unknown" });
  });
  it("任一通道超过预留即如实入账，即使总数没有超限", () => {
    expect(policy.settle(job, { source: "reported", input: 7, output: 0 })).toEqual({ kind: "overrun", actual: { tokens: 7, credits: 7 } });
    expect(policy.settle(job, { source: "reported", input: 0, output: 5 })).toEqual({ kind: "overrun", actual: { tokens: 5, credits: 15 } });
    expect(policy.settle(job, { source: "reported", input: 6, output: 10 })).toEqual({ kind: "overrun", actual: { tokens: 16, credits: 36 } });
  });
});

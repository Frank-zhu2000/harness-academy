import { describe, expect, it } from "vitest";
import { simulate } from "../exercises/resource-budget/simulator.ts";
import { policy } from "../exercises/resource-budget/reference.ts";
import { scenarios } from "../exercises/resource-budget/scenarios.ts";
import type { Job, Policy, Scenario } from "../exercises/resource-budget/types.ts";

const parallel = scenarios.parallel;
function run(credits: number) {
  return simulate({ ...parallel, limits: { ...parallel.limits, credits } }, policy);
}

describe("共享预算与停止证据", () => {
  it("两名子任务同时到达时，先预留再启动，拒绝不扣次数，停止后仍收已发出的回执", () => {
    const result = run(36);
    expect(result.stop).toEqual({ reason: "CREDIT_LIMIT", id: "guide", atMs: 5 });
    expect(result.rows.map(r => [r.id, r.kind])).toEqual([
      ["plan", "reserved"], ["plan", "receipt"], ["intro", "reserved"], ["guide", "refused"], ["intro", "receipt"],
    ]);
    expect(result.rows[3]?.ledger).toEqual({ requests: 2, tools: 0, paid: { tokens: 5, credits: 7 }, held: { tokens: 10, credits: 18 } });
    expect(result.ledger).toEqual({ requests: 2, tools: 0, paid: { tokens: 12, credits: 16 }, held: { tokens: 0, credits: 0 } });
  });
  it("换顺序即可在 36 点内交付，两个并行请求必须有 43 点余量上限", () => {
    const serial = simulate(scenarios.serial, policy);
    expect(serial.stop).toBeNull();
    expect(serial.ledger).toEqual({ requests: 3, tools: 1, paid: { tokens: 22, credits: 34 }, held: { tokens: 0, credits: 0 } });
    expect(run(42).stop?.reason).toBe("CREDIT_LIMIT");
    const concurrent = run(43);
    expect(concurrent.stop).toBeNull();
    expect(concurrent.ledger).toEqual(serial.ledger);
    expect(concurrent.rows[3]?.ledger.held).toEqual({ tokens: 20, credits: 36 });
    expect(simulate({ ...scenarios.serial, limits: { ...parallel.limits, credits: 34 } }, policy).stop).toBeNull();
    expect(simulate({ ...scenarios.serial, limits: { ...parallel.limits, credits: 33 } }, policy).stop?.id).toBe("guide");
  });
  it("请求计数、工具尝试次数、token 与时钟能各自独立停止运行", () => {
    const calls = simulate(scenarios.requests, policy);
    expect(calls.stop).toEqual({ id: "guide", atMs: 7, reason: "REQUEST_LIMIT" });
    expect(calls.ledger.requests).toBe(2);
    expect(calls.rows[2]).toMatchObject({ id: "compress", request: { purpose: "summary" } });
    const tools = simulate(scenarios.tools, policy);
    expect(tools.rows[0]).toMatchObject({ kind: "tool", result: "failed" });
    expect(tools.stop?.reason).toBe("TOOL_LIMIT");
    expect(tools.ledger.tools).toBe(1);
    expect(simulate(scenarios.tokens, policy).stop?.reason).toBe("TOKEN_LIMIT");
    const time = simulate(scenarios.deadline, policy);
    expect(time.stop).toEqual({ id: "write", atMs: 20, reason: "DEADLINE" });
    expect(time.ledger.tools).toBe(1);
  });
  it("上报不完整时保留该笔额度，已发出的另一笔正常结算，写入没有执行", () => {
    const result = simulate(scenarios.unknown, policy);
    expect(result.stop).toEqual({ id: "intro", atMs: 9, reason: "USAGE_UNKNOWN" });
    expect(result.rows.some(row => row.id === "write")).toBe(false);
    expect(result.ledger).toEqual({ requests: 3, tools: 0, paid: { tokens: 15, credits: 25 }, held: { tokens: 10, credits: 18 } });
    expect(result.rows.at(-1)?.id).toBe("guide");
  });
  it("报超后如实显示，先前被拒绝的原因不能被后到回执覆盖", () => {
    const result = simulate(scenarios.overrun, policy);
    expect(result.stop?.reason).toBe("OVER_RESERVATION");
    expect(result.ledger.paid).toEqual({ tokens: 7, credits: 13 });
    expect(result.ledger.held).toEqual({ tokens: 0, credits: 0 });
    expect(result.ledger.tools).toBe(0);
    const mixed = simulate({ ...scenarios.unknown, limits: parallel.limits }, policy);
    expect(mixed.stop?.reason).toBe("CREDIT_LIMIT");
    expect(mixed.ledger.held.credits).toBe(18);
  });
  it("两个回执逆序到达也只释放自己的额度，输入清单无副作用", () => {
    const data = structuredClone(parallel);
    const reversed: Scenario = { limits: { ...parallel.limits, credits: 43 }, jobs: data.jobs.map(job =>
      job.id === "intro" && "receipt" in job ? { ...job, receipt: { ...job.receipt, atMs: 14 } } : job) };
    const outcome = simulate(reversed, policy);
    expect(outcome.rows[4]).toMatchObject({ id: "guide", kind: "receipt", ledger: { held: { credits: 18 }, paid: { credits: 25 } } });
    expect(outcome.ledger.paid.credits).toBe(34);
    expect(data).toEqual(parallel);
  });
  it("策略只见本次请求与当前占用，拿不到未来用量或其他调用的回执", () => {
    const observed: string[][] = [];
    const spy: Policy = { ...policy, refuse(...args) {
      observed.push(Object.keys(args[3]).sort());
      return policy.refuse(...args);
    } };
    simulate(parallel, spy);
    expect(observed).toHaveLength(3);
    for (const keys of observed) expect(keys).toEqual(["input", "kind", "maxOutput", "purpose"]);
  });
  it("边界与样本错误在动作开始前中止", () => {
    const first = parallel.jobs[0];
    if (!first || !("receipt" in first)) throw new Error("缺少第一笔请求");
    const bad: Job[] = [{ ...first, atMs: -1 }, { ...first, receipt: { ...first.receipt, atMs: 0 } },
      { ...first, action: { ...first.action, input: 0.2 } },
      { ...first, receipt: { ...first.receipt, usage: { ...first.receipt.usage, output: Number.NaN } } }];
    for (const job of bad) expect(() => simulate({ ...parallel, jobs: [job] }, policy)).toThrow();
    expect(() => simulate({ ...parallel, jobs: [first, first] }, policy)).toThrow();
    for (const credits of [-1, 1.5, Infinity, Number.MAX_SAFE_INTEGER]) expect(() => run(credits)).toThrow();
    expect(() => simulate({ ...parallel, jobs: [] }, policy)).not.toThrow();
  });
});

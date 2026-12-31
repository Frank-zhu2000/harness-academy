import { describe, expect, it } from "vitest";
import * as answer from "../exercises/retry-idempotency/reference.ts";
import * as starter from "../exercises/retry-idempotency/policy.ts";
import { compare, run, scenarios } from "../exercises/retry-idempotency/simulator.ts";

describe("重试和幂等 · 策略与独立事后核账", () => {
  it("错误策略把相同的超时都重发，丢回执时重复追加而丢请求时恰好成功", () => {
    expect(run("lost-ack", starter)).toMatchObject({ writes: 2, credits: 8, sends: 2, result: "R2" });
    expect(run("lost-write", starter)).toMatchObject({ writes: 1, credits: 4, sends: 2, result: "R1" });
    expect(run("late", starter)).toMatchObject({ writes: 2, credits: 8, result: "R1" });
  });
  it("两次发送的业务键才是自变量，原回执能复用，独立业务不能吞掉", () => {
    expect(compare(starter).same.writes).toBe(2);
    expect(compare(answer)).toEqual({
      same: { sends: 2, writes: 1, credits: 4, receipts: ["R1", "R1"] },
      fresh: { sends: 2, writes: 2, credits: 8, receipts: ["R1", "R2"] },
    });
  });
  it("查询不到不等于没有执行，重发的到达顺序不能改变总扣点", () => {
    for (const name of ["lost-write", "late", "unavailable"] satisfies Parameters<typeof run>[0][]) {
      expect(run(name, answer)).toMatchObject({ sentAt: [0, 10], result: "R1", writes: 1, credits: 4 });
    }
    expect(run("late", answer).events.at(-1)).toMatchObject({ time: 12, attempt: 1, kind: "reuse" });
    expect(run("lost-ack", answer)).toMatchObject({ sentAt: [0], result: "R1" });
  });
  it("排程以实际到达时刻核对。首发先于延后的重试提交时，应先复用首发回执", () => {
    const policy = { ...answer, afterTimeout: (state: Parameters<typeof answer.afterTimeout>[0]) => {
      const decision = answer.afterTimeout(state);
      return decision.kind === "retry" ? { ...decision, atMs: 15 } : decision;
    } };
    const report = run("late", policy);
    expect(report).toMatchObject({ sentAt: [0, 15], result: "R1", writes: 1, credits: 4 });
    expect(report.events.slice(-3)).toEqual([
      { time: 12, attempt: 1, kind: "commit", detail: "R1" },
      { time: 15, attempt: 2, kind: "send", detail: "K17" },
      { time: 15, attempt: 2, kind: "reuse", detail: "R1" },
    ]);
  });
  it("在途的结果仍待核对，不能显示为已确认", () => {
    expect(run("pending", answer)).toMatchObject({ sentAt: [0], result: "WAIT", writes: 1 });
    expect(run("overlap", answer)).toMatchObject({ sentAt: [0, 10], result: "WAIT", writes: 1 });
  });
  it("无承诺、超期、达到尝试上限、批准撤回各自停止", () => {
    expect(run("legacy", answer)).toMatchObject({ sends: 1, writes: 1, result: "NO_GUARANTEE" });
    expect(run("short-window", answer)).toMatchObject({ sends: 1, result: "NO_GUARANTEE" });
    expect(run("exhausted", answer)).toMatchObject({ sentAt: [0, 10, 25], result: "LIMIT", writes: 0 });
    expect(run("deadline", answer)).toMatchObject({ sends: 1, result: "DEADLINE", writes: 0 });
    expect(run("revoked", answer)).toMatchObject({ sends: 1, result: "APPROVAL", writes: 0 });
  });
  it("独立运行有界、可重放，事件顺序和服务端扣点都能复核", () => {
    for (const policy of [starter, answer]) {
      for (const scenario of scenarios) {
        const report = run(scenario, policy);
        expect(report).toEqual(run(scenario, policy));
        expect(report.sends).toBeLessThanOrEqual(3);
        expect(report.events.filter(row => row.kind === "commit")).toHaveLength(report.writes);
        expect(report.credits).toBe(report.writes * 4);
        const times = report.events.map(row => row.time);
        expect(times).toEqual([...times].sort((a, b) => a - b));
      }
    }
  });
});

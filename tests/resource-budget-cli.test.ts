import { describe, expect, it } from "vitest";
import { run } from "../exercises/resource-budget/cli.ts";
import { check } from "../exercises/resource-budget/checks.ts";
import { policy } from "../exercises/resource-budget/reference.ts";
import { policy as starter } from "../exercises/resource-budget/policy.ts";
import type { Policy } from "../exercises/resource-budget/types.ts";

function invoke(args: string[], strategy = policy) {
  const logs: string[] = [];
  const code = run(args, strategy, message => logs.push(message));
  return { code, text: logs.join("\n") };
}

describe("预算练习可独立完成与复核", () => {
  it("并行失败解释缺口，串行能核对末次结算，区分模拟决策与真实账单", () => {
    const blocked = invoke(["run", "parallel"]);
    expect(blocked.code).toBe(0);
    for (const phrase of ["教学点数", "不代表真实账单", "7 + 18 + 18 = 43", "上限 36", "还差 7 点", "CREDIT_LIMIT", "已结算 12 token / 16 点", "不再启动"]) {
      expect(blocked.text).toContain(phrase);
    }
    expect(blocked.text).not.toContain("check_links");
    const complete = invoke(["run", "serial"]);
    for (const phrase of ["check_links", "已结算 22 token / 34 点", "预留 0 token / 0 点", "排程完成"]) expect(complete.text).toContain(phrase);
    expect(invoke(["run", "parallel", "42"]).text).toContain("还差 1 点");
    expect(invoke(["run", "parallel", "43"]).text).toContain("排程完成");
    expect(invoke(["run", "serial", "0"]).text).toContain("CREDIT_LIMIT");
    expect(invoke(["run", "parallel"], starter).text).toContain("排程完成");
  });
  it("其他六种停止原因分别可见，不上传、不执行工具", () => {
    const reasons = { requests: "REQUEST_LIMIT", tools: "TOOL_LIMIT", deadline: "DEADLINE", tokens: "TOKEN_LIMIT", unknown: "USAGE_UNKNOWN", overrun: "OVER_RESERVATION" };
    for (const [key, reason] of Object.entries(reasons)) {
      const result = invoke(["run", key]);
      expect(result.code).toBe(0);
      expect(result.text).toContain(reason);
      expect(result.text).not.toContain("NaN");
    }
    const unknown = invoke(["run", "unknown"]);
    expect(unknown.text).toContain("输出未知");
    expect(unknown.text).toContain("预留 10 token / 18 点");
    expect(unknown.text).not.toContain("write_file");
    expect(invoke(["run", "overrun"]).text).toContain("已结算 7 token / 13 点");
    expect(invoke(["run", "deadline"]).text).toContain("20 ms");
  });
  it("输入错误退出 2，拒绝无效额度、隐藏属性与多余参数", () => {
    for (const args of [["check", "1"], ["run"], ["go", "serial"], ["run", "constructor"], ["run", "__proto__"],
      ["run", "bad"], ["run", "serial", "1", "2"], ["help", "extra"], ["run", "Parallel"],
      ...["-1", "3.5", " 3", "0x10", "1e2", "", "00", "1000000001", "43abc"].map(n => ["run", "parallel", n])]) {
      expect(invoke(args).code).toBe(2);
    }
    expect(invoke([]).text).toContain("node budget.ts");
    expect(invoke(["help"]).code).toBe(0);
  });
  it("只替换当前任务即可推进，实战检查会抓住组合错误", () => {
    const single = { ...starter, reserve: policy.reserve };
    const both = { ...single, refuse: policy.refuse };
    const scores = [starter, single, both, policy].map(p => check(p).filter(c => c.pass).length);
    expect(scores).toEqual([3, 6, 13, 18]);
    const first = invoke(["check"], starter);
    expect(first.code).toBe(1);
    for (const phrase of ["3 / 18", "reserve", "refuse", "settle", "node budget.ts run unknown", "预期"]) expect(first.text).toContain(phrase);
    expect(invoke(["check"])).toMatchObject({ code: 0 });
    expect(invoke(["check"]).text).toContain("18 / 18");
  });
  it("一处异常只影响相关检查，参考解后续仍可运行", () => {
    const broken: Policy = { ...policy, settle: () => { throw new Error("回执处理未完成"); } };
    const result = invoke(["check"], broken);
    expect(result.code).toBe(1);
    expect(result.text).toContain("回执处理未完成");
    expect(invoke(["run", "serial"], broken).code).toBe(1);
    expect(invoke(["check"]).code).toBe(0);
  });
});

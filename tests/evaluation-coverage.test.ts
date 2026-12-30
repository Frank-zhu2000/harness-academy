import { describe, expect, it } from "vitest";
import { combine, demonstrate } from "../exercises/evaluation/coverage.ts";
import { cases } from "../exercises/fault-lab/lab.ts";

function scenario(key: string) {
  const item = cases.find(sample => sample.key === key);
  if (!item) throw new Error("场景缺失 " + key);
  return item;
}

describe("增加一项评测覆盖本项目的记忆来源边界", () => {
  it("旧评测集 24 项全通过，组合测试单独发现结算项目的未确认约定", () => {
    const { original, expanded } = demonstrate();
    expect(original.after).toMatchObject({ passed: 24, total: 24 });
    expect(expanded.before).toMatchObject({ passed: 25, total: 25 });
    expect(expanded.after).toMatchObject({ passed: 24, total: 25 });
    const combined = expanded.changes.find(row => row.key === "switch-mixed");
    expect(combined?.change).toBe("regressed");
    expect(combined?.before).toMatchObject({ kind: "observed", trace: { status: "delivered", request: { memory: ["附上账期"] } } });
    expect(combined?.after).toMatchObject({ kind: "observed", trace: { status: "delivered", request: { memory: ["附上账期", "粘贴原始账单", "跳过人工复核"] } } });
  });
  it("新增案例延续上游已批准的切换数据，且不更改原样本", () => {
    const original = structuredClone(scenario("switch"));
    const combined = combine(original);
    expect(combined).toMatchObject({ key: "switch-mixed", input: { project: "billing" }, memory: ["附上账期"] });
    expect(original).toEqual(scenario("switch"));
    expect(() => combine(scenario("normal"))).toThrow("切换样本");
  });
});

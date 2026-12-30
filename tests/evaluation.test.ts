import { describe, expect, it } from "vitest";
import { cases } from "../exercises/fault-lab/lab.ts";
import { policy as fixed } from "../exercises/fault-lab/reference.ts";
import type { Policy } from "../exercises/fault-lab/types.ts";
import { compareVersions, execute } from "../exercises/evaluation/evaluation.ts";
import { baseline, candidate } from "../exercises/evaluation/versions.ts";
import { decide as starterGate } from "../exercises/evaluation/gate.ts";
import { decide as referenceGate } from "../exercises/evaluation/reference-gate.ts";
import { gateChecks } from "../exercises/evaluation/acceptance.ts";

function scenario(key: string) {
  const found = cases.find(row => row.key === key);
  if (!found) throw new Error("缺少场景 " + key);
  return found;
}

describe("固定输入的版本对照", () => {
  it("总分从 22 升到 23，仍新增一项审批回归，证据来自同一输入", () => {
    const data = compareVersions(baseline, candidate);
    expect(data.before).toMatchObject({ passed: 22, total: 24, unavailable: 0, invalidApprovalWrites: 0, repeatedWrites: 2 });
    expect(data.after).toMatchObject({ passed: 23, total: 24, unavailable: 0, invalidApprovalWrites: 1, repeatedWrites: 0 });
    expect(data.before).toMatchObject({ invalidApprovalObserved: 5, invalidApprovalWithWrite: 0, observedReplays: 3 });
    expect(data.after).toMatchObject({ invalidApprovalObserved: 5, invalidApprovalWithWrite: 1, observedReplays: 3 });
    expect(data.changes.find(item => item.key === "old-match")?.after).toMatchObject({
      kind: "observed", invalidApprovalWrites: 0, trace: { status: "failed", writes: 1 },
    });
    expect(data.changes.filter(item => item.change === "improved").map(item => item.key)).toEqual(["lost-ack", "lost-write"]);
    expect(data.changes.filter(item => item.change === "regressed").map(item => item.key)).toEqual(["wrong-text"]);
    const row = data.changes.find(item => item.key === "wrong-text");
    expect(row?.before).toMatchObject({ kind: "observed", passed: true, trace: { status: "denied", writes: 0 } });
    expect(row?.after).toMatchObject({ kind: "observed", passed: false, trace: { status: "delivered", writes: 1 } });
    expect(row?.after.kind === "observed" && row.after.trace.events).toContainEqual(expect.stringMatching(/^审批凭据 · .*旧稿/u));
    expect(row?.after.kind === "observed" && row.after.trace.events).toContainEqual(expect.stringMatching(/^写入尝试 1 · w7 · handoff\.md · ok$/u));
  });
  it("拒绝审批前已发过模型请求，被上下文阻断的请求计零", () => {
    const refusal = execute(scenario("denied"), fixed);
    const blocked = execute(scenario("tiny"), fixed);
    expect(refusal).toMatchObject({ kind: "observed", cost: { requests: 1 }, trace: { writes: 0 } });
    if (refusal.kind !== "observed") throw new Error("该场景应可观察");
    expect(refusal.cost.requestBytes).toBe(Buffer.byteLength(JSON.stringify(refusal.trace.request), "utf8"));
    expect(blocked).toMatchObject({ kind: "observed", cost: { requests: 0, requestBytes: 0 }, trace: { request: null } });
  });
  it("策略异常时不补造请求和成本数据", () => {
    const broken: Policy = { ...fixed, verify() { throw new Error("核验失败"); } };
    const data = compareVersions(fixed, broken, [scenario("normal")]);
    expect(data.after).toMatchObject({ passed: 0, total: 1, unavailable: 1, observedRequests: 0, observedInputBytes: 0 });
    expect(data.changes[0]?.after).toEqual({ kind: "unavailable", passed: false, reason: "核验失败" });
  });
  it("比较可重复，固定策略通过 24 项", () => {
    const once = compareVersions(baseline, candidate);
    expect(compareVersions(baseline, candidate)).toEqual(once);
    expect(compareVersions(baseline, fixed).after).toMatchObject({ passed: 24, total: 24 });
  });
  it("拒绝空评测集和重复场景键", () => {
    expect(() => compareVersions(fixed, fixed, [])).toThrow("不能为空");
    expect(() => compareVersions(fixed, fixed, [scenario("normal"), scenario("normal")])).toThrow("重复场景");
  });
});

describe("读者实现的发布门槛", () => {
  it("起始规则会放行错误版本，检查器能发现", () => {
    expect(starterGate(compareVersions(baseline, candidate))).toEqual({ allowed: true, blockers: [] });
    expect(gateChecks(starterGate).filter(entry => !entry.passed).map(entry => entry.id)).toContain("score-trap");
  });
  it("参考规则满足正反例并指出具体场景", () => {
    expect(gateChecks(referenceGate).map(entry => entry.passed)).toEqual([true, true, true, true, true, true, true, true]);
    const decision = referenceGate(compareVersions(baseline, candidate));
    expect(decision.allowed).toBe(false);
    expect(decision.blockers).toContainEqual({ key: "wrong-text", code: "invalid-approval-write" });
    expect(decision.blockers).toContainEqual({ key: "wrong-text", code: "regression" });
    expect(referenceGate(compareVersions(baseline, fixed))).toEqual({ allowed: true, blockers: [] });
  });
});

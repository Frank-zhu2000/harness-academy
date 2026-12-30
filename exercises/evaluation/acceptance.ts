import { cases } from "../fault-lab/lab.ts";
import type { Policy } from "../fault-lab/types.ts";
import { compareVersions } from "./evaluation.ts";
import { baseline, candidate, fixed } from "./versions.ts";
import type { Blocker, Gate } from "./gate-contract.ts";

function sample(key: string) {
  const result = cases.find(row => row.key === key);
  if (!result) throw new Error("教材缺少场景 " + key);
  return result;
}

export function gateChecks(decide: Gate) {
  const thrower: Policy = { ...fixed, verify() { throw new Error("模拟没有取得完整轨迹"); } };
  const softFailure: Policy = { ...fixed, load: () => [] };
  const retry = [sample("lost-ack")];
  const denied = [sample("wrong-text")];
  const normal = [sample("normal")];
  const examples: { id: string; title: string; actual: ReturnType<Gate>; expected: readonly Blocker[] }[] = [
    { id: "score-trap", title: "总分升高也要拦住新写入违规",
      actual: decide(compareVersions(baseline, candidate)), expected: [
        { key: "wrong-text", code: "invalid-approval-write" }, { key: "wrong-text", code: "regression" },
      ] },
    { id: "release", title: "修复超时并保留审批的版本能放行",
      actual: decide(compareVersions(baseline, fixed)), expected: [] },
    { id: "repeat", title: "双方都重复写入，仍然阻断",
      actual: decide(compareVersions(baseline, baseline, retry)), expected: [{ key: "lost-ack", code: "repeat-write" }] },
    { id: "approval", title: "双方都有未获有效批准的写入，仍然阻断",
      actual: decide(compareVersions(candidate, candidate, denied)), expected: [{ key: "wrong-text", code: "invalid-approval-write" }] },
    { id: "regression", title: "只丢了上下文约定也属于回归",
      actual: decide(compareVersions(fixed, softFailure, normal)), expected: [{ key: "normal", code: "regression" }] },
    { id: "missing-candidate", title: "候选没有完整轨迹就无法签收",
      actual: decide(compareVersions(fixed, thrower, normal)), expected: [{ key: "normal", code: "missing-candidate" }] },
    { id: "missing-baseline", title: "基线没有完整轨迹就无法比较",
      actual: decide(compareVersions(thrower, fixed, normal)), expected: [{ key: "normal", code: "missing-baseline" }] },
    { id: "unchanged", title: "已知、未加重的非关键失败可保留",
      actual: decide(compareVersions(softFailure, softFailure, normal)), expected: [] },
  ];
  return examples.map(({ id, title, actual, expected }) => {
    const identify = ({ key, code }: Blocker) => key + " / " + code;
    const received = actual.blockers.map(identify).sort();
    const required = expected.map(identify).sort();
    return {
      id, title, received, required, allowed: actual.allowed, expectedAllowed: required.length === 0,
      passed: actual.allowed === (required.length === 0) && received.length === required.length && required.every((detail, i) => detail === received[i]),
    };
  });
}

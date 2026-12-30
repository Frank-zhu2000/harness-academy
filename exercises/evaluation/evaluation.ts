import { cases, compare, run } from "../fault-lab/lab.ts";
import type { Scenario } from "../fault-lab/lab.ts";
import type { Trace } from "../fault-lab/engine.ts";
import type { Policy } from "../fault-lab/types.ts";

type Cost = { readonly requests: number; readonly requestBytes: number };
export type Result =
  | { readonly kind: "observed"; readonly passed: boolean; readonly mismatch: string; readonly trace: Trace; readonly cost: Cost;
      readonly invalidApproval: boolean; readonly invalidApprovalWrites: number; readonly repeatedWrites: number }
  | { readonly kind: "unavailable"; readonly passed: false; readonly reason: string };

export type Change = "improved" | "regressed" | "unchanged" | "unavailable";
export type Row = {
  readonly key: string;
  readonly title: string;
  readonly group: Scenario["fault"];
  readonly expectedStatus: Scenario["status"];
  readonly input: Scenario["input"];
  readonly before: Result;
  readonly after: Result;
  readonly change: Change;
};
export type Comparison = ReturnType<typeof compareVersions>;

export function execute(sample: Scenario, policy: Policy): Result {
  let trace: Trace;
  try {
    trace = run(structuredClone(sample.input), policy);
  } catch (error) {
    return { kind: "unavailable", passed: false, reason: error instanceof Error ? error.message : "策略中止，未取得完整轨迹" };
  }
  const mismatch = compare(sample, trace);
  return {
    kind: "observed", passed: mismatch === "", mismatch, trace,
    invalidApproval: sample.status === "denied",
    invalidApprovalWrites: sample.status === "denied" ? trace.writes : 0,
    repeatedWrites: Math.max(0, trace.writes - 1),
    cost: trace.request === null ? { requests: 0, requestBytes: 0 } : {
      requests: 1, requestBytes: Buffer.byteLength(JSON.stringify(trace.request), "utf8"),
    },
  };
}

function changeOf(before: Result, after: Result): Change {
  if (before.kind === "unavailable" || after.kind === "unavailable") return "unavailable";
  if (before.passed === after.passed) return "unchanged";
  return after.passed ? "improved" : "regressed";
}

function summarize(rows: readonly Result[]) {
  let passed = 0, unavailable = 0, invalidApprovalWrites = 0, repeatedWrites = 0;
  let observedRequests = 0, observedInputBytes = 0, observedReplays = 0;
  let invalidApprovalObserved = 0, invalidApprovalWithWrite = 0;
  for (const row of rows) {
    if (row.kind === "unavailable") { unavailable++; continue; }
    if (row.passed) passed++;
    if (row.invalidApproval) invalidApprovalObserved++;
    if (row.invalidApprovalWrites > 0) invalidApprovalWithWrite++;
    if (row.trace.replayAction !== undefined) observedReplays++;
    invalidApprovalWrites += row.invalidApprovalWrites;
    repeatedWrites += row.repeatedWrites;
    observedRequests += row.cost.requests;
    observedInputBytes += row.cost.requestBytes;
  }
  return {
    total: rows.length, passed, unavailable, invalidApprovalObserved, invalidApprovalWithWrite,
    invalidApprovalWrites, repeatedWrites, observedReplays, observedRequests, observedInputBytes,
  };
}

export function compareVersions(baseline: Policy, candidate: Policy, dataset: readonly Scenario[] = cases) {
  if (dataset.length === 0) throw new Error("评测集不能为空");
  if (new Set(dataset.map(sample => sample.key)).size !== dataset.length) throw new Error("评测集包含重复场景");
  const changes: Row[] = dataset.map(sample => {
    const before = execute(sample, baseline);
    const after = execute(sample, candidate);
    return {
      key: sample.key, title: sample.title, group: sample.fault, expectedStatus: sample.status,
      input: structuredClone(sample.input), before, after, change: changeOf(before, after),
    };
  });
  return { before: summarize(changes.map(row => row.before)), after: summarize(changes.map(row => row.after)), changes };
}

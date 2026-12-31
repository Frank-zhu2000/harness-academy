import type { Limits, Result, Usage } from "../resource-budget/types.ts";
import { policy as budgetPolicy } from "../resource-budget/reference.ts";
import { scenarios } from "../resource-budget/scenarios.ts";
import { simulate } from "../resource-budget/simulator.ts";
import type { Artifacts, RecoveryPolicy } from "./types.ts";

const { limits, jobs } = scenarios.parallel;
const final = simulate(scenarios.parallel, budgetPolicy);
const refused = final.rows.find(row => row.kind === "refused" && row.id === "guide");
if (!refused) throw new Error("样本缺少指南页拒绝记录");
const paused = { ...final, ledger: refused.ledger, rows: final.rows.filter(row => row.atMs <= refused.atMs) };
const unreported: Usage = { source: "reported", input: 6, output: null };
const unknown = simulate({ limits, jobs: jobs.map(job => job.id === "intro" && "receipt" in job
  ? { ...job, receipt: { ...job.receipt, usage: unreported } } : job) }, budgetPolicy);
const verified: Artifacts = { intro: "verified" };

interface Sample { run: Result; limits: Limits; time: number; artifacts: Artifacts }
const samples = {
  paused: { run: paused, limits, time: refused.atMs, artifacts: {} },
  settled: { run: final, limits, time: 10, artifacts: verified },
  tight: { run: final, limits: { ...limits, credits: 33 }, time: 10, artifacts: verified },
  unknown: { run: unknown, limits, time: 10, artifacts: verified },
  overrun: { run: simulate(scenarios.overrun, budgetPolicy), limits: scenarios.overrun.limits, time: 10, artifacts: {} },
  expired: { run: final, limits, time: limits.deadlineMs, artifacts: verified },
} satisfies Record<string, Sample>;

export function sampleName(name: string | undefined): keyof typeof samples | undefined {
  const names: readonly (keyof typeof samples)[] = ["paused", "settled", "tight", "unknown", "overrun", "expired"];
  return names.find(key => key === name);
}

export function makeRecoverySample(name: keyof typeof samples, policy: RecoveryPolicy) {
  const sample = samples[name];
  const id = "guide";
  return {
    time: sample.time, task: id, ledger: sample.run.ledger, cap: sample.limits.credits,
    notes: policy.handoff(sample.run, sample.artifacts),
    without: policy.resume(sample.limits, sample.run, { id, approvedFor: null, nowMs: sample.time }),
    withApproval: policy.resume(sample.limits, sample.run, { id, approvedFor: id, nowMs: sample.time }),
    started: sample.run.rows.some(row => row.kind === "reserved" && row.id === id),
  };
}

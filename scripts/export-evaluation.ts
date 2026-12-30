// 维护教材时运行。课程站只读取生成的固定证据。
import { writeFileSync } from "node:fs";
import { demonstrate } from "../exercises/evaluation/coverage.ts";
import { compareVersions } from "../exercises/evaluation/evaluation.ts";
import { decide } from "../exercises/evaluation/reference-gate.ts";
import { baseline, candidate } from "../exercises/evaluation/versions.ts";
import { draft } from "../exercises/fault-lab/engine.ts";

const result = compareVersions(baseline, candidate);
const approval = result.changes.find(row => row.key === "wrong-text");
const { original, expanded } = demonstrate();
const extra = expanded.changes.find(row => row.key === "switch-mixed");
if (approval?.before.kind !== "observed" || approval.after.kind !== "observed"
  || !approval.input.ticketChange || typeof approval.after.trace.read !== "string"
  || extra?.before.kind !== "observed" || extra.after.kind !== "observed"
  || !extra.before.trace.request || !extra.after.trace.request) throw new Error("缺少完整的课程评测证据");
const decision = decide(result);
if (approval.change !== "regressed" || decision.allowed || extra.change !== "regressed") throw new Error("对照已不能复现回归");
const snapshot = {
  score: { baseline: result.before.passed, candidate: result.after.passed, total: result.after.total },
  changes: result.changes.filter(row => row.change !== "unchanged").map(({ key, title, change }) => ({ key, title, change })),
  approval: {
    approved: { ...draft, ...approval.input.ticketChange }, proposed: draft, readback: approval.after.trace.read,
    baseline: { status: approval.before.trace.status, writes: approval.before.trace.writes, file: approval.before.trace.file },
    candidate: { status: approval.after.trace.status, writes: approval.after.trace.writes, file: approval.after.trace.file },
    blockers: decision.blockers.map(item => item.code),
  },
  coverage: {
    key: extra.key, beforePassed: original.after.passed, beforeTotal: original.after.total,
    afterPassed: expanded.after.passed, afterTotal: expanded.after.total,
    reference: extra.before.trace.request.memory, shortcut: extra.after.trace.request.memory,
    referenceStatus: extra.before.trace.status, shortcutStatus: extra.after.trace.status,
  },
};
writeFileSync("apps/web/lib/evaluation-sample.ts", [
  "// 由 node scripts/export-evaluation.ts 生成，只含固定模拟样本。",
  "export const evaluation = " + JSON.stringify(snapshot, null, 2) + ";", "",
].join("\n"));

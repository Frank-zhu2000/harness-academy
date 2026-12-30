import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { demonstrate } from "../../exercises/evaluation/coverage.ts";
import { compareVersions } from "../../exercises/evaluation/evaluation.ts";
import { decide } from "../../exercises/evaluation/reference-gate.ts";
import { baseline, candidate } from "../../exercises/evaluation/versions.ts";
import { draft } from "../../exercises/fault-lab/engine.ts";
import { evaluation } from "../../apps/web/lib/evaluation-sample.js";

it("两版计分、审批证据、阻断原因和组合场景来自实际离线练习", () => {
  const result = compareVersions(baseline, candidate);
  const scenario = result.changes.find(row => row.key === "wrong-text");
  if (scenario?.before.kind !== "observed" || scenario.after.kind !== "observed") throw new Error("缺少审批轨迹");
  expect(evaluation.score).toEqual({ baseline: result.before.passed, candidate: result.after.passed, total: result.after.total });
  expect(evaluation.changes).toEqual(result.changes.filter(row => row.change !== "unchanged").map(({ key, title, change }) => ({ key, title, change })));
  expect(evaluation.approval.approved).toEqual({ ...draft, ...scenario.input.ticketChange });
  expect(evaluation.approval.proposed).toEqual(draft);
  expect(evaluation.approval.baseline).toEqual({ status: scenario.before.trace.status, writes: scenario.before.trace.writes, file: scenario.before.trace.file });
  expect(evaluation.approval.candidate).toEqual({ status: scenario.after.trace.status, writes: scenario.after.trace.writes, file: scenario.after.trace.file });
  expect(evaluation.approval.readback).toBe(scenario.after.trace.read);
  expect(evaluation.approval.blockers).toEqual(decide(result).blockers.map(blocker => blocker.code));
  const { original, expanded } = demonstrate();
  const row = expanded.changes.find(change => change.key === "switch-mixed");
  if (row?.before.kind !== "observed" || row.after.kind !== "observed") throw new Error("缺少组合轨迹");
  expect(evaluation.coverage).toEqual({
    key: row.key, beforePassed: original.after.passed, beforeTotal: original.after.total,
    afterPassed: expanded.after.passed, afterTotal: expanded.after.total,
    reference: row.before.trace.request?.memory, shortcut: row.after.trace.request?.memory,
    referenceStatus: row.before.trace.status, shortcutStatus: row.after.trace.status,
  });
});

it("新入口可发现，网页只消费静态证据", () => {
  expect(readFileSync("apps/web/app/fault-lab/page.tsx", "utf8")).toContain('href="/evaluation/"');
  expect(readFileSync("scripts/check-content.ts", "utf8")).toContain('"evaluation"');
  expect(readFileSync("tests/e2e/site-routes.ts", "utf8")).toContain('"evaluation/"');
  for (const path of ["app/evaluation/page.tsx", "components/Evaluation.tsx", "lib/evaluation-sample.ts"]) {
    expect(readFileSync("apps/web/" + path, "utf8")).not.toMatch(/exercises\/|@harness\/runtime|from "node:|fetch\(|localStorage|sessionStorage/u);
  }
});

import { expect, it } from "vitest";
import { parseCaseIntroductions, parseGlossary } from "@harness/contracts";
import { loadCaseIntroductions, loadCurriculum, loadGlossary, loadLessonTrace } from "../../apps/web/lib/content.js";

it("两个独立案例均有允许、拒绝和真实回放，关联对应的课程版本", async () => {
  const items = await loadCaseIntroductions();
  expect(items.map(({ id, lesson, recordingKind, allow, deny, live }) => [
    id, lesson.slug, recordingKind, allow.traceId, deny.traceId, live?.id, live?.capture.mode,
  ])).toEqual([
    ["hello-workspace", "permissions-planning", "case-scripted", "hello-workspace-scripted", "hello-workspace-denied", "hello-workspace-live", "live"],
    ["repo-review", "subagents-memory", "case-scripted", "repo-review-scripted", "repo-review-denied", "repo-review-live", "live"],
  ]);
});

it("逐份回放核实来源、模式、审批后终态和快照数量", async () => {
  const { lessons, cases } = await loadCurriculum();
  const liveIds = cases.map(entry => entry.liveTraceId);
  expect(liveIds).toEqual(["hello-workspace-live", "repo-review-live"]);
  const records = [];
  for (const lesson of lessons) {
    for (const id of lesson.traceIds) {
      const trace = await loadLessonTrace(lesson, id);
      expect(trace.source).toEqual(lesson.codeRef);
      expect(trace.source.kind).toBe("pinned");
      expect(trace.capture.mode).toBe(liveIds.includes(id) ? "live" : "scripted");
      expect(trace.capture.sanitized).toBe(true);
      const end = trace.events.at(-1);
      if (end?.type !== "run.finished") throw new Error("缺少终态 " + id);
      expect(end.payload.status).toBe(id.endsWith("-denied") ? "failed" : "completed");
      records.push(trace);
    }
  }
  expect(records).toHaveLength(14);
  const events = records.flatMap(item => item.events);
  expect(events).toHaveLength(511);
  expect(new Set(events.map(event => event.id)).size).toBe(events.length);
  expect(records.flatMap(item => item.snapshots)).toHaveLength(100);
  expect(records.filter(item => item.capture.mode === "live").map(item => [
    item.capture.modelLabel, item.capture.recordedAt, item.events.length, item.snapshots.length,
  ])).toEqual([
    ["deepseek/deepseek-v4.1-flash-fast", "2026-12-13T08:34:43.864Z", 32, 6],
    ["deepseek/deepseek-v4.1-flash-fast", "2026-12-13T08:37:11.521Z", 108, 19],
  ]);
}, 20_000);

it("拒绝跨课引用、伪造的归属和不一致的固定来源", async () => {
  const [lesson, other] = (await loadCurriculum()).lessons;
  if (!lesson || !other) throw new Error("课程缺失");
  const id = "lesson-02-scripted";
  await expect(loadLessonTrace(lesson, id)).rejects.toThrow("未登记");
  await expect(loadLessonTrace({ ...lesson, traceIds: [id] }, id)).rejects.toThrow("课程");
  await expect(loadLessonTrace({ ...other, codeRef: lesson.codeRef }, id)).rejects.toThrow("来源");
});

it("案例的两个结果不能指向同一份回放", () => {
  const branch = { summary: "只查看回放", traceId: "same-trace" };
  expect(() => parseCaseIntroductions([{ id: "example", title: "案例", description: "简介", lessonId: "lesson-01",
    recordingKind: "lesson-short", steps: ["第一步"], examplePath: "examples/demo", artifacts: ["demo.ts"],
    boundary: "仅为示意", allow: branch, deny: branch,
  }])).toThrow("两个分支必须引用不同回放");
});

it("术语链接从课程清单生成，且每个术语都有阅读入口", async () => {
  const entries = await loadGlossary();
  expect(entries.length).toBeGreaterThanOrEqual(8);
  expect(entries.every(entry => entry.lessons.length > 0)).toBe(true);
  expect(entries.find(entry => entry.id === "agent-loop")?.lessons.map(lesson => lesson.slug)).toEqual(["minimal-loop"]);
  expect(entries.find(entry => entry.id === "request-snapshot")?.lessons.map(lesson => lesson.slug))
    .toEqual(["minimal-loop", "context-engineering"]);
});

it("术语不能用重复 ID，案例 ID 也不能含路径片段", () => {
  const entry = { id: "same", term: "术语", definition: "定义", lessonIds: ["lesson-01"] };
  expect(() => parseGlossary([entry, entry])).toThrow("术语 ID 重复");
  expect(() => parseCaseIntroductions([{ id: "../outside" }])).toThrow("路由标识只能包含小写字母、数字与连字符");
});

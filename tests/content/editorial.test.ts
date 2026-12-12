import { expect, it } from "vitest";
import { parseCaseIntroductions, parseGlossary } from "@harness/contracts";
import { loadCaseIntroductions, loadGlossary } from "../../apps/web/lib/content.js";

it("案例导读分别链接第三课短演示和已录制的脚本案例", async () => {
  const items = await loadCaseIntroductions();
  expect(items.map(({ id, lesson, recordingKind, allow, deny }) => [
    id, lesson.slug, recordingKind, allow.traceId, deny.traceId,
  ])).toEqual([
    ["hello-workspace", "permissions-planning", "lesson-short", "lesson-03-scripted", "lesson-03-denied"],
    ["repo-review", "subagents-memory", "case-scripted", "repo-review-scripted", "repo-review-denied"],
  ]);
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

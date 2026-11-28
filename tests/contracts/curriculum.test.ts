import { describe, expect, it } from "vitest";
import { parseCurriculum } from "@harness/contracts";

function curriculumFixture() {
  return {
    version: "1", cases: [], lessons: [{
      id: "lesson-01", slug: "minimal-loop", title: "最小循环", description: "理解模型与循环",
      order: 1, prerequisites: [], articlePath: "content/lessons/01-minimal-loop.mdx",
      codeRef: { kind: "draft", files: [] }, traceIds: ["lesson-01-scripted"], diffPath: "academy/diffs/lesson-01.diff",
    }],
  };
}

describe("课程清单契约", () => {
  it("草稿允许尚未登记课程", () => {
    expect(parseCurriculum({ version: "1", lessons: [], cases: [] }).lessons).toEqual([]);
  });

  it("保留课程、前置关系与未录制的真实案例", () => {
    const input = curriculumFixture();
    const first = input.lessons[0];
    if (!first) throw new Error("测试课程缺失");
    const lessons = [first, { ...first, id: "lesson-02", slug: "tools-events", order: 2,
      prerequisites: ["lesson-01"], traceIds: ["lesson-02-scripted"] }];
    const cases = [{ id: "hello-workspace", title: "生成文件", description: "练习审批", lessonId: "lesson-02",
      liveTraceId: null, scriptedTraceId: "hello-workspace-scripted" }];
    expect(parseCurriculum({ ...input, lessons, cases })).toEqual({ ...input, lessons, cases });
  });

  it.each([
    "../secret.mdx", "/absolute.mdx", "C:/private.mdx", "content/../secret.mdx", "content/./lesson.mdx",
    "content\\lesson.mdx", "content//lesson.mdx", "content/%2e%2e/secret.mdx", "https://example.com/lesson.mdx",
  ])("拒绝不安全的内容路径 %s", articlePath => {
    const input = curriculumFixture();
    expect(() => parseCurriculum({ ...input, lessons: input.lessons.map(lesson => ({ ...lesson, articlePath })) })).toThrow();
  });

  it("Diff 与源码路径使用同一安全规则", () => {
    const input = curriculumFixture();
    expect(() => parseCurriculum({ ...input, lessons: input.lessons.map(lesson => ({ ...lesson, diffPath: "../x.diff" })) })).toThrow();
    expect(() => parseCurriculum({ ...input, lessons: input.lessons.map(lesson => ({ ...lesson,
      codeRef: { kind: "draft", files: [{ path: "../../x.ts", sha256: "a".repeat(64) }] },
    })) })).toThrow();
  });

  it.each([
    { id: "lesson-01", slug: "other", order: 2 },
    { id: "lesson-02", slug: "minimal-loop", order: 2 },
    { id: "lesson-02", slug: "tools-events", order: 1 },
  ])("拒绝重复的课程 ID、slug 或顺序 %#", patch => {
    const input = curriculumFixture();
    const first = input.lessons[0];
    if (!first) throw new Error("测试课程缺失");
    expect(() => parseCurriculum({ ...input, lessons: [first, { ...first, ...patch }] })).toThrow();
  });

  it.each([{ prerequisites: ["missing"] }, { prerequisites: ["lesson-01"] }, { prerequisites: ["lesson-01", "lesson-01"] }])("拒绝缺失、自引用或重复的前置条件 %#", ({ prerequisites }) => {
    const input = curriculumFixture();
    expect(() => parseCurriculum({ ...input, lessons: input.lessons.map(lesson => ({ ...lesson, prerequisites })) })).toThrow();
  });

  it("拒绝循环或指向后续课程的前置条件", () => {
    const input = curriculumFixture();
    const first = input.lessons[0];
    if (!first) throw new Error("测试课程缺失");
    expect(() => parseCurriculum({ ...input, lessons: [
      { ...first, prerequisites: ["lesson-02"] },
      { ...first, id: "lesson-02", slug: "tools-events", order: 2, prerequisites: ["lesson-01"] },
    ] })).toThrow();
  });

  it("拒绝不存在的案例课程或重复案例 ID", () => {
    const input = curriculumFixture();
    const entry = { id: "hello-workspace", title: "案例", description: "案例说明", lessonId: "missing",
      liveTraceId: null, scriptedTraceId: "hello-scripted" };
    expect(() => parseCurriculum({ ...input, cases: [entry] })).toThrow();
    expect(() => parseCurriculum({ ...input, cases: [
      { ...entry, lessonId: "lesson-01" }, { ...entry, lessonId: "lesson-01" },
    ] })).toThrow();
  });

  it("拒绝可穿越路由的 slug 与重复轨迹引用", () => {
    const input = curriculumFixture();
    expect(() => parseCurriculum({ ...input, lessons: input.lessons.map(lesson => ({ ...lesson, slug: "../x" })) })).toThrow();
    expect(() => parseCurriculum({ ...input, lessons: input.lessons.map(lesson => ({ ...lesson,
      traceIds: ["lesson-01-scripted", "lesson-01-scripted"],
    })) })).toThrow();
  });

  it("拒绝未知版本与未声明字段", () => {
    expect(() => parseCurriculum({ ...curriculumFixture(), version: "2" })).toThrow();
    expect(() => parseCurriculum({ ...curriculumFixture(), execute: "禁止" })).toThrow();
  });
});

import { expect, it } from "vitest";
import { loadCurriculum, loadStudyGuide } from "../../apps/web/lib/content.js";
import { lessonExperiment } from "../../apps/web/lib/experiments.js";

it("从课程自己的固定记录提取五组交互证据，快照和另一次会话各自独立", async () => {
  const { lessons } = await loadCurriculum();
  const groups = await Promise.all(
    lessons.slice(1).map(async lesson => {
      const guide = await loadStudyGuide(lesson);
      if (!guide) throw new Error("缺少讲解");
      const example = await lessonExperiment(lesson, guide.trace);
      for (const item of example.options) for (const ref of item.refs) expect(lesson.traceIds).toContain(ref.id);
      return example.options;
    }),
  );
  expect(groups.map(g => g.length)).toEqual([2, 2, 3, 4, 4]);
  expect(groups[0]?.[0]?.raw).toContain("request.md");
  expect(groups[1]?.[1]?.raw).toContain("APPROVAL_DENIED");
  expect(groups[2]?.[2]?.rows.map(r => r[2])).toEqual([31339, 27754, 21519]);
  expect(groups[3]?.[3]?.raw).toContain("HOOK_DENIED");
  expect(groups[4]?.[3]?.refs.at(-1)).toMatchObject({ id: "lesson-06-next-session", step: 2 });
});

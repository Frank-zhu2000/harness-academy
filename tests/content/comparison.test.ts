import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { loadCurriculum, loadLessonTrace, loadStudyGuide } from "../../apps/web/lib/content.js";
import { buildComparison } from "../../apps/web/lib/comparison.js";
import { required } from "../../apps/web/lib/evidence.js";
import { inspectMarkdown } from "../../scripts/content-markdown.js";

async function fixture(order: number) {
  const lesson = required((await loadCurriculum()).lessons[order - 1], "课程");
  const guide = await loadStudyGuide(lesson);
  if (!guide) throw new Error("缺少课程");
  const traces = new Map((await Promise.all(lesson.traceIds.map(id => loadLessonTrace(lesson, id)))).map(t => [t.id, t]));
  return { course: guide.course, traces, build: () => buildComparison(lesson, guide.course, traces) };
}

it("仅第四、六课在动手练习单独提供无参数对照，答案区、嵌套与带属性写法不能替代", async () => {
  const locate = (s: string) => inspectMarkdown(s).components.filter(c => c.name === "Comparison").map(c => c.inExercise);
  const start = '<h2 id="exercise">动手练习</h2>\n\n';
  for (const lesson of (await loadCurriculum()).lessons) {
    expect(locate(await readFile(lesson.articlePath, "utf8"))).toEqual([4, 6].includes(lesson.order) ? [true] : []);
  }
  for (const article of [`## 答案要点

<Comparison />`, start + '<Comparison id="a" />', start + `<details>

<Comparison />

</details>`, start + "<Comparison>抄写</Comparison>"])
    expect(locate(article)).toEqual([false]);
});

it("清理后相差一个字符，宿主是否摘要与固定脚本验收分别取证", async () => {
  const { build, course, traces } = await fixture(4);
  const result = build();
  expect(result.rows.map(r => r.label)).toEqual(["24,000", "27,753", "27,754", "40,000"]);
  expect(result.rows.map(r => r.detail)).toEqual([
    expect.stringMatching(/1 次摘要.*21,519.*completed/), expect.stringMatching(/1 次摘要.*21,519.*completed/),
    expect.stringMatching(/0 次摘要.*27,754.*MODEL_REFUSAL/), expect.stringMatching(/0 次摘要.*27,754.*MODEL_REFUSAL/),
  ]);
  expect(result.links.map(l => l.step)).toEqual([14, 18]);
  expect(result.choices.filter(c => c.correct)).toHaveLength(1);
  const source = required(course.files.find(f => f.path.endsWith("models/lesson-04.ts")), "固定脚本");
  const original = source.text;
  source.text = source.text.replace('message.source === "summary"', 'message.source === "tool"');
  expect(build).toThrow(/源码/);
  source.text = original;
  const t = required(traces.get("lesson-04-scripted"), "回放");
  const clean = t.events[13];
  if (clean?.type !== "context.changed") throw new Error("清理缺失");
  const snap = required(t.snapshots.find(s => s.id === clean.payload.afterSnapshotId), "候选");
  required(snap.messages[0], "指令").content += "x";
  expect(build).toThrow(/清理/);
});

it("A 初次、A 复用、B 另起都检查主任务与两个子任务，回放只指向已录制的组", async () => {
  const { build, traces } = await fixture(6);
  const result = build();
  expect(result.rows.map(r => r.label)).toEqual(["A · 首次", "A · 复用", "B · 空目录"]);
  expect(result.rows.map(r => r.detail)).toEqual([expect.stringMatching(/主任务 0.*子任务 0.*确认 1/),expect.stringMatching(/主任务 1.*子任务 0.*确认 0/),expect.stringMatching(/主任务 0.*子任务 0.*确认 1/)]);
  expect(result.choices.filter(c => c.correct)).toHaveLength(1);
  expect(result.links.map(l => [l.id, l.step])).toEqual([["lesson-06-scripted", 38],["lesson-06-next-session", 2],["lesson-06-next-session", 9],["lesson-06-next-session", 10]]);
  const next = required(traces.get("lesson-06-next-session"), "复用");
  const record = next.events[24];
  if (record?.type !== "model.requested") throw new Error("第二次子请求缺失");
  const child = required(next.snapshots.find(s => s.id === record.payload.snapshotId), "后续子请求");
  required(child.messages[0], "第一条").source = "memory";
  expect(build).toThrow(/子任务/);
  traces.delete(next.id);
  expect(build).toThrow(/录制/);
});

it("对照说明区分终端回执、审批和脚本拒绝的来源", async () => {
  const { lessons } = await loadCurriculum();
  const article = (n: number) => readFile(required(lessons[n - 1], "课程").articlePath, "utf8");
  const instructions = (await article(6)).split("<Comparison />")[1];
  expect(instructions).toMatch(/state-b[\s\S]*MEMORY_ACCEPTED[\s\S]*proposed[\s\S]*accepted[\s\S]*memory\.ts/);
  expect(await article(4)).toMatch(/脚本返回 .refusal.[^。]*内核[^。]*MODEL_REFUSAL/);
  expect((await fixture(6)).build().reading).toContain("extensions/memory.ts 第 70 行");
});

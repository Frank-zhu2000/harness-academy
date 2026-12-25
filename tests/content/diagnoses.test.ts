import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { loadCurriculum, loadLessonTrace, loadStudyGuide } from "../../apps/web/lib/content.js";
import { buildDiagnoses } from "../../apps/web/lib/diagnoses.js";
import { required } from "../../apps/web/lib/experiments.js";
import { inspectMarkdown } from "../../scripts/content-markdown.js";

it("诊断入口只接受失败与边界的独立空标签，代码里的示例不能充当练习", () => {
  const header = '<h2 id="limits">失败与边界</h2>\n\n';
  const slot = (body: string) =>
    inspectMarkdown(body).components.filter(c => c.name === "Diagnosis" && c.inLimits);
  expect(slot(header + "<Diagnosis />")).toHaveLength(1);
  for (const body of [
    "<Diagnosis />",
    header + '<Diagnosis traceId="other" />',
    header + "<Diagnosis>代填答案</Diagnosis>",
    header + "<details>\n\n<Diagnosis />\n\n</details>",
    header + "`<Diagnosis />`",
    header + "## 动手练习\n\n<Diagnosis />",
  ])
    expect(slot(body)).toHaveLength(0);
});

async function material(order: number) {
  const lesson = required((await loadCurriculum()).lessons[order - 1], "测试课程");
  const guide = await loadStudyGuide(lesson);
  if (!guide) throw new Error("讲解缺失");
  const recordings = new Map(
    (await Promise.all(lesson.traceIds.map(id => loadLessonTrace(lesson, id)))).map(t => [t.id, t]),
  );
  return { lesson, guide, recordings };
}

it("六课在失败与边界提供七道诊断，每个步骤、源码与标注都能回到登记版本", async () => {
  const ids: string[] = [];
  for (let order = 1; order <= 6; order++) {
    const { lesson, guide, recordings } = await material(order);
    const article = inspectMarkdown(await readFile(lesson.articlePath, "utf8"));
    expect(article.components.filter(c => c.name === "Diagnosis").map(c => c.inLimits)).toEqual([true]);
    const items = buildDiagnoses(lesson, guide.course, guide.notes, recordings);
    expect(items).toHaveLength(order === 6 ? 2 : 1);
    for (const item of items) {
      ids.push(item.id);
      expect(item.choices).toHaveLength(3);
      expect(item.choices.filter(option => option.correct)).toHaveLength(1);
      expect(new Set(item.choices.map(option => option.feedback)).size).toBe(3);
      expect(item.evidence.length).toBeGreaterThanOrEqual(3);
      for (const e of item.evidence) {
        const t = required(recordings.get(e.traceId), "本课录制");
        expect(t.events[e.step - 1]?.type).toBe(e.kind);
        expect(e.mode).toBe(t.capture.mode);
      }
      const source = item.source;
      expect(source.tag).toBe("course-v1-0" + order);
      const file = required(
        guide.course.files.find(f => f.path === source.path),
        "固定源码",
      );
      expect(source.code).toBe(file.text.split(/\r?\n/u)[source.line - 1]?.trim());
      expect(
        guide.notes.excerpts.find(x => x.anchorId === source.anchor)?.annotations.find(a => a.line === source.line)
          ?.note,
      ).toBe(source.note);
    }
  }
  expect(ids).toEqual(["scope", "timing", "approval", "budget", "hooks", "delegation", "memory"]);
}, 20_000);

it("审批拒绝与另一次真实写入使用各自的录制和调用编号", async () => {
  const { lesson, guide, recordings } = await material(3);
  const build = () => buildDiagnoses(lesson, guide.course, guide.notes, recordings);
  expect(build()[0]?.evidence.map(e => [e.traceId, e.step])).toEqual([
    ["hello-workspace-denied", 15],
    ["hello-workspace-denied", 22],
    ["hello-workspace-denied", 23],
    ["hello-workspace-live", 25],
  ]);
  const t = required(recordings.get("hello-workspace-denied"), "拒绝分支");
  const denial = t.events[21];
  if (denial?.type !== "approval.resolved") throw new Error("确认缺失");
  denial.payload.decision = "allow";
  expect(build).toThrow(/审批/);
});

it("上下文诊断从快照重新计数，不能复用相邻一步或把清理误作摘要", async () => {
  const { lesson, guide, recordings } = await material(4);
  const build = () => buildDiagnoses(lesson, guide.course, guide.notes, recordings);
  const text = build()[0]
    ?.evidence.map(e => e.detail)
    .join(" ");
  for (const count of ["31,339", "27,754", "21,519"]) expect(text).toContain(count);
  const t = required(recordings.get(guide.trace.id), "主回放");
  const action = t.events[13];
  if (action?.type !== "context.changed") throw new Error("清理事件缺失");
  action.payload.afterSnapshotId = action.payload.beforeSnapshotId;
  expect(build).toThrow(/清理/);
});

it("记忆预测题必须引用保存事件，并且能与新会话的首次请求配对", async () => {
  const { lesson, guide, recordings } = await material(6);
  const build = () => buildDiagnoses(lesson, guide.course, guide.notes, recordings);
  const question = required(guide.notes.questions.find(q => q.id === "memory"), "记忆预测题");
  const proof = build().find(d => d.id === question.id)?.evidence;
  expect(proof?.find(e => e.kind === "memory.updated")).toMatchObject({ traceId: guide.trace.id, step: question.step });
  expect(proof?.find(e => e.traceId !== guide.trace.id)).toMatchObject({ traceId: "lesson-06-next-session", step: 2 });
  question.step = 38;
  expect(build).toThrow(/记忆预测题/);
});

it("拒绝错误的工具关联，以及把其他会话的记忆当成本次提议", async () => {
  const { lesson, guide, recordings } = await material(6);
  const build = () => buildDiagnoses(lesson, guide.course, guide.notes, recordings);
  expect(build()[1]?.evidence.map(e => e.step)).toEqual([36, 38, 2]);
  const other = required(recordings.get("lesson-06-next-session"), "新会话");
  const saved = other.snapshots.flatMap(s => s.messages).find(m => m.source === "memory");
  if (!saved) throw new Error("没有记忆消息");
  const text = saved.content;
  saved.content = "不同项目的历史约定";
  expect(build).toThrow(/记忆/);
  saved.content = text;
  const task = required(recordings.get("repo-review-denied"), "案例拒绝");
  const result = task.events[46];
  if (result?.type !== "tool.finished") throw new Error("缺少写入结果");
  result.payload.callId = "different-call";
  expect(build).toThrow(/调用/);
});

it("后置钩子不能掩盖没有匹配工具结果的记录，源码引用也不能漂移", async () => {
  const { lesson, guide, recordings } = await material(5);
  const build = () => buildDiagnoses(lesson, guide.course, guide.notes, recordings);
  const t = required(recordings.get(guide.trace.id), "主回放");
  const hook = t.events[18];
  if (hook?.type !== "hook.resolved") throw new Error("后置观察缺失");
  const original = hook.payload.callId;
  hook.payload.callId = "unrelated";
  expect(build).toThrow(/钩子/);
  hook.payload.callId = original;
  guide.notes.excerpts = guide.notes.excerpts.filter(e => e.anchorId !== "after-hook");
  expect(build).toThrow(/源码/);
});

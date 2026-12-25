import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { loadCurriculum, loadLessonTrace } from "../../apps/web/lib/content.js";
import { eventAt, required } from "../../apps/web/lib/evidence.js";
import { buildSelfCheck, reviewIds } from "../../apps/web/lib/self-check.js";
import { inspectMarkdown } from "../../scripts/content-markdown.js";

async function material() {
  const { lessons } = await loadCurriculum();
  const traces = await Promise.all(reviewIds.map(id => {
    const lesson = required(lessons.find(item => item.traceIds.includes(id)), id);
    return loadLessonTrace(lesson, id);
  }));
  return { lessons, traces: new Map(traces.map(t => [t.id, t])) };
}

describe("课后自测", () => {
  it("三个主题换情境复测，每项有独立解释并可回到对应课文和回放", async () => {
    const { lessons, traces } = await material();
    const topics = buildSelfCheck(traces);
    expect(topics.map(t => t.title)).toEqual(["工具结果", "写入审批", "跨会话记忆"]);
    const items = [...topics.map(t => t.first), ...topics.map(t => t.second)];
    expect(new Set(items.map(q => q.prompt)).size).toBe(6);
    expect(new Set(items.map(q => q.scene)).size).toBe(6);
    expect(items.map(q => q.options.findIndex(c => c.correct))).toEqual([1, 2, 0, 2, 0, 1]);
    expect(new Set(items.flatMap(q => q.options.map(option => option.feedback))).size).toBe(18);
    for (const question of items) {
      expect(question.options.filter(c => c.correct)).toHaveLength(1);
      expect(new Set(question.options.map(c => c.text)).size).toBe(3);
      const note = question.lesson;
      const lesson = required(lessons.find(l => l.slug === note.slug), note.slug);
      const article = inspectMarkdown(await readFile(lesson.articlePath, "utf8"));
      expect(article.ids.has(note.anchor)).toBe(true);
      expect(question.evidence.length).toBeGreaterThan(0);
      for (const e of question.evidence) {
        const trace = required(traces.get(e.id), e.id);
        expect(trace.lessonId).toBe(lesson.id);
        expect(trace.source).toEqual(lesson.codeRef);
        expect(trace.events[e.step - 1]?.type).toBe(e.kind);
      }
    }
  });

  it("不能把回放里出现的正文当成已发出的工具消息", async () => {
    const { traces } = await material();
    const trace = required(traces.get("lesson-01-scripted"), "第一课");
    eventAt(trace, 5, "tool.finished").payload.content = "另一份内容";
    expect(() => buildSelfCheck(traces)).toThrow(/工具/);
  });

  it("列目录与读文件不能错配调用编号", async () => {
    const { traces } = await material();
    const trace = required(traces.get("lesson-02-scripted"), "第二课");
    eventAt(trace, 7, "tool.finished").payload.callId = "list-root";
    expect(() => buildSelfCheck(traces)).toThrow(/工具/);
  });

  it("写入拒绝分支必须有与本次申请配对的拒绝决定", async () => {
    const { traces } = await material();
    const trace = required(traces.get("lesson-03-denied"), "第三课");
    eventAt(trace, 22, "approval.resolved").payload.approvalId = eventAt(trace, 15, "approval.resolved").payload.approvalId;
    expect(() => buildSelfCheck(traces)).toThrow(/审批/);
  });

  it("写入成功后还要核对读回正文", async () => {
    const { traces } = await material();
    const trace = required(traces.get("lesson-03-scripted"), "第三课");
    eventAt(trace, 27, "tool.finished").payload.content = "旧版代码";
    expect(() => buildSelfCheck(traces)).toThrow(/读回/);
  });

  it.each(["正文多一行", "路径不同"])("不能接受与读回不符的写入申请 · %s", async reason => {
    const { traces } = await material();
    const trace = required(traces.get("lesson-03-scripted"), "第三课");
    const approval = eventAt(trace, 21, "approval.requested").payload.approval;
    approval.summary = reason === "正文多一行"
      ? approval.summary + "// 末尾还有一行\n"
      : approval.summary.replace("路径：hello.ts", "路径：other.ts");
    expect(() => buildSelfCheck(traces)).toThrow(/读回/);
  });

  it("子任务即使没有记忆，也必须与题面列出的来源一致", async () => {
    const { traces } = await material();
    const trace = required(traces.get("lesson-06-next-session"), "新会话");
    const id = eventAt(trace, 9, "model.requested").payload.snapshotId;
    const child = required(trace.snapshots.find(s => s.id === id), "子任务");
    child.messages.pop();
    expect(() => buildSelfCheck(traces)).toThrow(/子任务/);
  });

  it("新会话加载的必须是上一次保存的同一条约定", async () => {
    const { traces } = await material();
    const trace = required(traces.get("lesson-06-scripted"), "第六课");
    eventAt(trace, 36, "memory.updated").payload.text = "另一条约定";
    expect(() => buildSelfCheck(traces)).toThrow(/记忆/);
  });

  it("不能把主任务的记忆消息计入只读子任务", async () => {
    const { traces } = await material();
    const trace = required(traces.get("lesson-06-next-session"), "新会话");
    const messages = (step: number) => required(
      trace.snapshots.find(s => s.id === eventAt(trace, step, "model.requested").payload.snapshotId), "请求",
    ).messages;
    messages(9).push(required(messages(2).find(m => m.source === "memory"), "约定"));
    expect(() => buildSelfCheck(traces)).toThrow(/子任务/);
  });
});

import type { CourseBundle, Lesson, PublicTrace } from "@harness/contracts";
import { selectSnapshot } from "@harness/core/replay";
import { eventAt, required } from "./evidence.js";

export interface Comparison {
  title: string;
  setup: string;
  choices: { text: string; feedback: string; correct: boolean }[];
  column: string;
  rows: { label: string; detail: string }[];
  reading: string;
  caption: string;
  links: { id: string; step: number; label: string }[];
}

function check(ok: boolean, what: string) {
  if (!ok) throw new Error("对照实验无法核实" + what);
}

function line(course: CourseBundle, path: string, at: number, needle: string) {
  const source = required(course.files.find(f => f.path === path), "实验源码");
  check(source.text.split(/\r?\n/u)[at - 1]?.includes(needle) === true, "源码 " + path + " L" + at);
}

function request(t: PublicTrace, n: number) {
  const e = eventAt(t, n, "model.requested");
  const s = selectSnapshot(t, e.payload.requestId);
  check(s.id === e.payload.snapshotId, "请求快照");
  return s.messages;
}

function boundary(course: CourseBundle, t: PublicTrace): Comparison {
  line(course, "packages/core/src/context.ts", 81, "<= options.hardLimit");
  line(course, "packages/runtime/src/models/lesson-04.ts", 31, 'message.source === "summary"');
  const cleared = eventAt(t, 14, "context.changed").payload;
  const length = (id: string) => {
    const { messages, tools } = required(t.snapshots.find(s => s.id === id), "清理快照");
    return JSON.stringify({ messages, tools }).length;
  };
  const size = length(cleared.afterSnapshotId);
  const last = eventAt(t, 18, "model.requested").payload;
  check(cleared.strategy === "clear" && size === 27754 && length(last.snapshotId) === 21519 &&
    request(t, 18).some(m => m.source === "summary"), "清理前后的字符预算");
  // 只有原始上限有公开回放。其余三行是同标签下只改 hardLimit 的脚本实测。
  const observations = [
    { limit: 24000, summaries: 1, sent: 21519, outcome: "completed" },
    { limit: 27753, summaries: 1, sent: 21519, outcome: "completed" },
    { limit: 27754, summaries: 0, sent: 27754, outcome: "MODEL_REFUSAL" },
    { limit: 40000, summaries: 0, sent: 27754, outcome: "MODEL_REFUSAL" },
  ];
  return {
    title: "多给一个字符，脚本就能完成吗？",
    setup: "清理后还剩 27,754 个字符。只把硬上限从 27,753 提到 27,754，凭预算能断定什么？",
    choices: [
      { text: "正好达到上限，两次都要发起摘要。", feedback: "沿着小于等于的分支走一遍。正好放得下时，宿主直接交回清理后的消息。", correct: false },
      { text: "第二次可以省去摘要，能否完成还得看脚本。", feedback: "预算决定能发出哪份请求。固定脚本还会检查请求里有没有 summary 来源。", correct: true },
      { text: "第二次能装下全部消息，任务一定成功。", feedback: "请求确实发出去了。脚本收到请求后还要验收摘要，两个判断发生在不同位置。", correct: false },
    ],
    column: "硬上限",
    rows: observations.map(({ limit, summaries, sent, outcome }) => ({
      label: limit.toLocaleString("zh-CN"),
      detail: summaries + " 次摘要 · " + sent.toLocaleString("zh-CN") + " 个字符 · " + outcome,
    })),
    reading: "先看 packages/core/src/context.ts 第 81 行，再看 packages/runtime/src/models/lesson-04.ts 第 31 行。少了 summary，固定脚本主动拒绝完成。这个条件只属于本课脚本。",
    caption: "字符数按末次任务请求中消息与工具定义的 JSON 长度计算。回放采用原上限 24,000。",
    links: [{ id: t.id, step: 14, label: "清理记录" }, { id: t.id, step: 18, label: "摘要后的请求" }],
  };
}

function isolation(course: CourseBundle, first: PublicTrace, next: PublicTrace): Comparison {
  const path = "packages/runtime/src/runtime-06.ts";
  line(course, path, 21, "await store.load()");
  line(course, path, 50, "tools: childTools");
  line(course, path, 72, "maxSteps: 20, memories");
  line(course, "packages/runtime/src/extensions/memory.ts", 70, "existing.includes(text)");
  const saved = eventAt(first, 36, "memory.updated").payload;
  check(saved.status === "accepted" && request(first, 38).at(-1)?.source === "tool", "保存回执");
  for (const t of [first, next]) {
    const children = new Set<string>();
    for (const e of t.events) {
      if (e.type !== "model.requested") continue;
      const memories = request(t, e.seq).filter(m => m.source === "memory");
      if (e.agentId === "main") {
        check(t === first ? !memories.length : memories.length === 1 && memories[0]?.content === saved.text, "主任务记忆");
      } else {
        children.add(e.agentId);
        check(!memories.length, "子任务隔离");
      }
    }
    check(children.size === 2 && children.has("main-readme") && children.has("main-guide"), "两个子任务");
    check(t.events.filter(e => e.type === "approval.resolved").length === (t === first ? 1 : 0), "确认次数");
  }
  check(eventAt(next, 2, "model.requested").agentId === "main" &&
    eventAt(next, 9, "model.requested").agentId === "main-readme" &&
    eventAt(next, 10, "model.requested").agentId === "main-guide", "复用目录的请求归属");
  return {
    title: "同一句保存回执，谁读到了约定？",
    setup: "空目录 A 运行两次，再换空目录 B。三次都显示 MEMORY_ACCEPTED。只比较每次启动后各自的第一份请求，谁能看到来源为 memory 的消息？",
    choices: [
      { text: "三次主任务都能看到，子任务看不到。", feedback: "时间顺序很关键。空目录启动时先发出请求，本次约定要到后面才能保存。", correct: false },
      { text: "第二次用 A 时，主任务和两个子任务都能看到。", feedback: "子任务共享请求预算，但各自重新组装消息。展开两个子任务的首次请求核对来源。", correct: false },
      { text: "只有第二次用 A 时的主任务能看到。", feedback: "启动时从 A 读到了旧约定。两个子任务从独立的指令和任务开始，换成 B 也没有旧约定。", correct: true },
    ],
    column: "状态目录",
    rows: [
      { label: "A · 首次", detail: "主任务 0 条 · 子任务 0 条 · 新确认 1 次" },
      { label: "A · 复用", detail: "主任务 1 条 · 子任务 0 条 · 新确认 0 次" },
      { label: "B · 空目录", detail: "主任务 0 条 · 子任务 0 条 · 新确认 1 次" },
    ],
    reading: "看 runtime-06.ts 第 21、50、72 行。主任务启动时加载记忆，子任务单独组装上下文。复用 A 时，相同原文已保存，extensions/memory.ts 第 70 行直接返回，无需再次确认。",
    caption: "只数各自首请求中来源为 memory 的消息。子任务一栏对两个子任务分别成立。回放展示首次与复用，B 是另跑的空目录对照。",
    links: [
      { id: first.id, step: 38, label: "首次 · 回执" }, { id: next.id, step: 2, label: "复用 · 主任务" },
      { id: next.id, step: 9, label: "复用 · 入口子任务" }, { id: next.id, step: 10, label: "复用 · 指南子任务" },
    ],
  };
}

export function buildComparison(lesson: Lesson, course: CourseBundle, traces: ReadonlyMap<string, PublicTrace>): Comparison {
  function recording(id: string, commit: string) {
    const t = required(traces.get(id), "实验录制 " + id);
    check(t.id === id && t.lessonId === lesson.id && lesson.traceIds.includes(id) && t.capture.mode === "scripted" &&
      t.capture.sanitized && course.lessonId === lesson.id && course.source.kind === "pinned" && t.source.kind === "pinned" &&
      t.source.tag === course.source.tag && t.source.commit === commit && course.source.commit === commit, "录制版本");
    return t;
  }
  if (lesson.order === 4) return boundary(course, recording("lesson-04-scripted", "6c3802d6cde47f71d0df39eb8eeac2d04f089a25"));
  if (lesson.order === 6) {
    const commit = "ef88e053e7a4b03c4a928aed82158afbc1abd345";
    return isolation(course, recording("lesson-06-scripted", commit), recording("lesson-06-next-session", commit));
  }
  throw new Error("本课没有对照实验");
}

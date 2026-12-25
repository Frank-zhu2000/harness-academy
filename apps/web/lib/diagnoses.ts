import type { CourseBundle, Lesson, LessonNotes, PublicTrace, TraceEvent } from "@harness/contracts";
import { selectSnapshot } from "@harness/core/replay";
import { eventAt, required } from "./experiments.js";

function choice(text: string, feedback: string, correct = false) {
  return { text, feedback, correct };
}

function proof(t: PublicTrace, step: number, kind: TraceEvent["type"], label: string, detail: string) {
  eventAt(t, step, kind);
  return { traceId: t.id, step, kind, mode: t.capture.mode, label, detail };
}

function check(condition: boolean, message: string) {
  if (!condition) throw new Error("诊断证据不符：" + message);
}

function snapshot(t: PublicTrace, step: number) {
  const request = eventAt(t, step, "model.requested").payload;
  const view = selectSnapshot(t, request.requestId);
  check(view.id === request.snapshotId, "请求与快照");
  return view;
}

// 只把教材已有讲解对应的一行交给客户端。删行、换版或缺失标注必须在构建时发现。
function excerpt(course: CourseBundle, notes: LessonNotes, anchor: string, line: number) {
  const file = required(
    course.files.find(f => f.path === course.anchors[anchor]?.path),
    "诊断源码",
  );
  const entry = required(
    notes.excerpts.find(e => e.anchorId === anchor),
    "诊断源码选段",
  );
  const note = required(
    entry.annotations.find(a => a.line === line),
    "诊断源码标注",
  );
  const code = required(file.text.split(/\r?\n/u)[line - 1], "诊断源码行").trim();
  if (!code || course.source.kind !== "pinned" || line < entry.from || line > entry.to)
    throw new Error("诊断源码未固定");
  return { tag: course.source.tag, anchor, path: file.path, line, code, note: note.note };
}

export interface Diagnosis {
  id: string;
  title: string;
  observation: string;
  choices: ReturnType<typeof choice>[];
  evidence: ReturnType<typeof proof>[];
  source: ReturnType<typeof excerpt>;
  followUp: string;
}

function scope(t: PublicTrace, source: Diagnosis["source"]): Diagnosis {
  const start = eventAt(t, 1, "run.started").payload;
  const names = snapshot(t, 2).tools.map(tool => tool.name);
  const file = eventAt(t, 5, "tool.finished").payload;
  const end = eventAt(t, 8, "run.finished").payload;
  check(
    start.mode === "readonly" &&
      start.input.includes("概括需求") &&
      names.join() === "read_file" &&
      file.content.includes("hello.ts") &&
      !file.isError &&
      end.status === "completed",
    "只读任务与终态",
  );
  return {
    id: "scope",
    title: "显示完成，为什么没有 hello.ts？",
    observation: "request.md 里明明写着要创建文件。第 8 步显示 " + end.status + "，目录里只有原来的需求文件。",
    choices: [
      choice(
        "工具会自动执行读到的指令，写入大概失败了。",
        "先找写入请求。这次只出现了读取工具，文件里的要求还没有变成宿主动作。",
      ),
      choice(
        "本次只要求读取并概括需求，创建文件属于后续任务。",
        "终态对应的是用户交给这次运行的任务。读到了创建要求，仍然没有获得写入能力。",
        true,
      ),
      choice(
        "模型已经生成文件，需要再刷新目录。",
        "刷新无法补出一次写入。先看本轮开放了哪些工具，再找相应的执行结果。",
      ),
    ],
    evidence: [
      proof(t, 1, "run.started", "用户任务", start.input),
      proof(t, 2, "model.requested", "可选工具", names.join("、") + " · " + start.mode),
      proof(t, 8, "run.finished", "结束说明", end.content),
    ],
    source,
    followUp: "复查另一条 completed 时，先读任务原文，再找实际写入与读回的两份证据。",
  };
}

function timing(t: PublicTrace, source: Diagnosis["source"]): Diagnosis {
  const first = snapshot(t, 2);
  const result = eventAt(t, 7, "tool.finished").payload;
  const next = snapshot(t, 8);
  const ids = next.messages.filter(m => m.role === "tool").map(m => m.toolCallId);
  const match = next.messages.find(m => m.toolCallId === result.callId);
  check(
    !result.isError &&
      first.messages.every(m => m.role !== "tool") &&
      result.callId === "read-request" &&
      match?.content === result.content &&
      ids.join() === "list-root,read-request",
    "工具与下一次请求",
  );
  return {
    id: "timing",
    title: "文件已经读到，为什么请求里还看不到正文？",
    observation:
      "第 7 步 " + result.callId + " 已经返回正文。此刻的最近请求仍只有 " + first.messages.length + " 条消息。",
    choices: [
      choice("同一轮里只有最后一个工具结果能留下。", "按调用编号数一遍。第 8 步同时包含目录结果和读取结果。"),
      choice(
        "第二个工具覆盖了第一次请求的内容。",
        "第一次请求有自己的快照。工具完成后，这份历史输入依然保持原样。",
      ),
      choice(
        "工具结果要等下一次请求发出，才会出现在模型输入里。",
        "宿主先记录结果并把它放进消息列表。第 8 步才把更新后的列表发给模型。",
        true,
      ),
    ],
    evidence: [
      proof(t, 2, "model.requested", "之前的请求", first.messages.length + " 条消息 · 没有工具结果"),
      proof(t, 7, "tool.finished", "宿主收到正文", result.callId + " · " + result.content.split("\n")[0]),
      proof(t, 8, "model.requested", "再次请求", next.messages.length + " 条消息 · " + ids.join("、")),
    ],
    source,
    followUp: "从第 7 步前进一步，展开工具消息。用 read-request 找正文，再用 list-root 找目录项。",
  };
}

function decision(t: PublicTrace, step: number, kind: "plan" | "tool", expected: "allow" | "deny") {
  const ask = eventAt(t, step - 1, "approval.requested").payload.approval;
  const answer = eventAt(t, step, "approval.resolved").payload;
  check(
    ask.kind === kind &&
      ask.id === answer.approvalId &&
      ask.digest === answer.digest &&
      answer.decision === expected,
    "审批对象与决定",
  );
  return { callId: ask.callId, decision: answer.decision };
}

function approvedWrite(t: PublicTrace, step: number, approved: boolean) {
  const call = eventAt(t, step - 3, "tool.requested").payload.call;
  const approval = decision(t, step - 1, "tool", approved ? "allow" : "deny");
  const result = eventAt(t, step, "tool.finished").payload;
  check(
    call.name === "write_file" &&
      call.id === approval.callId &&
      call.id === result.callId &&
      result.denied === !approved &&
      result.isError === !approved &&
      (approved || result.content.includes("APPROVAL_DENIED")),
    "写入调用与返回",
  );
  return result;
}

function approval(t: PublicTrace, live: PublicTrace, source: Diagnosis["source"]): Diagnosis {
  const plan = decision(t, 15, "plan", "allow");
  const refused = approvedWrite(t, 23, false);
  const written = approvedWrite(live, 25, true);
  check(
    plan.callId === eventAt(t, 13, "tool.requested").payload.call.id &&
      plan.callId !== refused.callId &&
      written.content.includes("hello.ts"),
    "审批范围",
  );
  return {
    id: "approval",
    title: "计划获批后，为什么写入仍被拒绝？",
    observation:
      "问候文件案例里，第 15 步出现 " +
      plan.decision +
      "。第 23 步的 " +
      refused.callId +
      " 却没有写入 hello.ts。",
    choices: [
      choice(
        "计划通过后，具体写入仍要由用户独立决定。",
        "两次确认针对不同对象。允许计划可以继续准备内容，写入前还要审阅目标和正文。",
        true,
      ),
      choice(
        "文件系统拒绝了写入，需要扩大目录权限。",
        "先看拒绝发生的位置。第 22 步已经拒绝了工具申请，执行器没有进入写文件的分支。",
      ),
      choice(
        "计划批准已过期，重新提交同一计划就能写。",
        "脚本里保留着已批准的计划。再次提交它也无法代替对本次写入的单独确认。",
      ),
    ],
    evidence: [
      proof(t, 15, "approval.resolved", "计划决定", plan.callId + " · " + plan.decision),
      proof(
        t,
        22,
        "approval.resolved",
        "写入决定",
        refused.callId + " · " + eventAt(t, 22, "approval.resolved").payload.decision,
      ),
      proof(t, 23, "tool.finished", "拒绝结果", refused.content),
      proof(live, 25, "tool.finished", "另一轮获准写入", written.content),
    ],
    source,
    followUp: "对照真实录制的第 23 至 25 步，依次核对请求、决定和写入结果。两次运行各自配对调用编号。",
  };
}

function budget(t: PublicTrace, source: Diagnosis["source"]): Diagnosis {
  const clear = eventAt(t, 14, "context.changed").payload;
  const summary = eventAt(t, 17, "context.changed").payload;
  function size(id: string) {
    const { messages, tools } = required(
      t.snapshots.find(s => s.id === id),
      "候选快照",
    );
    return JSON.stringify({ messages, tools }).length;
  }
  const before = size(clear.beforeSnapshotId);
  const cleaned = size(clear.afterSnapshotId);
  const final = size(summary.afterSnapshotId);
  const sent = snapshot(t, 18);
  check(
    clear.strategy === "clear" &&
      summary.strategy === "summarize" &&
      before > cleaned &&
      cleaned > 24000 &&
      cleaned === size(summary.beforeSnapshotId) &&
      final <= 24000 &&
      final === size(sent.id) &&
      sent.messages.some(m => m.source === "summary") &&
      eventAt(t, 15, "model.requested").payload.purpose === "summary",
    "清理与摘要快照",
  );
  const fmt = (n: number) => n.toLocaleString("zh-CN") + " 个字符";
  return {
    id: "budget",
    title: "已经清理过，为什么还要再请求一次摘要？",
    observation: "第 14 步已清理旧内容。下一步发出的是摘要请求，原任务要等到第 18 步才继续。",
    choices: [
      choice(
        "预算按消息条数计算，必须恰好保留七条。",
        "这里比较的是消息与工具定义的 JSON 文本长度。七条只是本次替换后的结果。",
      ),
      choice(
        "清理只替换部分旧正文，保留的消息和工具定义仍要计入预算。",
        "清理后的候选请求仍超出 24,000 个字符。替换一轮旧消息后，任务请求才降到上限以内。",
        true,
      ),
      choice(
        "摘要已经失败，所以模型重试了一次原任务。",
        "第 17 步出现有效的 summarize，随后才发送任务请求。没有一次失败的摘要重试。",
      ),
    ],
    evidence: [
      proof(t, 14, "context.changed", "旧正文清理", fmt(before) + " → " + fmt(cleaned)),
      proof(t, 15, "model.requested", "摘要请求", snapshot(t, 15).tools.length + " 个工具 · 单独消耗一次模型请求"),
      proof(t, 18, "model.requested", "下一次任务请求", fmt(final) + " · " + sent.messages.length + " 条消息"),
    ],
    source,
    followUp: "若摘要后仍超限，先核算必须保留的消息和工具定义。这次最终通过，没有触发 CONTEXT_LIMIT。",
  };
}

function hooks(t: PublicTrace, source: Diagnosis["source"]): Diagnosis {
  const before = eventAt(t, 18, "hook.resolved").payload;
  const after = eventAt(t, 19, "hook.resolved").payload;
  const result = eventAt(t, 20, "tool.finished").payload;
  check(
    before.callId === after.callId &&
      before.callId === result.callId &&
      before.decision === "deny" &&
      after.decision === "allow" &&
      result.denied &&
      result.content.includes("HOOK_DENIED") &&
      eventAt(t, 23, "run.finished").payload.status === "completed",
    "钩子与执行结果",
  );
  return {
    id: "hooks",
    title: "最后一个钩子允许了，README 就改了吗？",
    observation:
      before.hookId +
      " 返回 " +
      before.decision +
      "，紧接着 " +
      after.hookId +
      " 返回 " +
      after.decision +
      "。任务最后显示 completed。",
    choices: [
      choice("最后一次允许覆盖了之前的拒绝。", "先比对两个钩子的职责。后置钩子拿到的是执行器已经确定的结果。"),
      choice("文件先写入，又被后置钩子回滚了。", "记录里没有成功写入或回滚的动作。前置拒绝已经阻止了替换。"),
      choice(
        "前置检查拦下了写入，后置钩子只记录观察结果。",
        "两个决定都指向同一次调用。后置观察顺利结束，原工具返回的拒绝仍然成立。",
        true,
      ),
    ],
    evidence: [
      proof(t, 18, "hook.resolved", "前置检查", before.hookId + " · " + before.decision + " · " + before.callId),
      proof(t, 19, "hook.resolved", "后置观察", after.hookId + " · " + after.decision + " · " + after.callId),
      proof(t, 20, "tool.finished", "工具最终返回", result.content),
    ],
    source,
    followUp: "先按调用编号找 tool.finished，再核对拒绝标志。需要确认文件内容时，还应检查实际读回。",
  };
}

function delegation(t: PublicTrace, source: Diagnosis["source"]): Diagnosis {
  const a = eventAt(t, 23, "agent.finished").payload;
  const b = eventAt(t, 28, "agent.finished").payload;
  const denied = approvedWrite(t, 47, false);
  const end = eventAt(t, 50, "run.finished");
  check(
    a.childId === "main-readme" &&
      b.childId === "main-guide" &&
      a.status === "completed" &&
      b.status === "completed" &&
      a.content.includes("docs/start.md") &&
      b.content.includes("../OVERVIEW.md") &&
      end.agentId === t.events[0]?.agentId &&
      end.payload.status === "failed",
    "委派结果与主任务",
  );
  return {
    id: "delegation",
    title: "两份调查都完成了，为什么主任务仍然失败？",
    observation:
      "修复文档链接的脚本中，两个子任务都显示 completed。第 50 步主任务却以 " + end.payload.status + " 结束。",
    choices: [
      choice(
        "子任务只完成调查，主任务修复文件时被拒绝。",
        "两份调查都找到了坏链。实际修复需要主任务获准写文件，第一份修改就被拒绝了。",
        true,
      ),
      choice(
        "某个子任务失败，导致主任务没有收到调查结果。",
        "两次 agent.finished 都有结果，第 29 步也收到了汇总。沿时间线继续查第一次写入。",
      ),
      choice(
        "两个任务完成顺序不同，主任务就会自动失败。",
        "子任务可以按不同的顺序完成。当前失败发生在调查结束之后，先核对写入返回值。",
      ),
    ],
    evidence: [
      proof(t, 23, "agent.finished", "入口调查", a.childId + " · " + a.status + " · docs/start.md"),
      proof(t, 28, "agent.finished", "指南调查", b.childId + " · " + b.status + " · ../OVERVIEW.md"),
      proof(t, 47, "tool.finished", "主任务首次写入", denied.callId + " · " + denied.content.split("：")[0]),
      proof(t, 50, "run.finished", "主任务结束", end.payload.status + " · " + end.payload.content),
    ],
    source,
    followUp: "区分调查与修复。先看第 29 步交回了什么，再对照第 46 步写入决定。修复完成还需要读回和复查链接。",
  };
}

function memory(t: PublicTrace, next: PublicTrace, source: Diagnosis["source"], notes: LessonNotes): Diagnosis {
  const savedAt = 36;
  check(notes.questions.find(q => q.id === "memory")?.step === savedAt, "记忆预测题应定位本次保存事件");
  const saved = eventAt(t, savedAt, "memory.updated").payload;
  const now = snapshot(t, 38);
  const later = snapshot(next, 2);
  const tool = required(
    now.messages.find(m => m.source === "tool" && m.content.includes("MEMORY_ACCEPTED")),
    "记忆工具结果",
  );
  const loaded = required(
    later.messages.find(m => m.source === "memory"),
    "新会话记忆",
  );
  check(
    saved.status === "accepted" &&
      !now.messages.some(m => m.source === "memory") &&
      saved.text === loaded.content &&
      t.id !== next.id,
    "记忆保存与加载",
  );
  return {
    id: "memory",
    title: "已经保存，当前请求为什么没有记忆消息？",
    observation: "第 36 步记录 " + saved.status + "。第 38 步能看到确认结果，却找不到来源为 memory 的消息。",
    choices: [
      choice(
        "找不到 memory 消息，说明保存失败。",
        "先区分落盘与加载。第 36 步已经确认保存，下一次运行的第一份请求能验证是否读到。",
      ),
      choice(
        "保存只更新记忆文件，下次运行才会载入约定。",
        "当前请求带回的是工具结果。新会话从同一状态目录载入相同内容，才会出现独立的记忆消息。",
        true,
      ),
      choice(
        "这条记忆被即时注入，又被摘要清理掉了。",
        "在第 36 步与第 38 步之间只记录了一次工具返回，没有发生上下文清理。",
      ),
    ],
    evidence: [
      proof(t, savedAt, "memory.updated", "本次 · 保存事件", saved.status + " · " + saved.text),
      proof(t, 38, "model.requested", "本次 · 后续请求", tool.source + " · " + tool.content),
      proof(next, 2, "model.requested", "新会话 · 首次请求", loaded.source + " · " + loaded.content),
    ],
    source,
    followUp: "打开新会话的请求上下文，核对「已确认记忆」与保存原文。复现实验时，两次运行要使用相同状态目录。",
  };
}

// 构建页面和内容检查共用同一组证据。只接受本课公开清单中的固定录制。
export function buildDiagnoses(
  lesson: Lesson,
  course: CourseBundle,
  notes: LessonNotes,
  traces: ReadonlyMap<string, PublicTrace>,
): Diagnosis[] {
  function recording(id: string, mode: "live" | "scripted" = "scripted") {
    const t = required(traces.get(id), "诊断录制 " + id);
    check(
      course.lessonId === lesson.id &&
        t.lessonId === lesson.id &&
        t.id === id &&
        lesson.traceIds.includes(id) &&
        t.capture.mode === mode &&
        t.capture.sanitized &&
        t.source.kind === "pinned" &&
        course.source.kind === "pinned" &&
        t.source.commit === course.source.commit &&
        t.source.tag === course.source.tag,
      "录制来源 " + id,
    );
    return t;
  }
  const primary = recording(notes.traceId);
  switch (lesson.order) {
    case 1:
      return [scope(primary, excerpt(course, notes, "read-file", 25))];
    case 2:
      return [timing(primary, excerpt(course, notes, "tool-execute", 78))];
    case 3:
      return [
        approval(
          recording("hello-workspace-denied"),
          recording("hello-workspace-live", "live"),
          excerpt(course, notes, "policy-approval", 40),
        ),
      ];
    case 4:
      return [budget(primary, excerpt(course, notes, "context-clear", 81))];
    case 5:
      return [hooks(primary, excerpt(course, notes, "after-hook", 63))];
    case 6:
      return [
        delegation(recording("repo-review-denied"), excerpt(course, notes, "delegate-collect", 42)),
        memory(primary, recording("lesson-06-next-session"), excerpt(course, notes, "memory-save", 58), notes),
      ];
    default:
      throw new Error("未登记诊断练习 " + lesson.id);
  }
}

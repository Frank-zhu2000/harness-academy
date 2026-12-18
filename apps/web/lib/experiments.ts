import type { Lesson, PublicTrace, TraceEvent } from "@harness/contracts";
import { selectSnapshot } from "@harness/core/replay";
import { loadLessonTrace } from "./content.js";

export type EvidenceLink = { id: string; step: number; label: string };
export type Observation = {
  label: string;
  title: string;
  body: string;
  raw: string;
  rows: [string, string, number?][];
  refs: EvidenceLink[];
};
export interface Experiment {
  title: string;
  options: Observation[];
}

export function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error("公开记录缺少" + what);
  return value;
}

// 步骤属于固定课程版本。构建时核对事件种类，避免换版后误指相邻步骤。
export function eventAt<K extends TraceEvent["type"]>(trace: PublicTrace, step: number, kind: K) {
  const event = trace.events.find((e): e is Extract<TraceEvent, { type: K }> => e.seq === step && e.type === kind);
  return required(event, trace.id + " 第 " + step + " 步 " + kind);
}

function ref(t: PublicTrace, step: number, label: string): EvidenceLink {
  if (!t.events.some(e => e.seq === step)) throw new Error(t.id + " 缺少步骤 " + step);
  return { id: t.id, step, label };
}
function request(t: PublicTrace, n: number) {
  return selectSnapshot(t, eventAt(t, n, "model.requested").payload.requestId);
}

function paired(t: PublicTrace): Experiment {
  const calls = required(eventAt(t, 3, "model.responded").payload.message.toolCalls, "两个调用");
  const again = request(t, 8);
  return {
    title: "沿着调用编号找结果",
    options: calls.map(call => {
      const start = required(
        t.events.find(e => e.type === "tool.requested" && e.payload.call.id === call.id),
        "工具请求",
      );
      const end = required(
        t.events.find(e => e.type === "tool.finished" && e.payload.callId === call.id),
        "工具结果",
      );
      const match = required(
        again.messages.find(m => m.toolCallId === call.id),
        "配对消息",
      );
      if (end.type !== "tool.finished" || end.payload.content !== match.content) throw new Error("工具结果不匹配");
      const list = call.name === "list_dir";
      return {
        label: list ? "列出目录" : "读取文件",
        title: call.name + " → " + call.id,
        rows: [
          ["调用", call.name + "(" + JSON.stringify(call.arguments.path) + ")"],
          ["调用编号", call.id],
          ["结果中的编号", match.toolCallId ?? ""],
        ],
        body: list
          ? "目录里出现了 request.md。它告诉你有这个文件，尚未带回问候函数的要求。"
          : "文件工具带回了问候函数的需求。第 8 步的请求里，可以用编号找到这一份正文。",
        raw: match.content,
        refs: [ref(t, start.seq, "工具请求"), ref(t, end.seq, "返回结果"), ref(t, 8, "核对消息")],
      };
    }),
  };
}

function approval(t: PublicTrace): Observation {
  for (const n of [15, 22]) {
    const ask = eventAt(t, n - 1, "approval.requested").payload.approval;
    const reply = eventAt(t, n, "approval.resolved").payload;
    if (ask.id !== reply.approvalId || ask.digest !== reply.digest) throw new Error("审批记录无法配对");
  }
  const result = eventAt(t, 23, "tool.finished").payload;
  const deny = eventAt(t, 22, "approval.resolved").payload.decision === "deny";
  if (
    eventAt(t, 15, "approval.resolved").payload.decision !== "allow" ||
    result.denied !== deny ||
    eventAt(t, 20, "tool.requested").payload.call.id !== result.callId
  )
    throw new Error("审批与调用不符");
  return {
    label: deny ? "拒绝写入" : "允许写入",
    title: deny ? "计划已批准，写入被拒绝" : "两次确认，才写入文件",
    rows: [
      ["计划", "已批准"],
      ["写入", deny ? "拒绝" : "允许"],
      ["结果", deny ? "未创建" : "已写入"],
    ],
    body: deny
      ? "第 22 步拒绝写入。执行器为原调用返回拒绝结果，脚本没有改名重试。"
      : "第 15 步确认计划，第 22 步另行允许写入。第 27 步读回了 hello.ts，没有运行生成的程序。",
    raw: result.content,
    refs: [ref(t, 15, "计划决定"), ref(t, 22, "写入决定"), deny ? ref(t, 23, "拒绝结果") : ref(t, 27, "读回文件")],
  };
}

function context(t: PublicTrace): Experiment {
  const clear = eventAt(t, 14, "context.changed").payload;
  const summary = eventAt(t, 17, "context.changed").payload;
  const phases = [
    {
      id: clear.beforeSnapshotId,
      label: "保留原文",
      body: "三份资料齐备，候选内容超过 24,000 字符的上限。完整的旧请求仍可回看。",
      refs: [ref(t, 6, "回看原文"), ref(t, 14, "处理前")],
    },
    {
      id: clear.afterSnapshotId,
      label: "清理旧文",
      body: "清理旧工具正文后，调用配对仍保留。消息数没变，字符数仍然超出上限。",
      refs: [ref(t, 14, "清理后"), ref(t, 15, "摘要请求")],
    },
    {
      id: summary.afterSnapshotId,
      label: "替换为摘要",
      body: "第 17 步用一条摘要替换一轮旧消息。第 18 步才把 7 条消息发送给任务模型。",
      refs: [ref(t, 17, "摘要替换"), ref(t, 18, "任务请求")],
    },
  ].map(phase => {
    const { messages, tools } = required(
      t.snapshots.find(s => s.id === phase.id),
      "候选快照",
    );
    const length = JSON.stringify({ messages, tools }).length;
    return { ...phase, messages, length };
  });
  return {
    title: "请求发出前，内容怎样变短？",
    options: phases.map((stage, i) => ({
      label: stage.label,
      title: stage.length.toLocaleString("zh-CN") + " 个字符 · " + stage.messages.length + " 条消息",
      rows: phases.map(p => [p.label, p.length.toLocaleString("zh-CN"), p.length]),
      body: stage.body,
      refs: stage.refs,
      raw: required(
        stage.messages.find(m => (i === 2 ? m.source === "summary" : m.role === "tool")),
        "资料消息",
      ).content,
    })),
  };
}

function hooks(t: PublicTrace): Experiment {
  const first = required(request(t, 2).messages[0], "初始消息");
  const skill = required(
    request(t, 9).messages.find(m => m.source === "skill"),
    "技能正文",
  );
  const before = eventAt(t, 18, "hook.resolved").payload;
  const after = eventAt(t, 19, "hook.resolved").payload;
  const result = eventAt(t, 20, "tool.finished").payload;
  if (before.callId !== after.callId || after.callId !== result.callId || !result.denied)
    throw new Error("检查结果不能配对");
  const rows: Observation["rows"] = [
    ["前置检查", before.decision],
    ["后置观察", after.decision],
    ["最终结果", "拒绝写入"],
  ];
  const loaded = eventAt(t, 8, "skill.loaded").payload;
  if (skill.id !== loaded.messageId) throw new Error("载入事件与技能消息不一致");
  return {
    title: "谁能决定文件是否写入？",
    options: [
      {
        label: "技能摘要",
        title: "先看到名称与用途",
        rows: [
          ["来源", first.role],
          ["可用技能", loaded.name],
        ],
        body: "第一次请求只列出了技能摘要。此刻读取工具尚未提供技能正文。",
        raw: required(
          first.content.split("\n").find(line => line.startsWith(loaded.name)),
          "技能摘要",
        ),
        refs: [ref(t, 2, "首次请求"), ref(t, 4, "申请载入")],
      },
      {
        label: "载入正文",
        title: "资料进入下一轮请求",
        rows: [
          ["角色", skill.role],
          ["来源", skill.source],
          ["技能", loaded.name],
        ],
        body: "第 8 步记录技能载入。第 9 步的消息标记为 skill，正文只提供审阅方法。",
        raw: skill.content,
        refs: [ref(t, 8, "载入事件"), ref(t, 9, "检查来源")],
      },
      {
        label: "前置拒绝",
        title: "改写在执行前被拒绝",
        rows,
        body: "执行器检查 README.md 的写入申请。前置钩子拒绝了编号为 " + before.callId + " 的调用。",
        raw: before.reason,
        refs: [ref(t, 17, "写入申请"), ref(t, 18, "前置检查")],
      },
      {
        label: "后置观察",
        title: "观察完成，拒绝仍然有效",
        rows,
        body: "后置钩子完成了观察。对照同一编号的第 20 步结果，README.md 没有被替换。",
        raw: result.content,
        refs: [ref(t, 19, "后置观察"), ref(t, 20, "最终结果"), ref(t, 21, "回填请求")],
      },
    ],
  };
}

function agents(t: PublicTrace, next: PublicTrace): Experiment {
  const options: Observation[] = [9, 10].map(n => {
    const snap = request(t, n);
    const owner = eventAt(t, n, "model.requested").agentId;
    const done = required(
      t.events.find(e => e.type === "agent.finished" && e.payload.childId === owner),
      "子任务结果",
    );
    const first = owner === "main-readme";
    return {
      label: first ? "入口任务" : "指南任务",
      title: first ? "检查 README.md" : "检查 docs/guide.md",
      rows: [
        ["任务", owner],
        ["消息", snap.messages.length + " 条"],
        ["权限", "只读"],
      ],
      body: "这次调查只拿到自己的任务和 " + snap.tools.length + " 个工具。它和主任务共用模型请求预算。",
      refs: [ref(t, n, "检查子请求"), ref(t, done.seq, "交回结果")],
      raw:
        required(
          snap.messages.find(m => m.role === "user"),
          "子任务输入",
        ).content +
        "\n" +
        snap.tools.map(x => x.name).join(" · "),
    };
  });
  const merged = eventAt(t, 29, "tool.finished").payload.content;
  const reports: unknown = JSON.parse(merged);
  function reportId(value: unknown): string {
    if (typeof value !== "object" || !value || !("id" in value) || typeof value.id !== "string")
      throw new Error("子任务报告没有编号");
    return value.id;
  }
  if (
    eventAt(t, 23, "agent.finished").payload.childId !== "main-guide" ||
    eventAt(t, 28, "agent.finished").payload.childId !== "main-readme" ||
    !Array.isArray(reports) ||
    reports.map(reportId).join(",") !== "readme,guide"
  )
    throw new Error("子任务顺序不一致");
  options.push({
    label: "汇总",
    title: "先完成的指南排在第二位",
    rows: [
      ["完成顺序", "指南 → 入口"],
      ["汇总顺序", "入口 → 指南"],
    ],
    body: "两条调查的完成时间交错。主任务按委派顺序收回报告，因此不能从数组顺序推断谁先完成。",
    refs: [ref(t, 23, "指南完成"), ref(t, 28, "入口完成"), ref(t, 29, "主任务汇总")],
    raw: merged,
  });
  const memory = required(
    request(next, 2).messages.find(m => m.source === "memory"),
    "新会话记忆",
  );
  if (
    eventAt(t, 36, "memory.updated").payload.text !== memory.content ||
    request(t, 38).messages.some(m => m.source === "memory")
  )
    throw new Error("记忆与载入会话不匹配");
  options.push({
    label: "记忆",
    title: "保存与载入分属两次会话",
    rows: [
      ["当前请求", "未载入"],
      ["下一会话", "已载入"],
    ],
    body: "第 36 步保存约定。第 38 步看到的是工具反馈。下一次会话的第 2 步才出现来源为 memory 的消息。",
    refs: [ref(t, 36, "保存"), ref(t, 38, "当次请求"), ref(next, 2, "新会话")],
    raw: memory.content,
  });
  return { title: "切换任务，比较各自看到的内容", options };
}

export async function lessonExperiment(lesson: Lesson, trace: PublicTrace): Promise<Experiment> {
  switch (lesson.order) {
    case 2:
      return paired(trace);
    case 3:
      return {
        title: "计划相同，写入决定不同",
        options: [approval(trace), approval(await loadLessonTrace(lesson, "lesson-03-denied"))],
      };
    case 4:
      return context(trace);
    case 5:
      return hooks(trace);
    case 6:
      return agents(trace, await loadLessonTrace(lesson, "lesson-06-next-session"));
    default:
      throw new Error("本课没有附加实验");
  }
}

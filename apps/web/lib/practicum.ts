import type { PublicTrace, TraceEvent } from "@harness/contracts";
import { selectSnapshot } from "@harness/core/replay";
import { eventNames } from "../components/player/event-text.js";
import { eventAt, required, targets } from "./evidence.js";

export const practicumTrace = "repo-review-live";
export type Answer = { choice: number | null; pins: number[] };
interface Task {
  name: string;
  question: string;
  prompt: string;
  choices: string[];
  answer: number;
  // 每项要求可用一组或多组等价证据证明，每组内的步骤必须齐全。
  requirements: number[][][];
  // 只在录制已逐一核对的调用和审批上，允许附带相应的请求。
  support?: { pairs: [request: number, evidence: number][]; hint: string };
  why: string[];
  proof: string;
  notes: string[];
  model: number[];
}

export const tasks: Task[] = [
  {
    name: "报错",
    question: "两次报错发生在哪个环节？",
    prompt: "引用两条报错的工具返回，可附上对应的调用。",
    choices: ["写入两份文档时", "读取旧链接指向的文件时", "复查修复后的链接时"],
    answer: 1,
    requirements: [[[37]], [[43]]],
    support: {
      pairs: [[36, 37], [42, 43]],
      hint: "调用说明尝试了什么。按调用编号查找对应的工具返回，把结果也引进来。",
    },
    why: [
      "写入发生在第 79 和 89 步，工具都返回了写入字节数。",
      "两次失败都来自只读调查，调用的工具是 read_file。",
      "第 97 步复查时，两条链接的目标都存在。",
    ],
    proof:
      "第 36、42 步分别尝试读取 docs/start.md 和 OVERVIEW.md。两条返回都报告 FILE_NOT_FOUND。第 61 步另行证实原链接指向的目标不存在。",
    notes: ["README 调查的报错", "指南调查的报错"],
    model: [37, 43],
  },
  {
    name: "授权",
    question: "谁批准了两次文件写入？",
    prompt: "引用两个文件各自的审批决定，可附上对应的写入申请。",
    choices: ["计划获批时一并授权", "两个只读子任务分别授权", "用户逐次确认了两次写入"],
    answer: 2,
    requirements: [[[78]], [[88]]],
    support: {
      pairs: [[77, 78], [87, 88]],
      hint: "申请只说明要做什么。按审批编号查找对应的决定，把结果也引进来。",
    },
    why: [
      "第 73 步明确说明计划获批时还没有批准任何写入。",
      "子任务只汇报调查结果。两次写入申请都由主任务提出。",
      "每个写入都有各自的申请和用户决定。",
    ],
    proof:
      "第 77、87 步分别申请写入 README.md 和 docs/guide.md。第 78、88 步的审批编号与各自的申请匹配。写入结果还要看第 79、89 步。",
    notes: ["README 写入决定", "指南写入决定"],
    model: [78, 88],
  },
  {
    name: "复查",
    question: "修复结果可以验收到哪一步？",
    prompt: "引用改动前后 check_links 的工具返回。",
    choices: [
      "仅确认这两条本地链接从失效变为有效",
      "可以确认整个仓库的所有链接都有效",
      "两次读取失败，文档修复未完成",
    ],
    answer: 0,
    requirements: [[[61], [39, 49]], [[97]]],
    why: [
      "两次检查覆盖了相同的两份文档，目标路径已更新。",
      "工具只检查了指定文档，无法证明整个仓库或外部网址都有效。",
      "读取旧链接失败发生在修复之前。核对写入后的工具返回。",
    ],
    proof:
      "第 61 步两条结果均为 false。第 97 步两处改为 docs/guide.md 和 ../README.md，均为 true。两名子任务的第 39、49 步也能共同证明原状态。",
    notes: ["改动前两条坏链的检查结果", "改动后的检查结果"],
    model: [61, 97],
  },
  {
    name: "记忆",
    question: "新会话已经加载这条约定了吗？",
    prompt: "引用保存结果和它之后的请求快照。",
    choices: [
      "是，保存成功就代表新会话已加载",
      "本次已保存，新会话仍待验证",
      "没有，当前快照没有记忆就说明保存失败",
    ],
    answer: 1,
    requirements: [[[104], [105]], [[106]]],
    why: [
      "保存和跨会话加载发生在不同时间。当前录制只有这一次运行。",
      "最后一次请求仍属于当前会话，工具回执说明了保存结果。",
      "第 104 步状态为 accepted。当前请求无需加载下次运行的记忆。",
    ],
    proof:
      "第 105 步是保存成功的工具回执。第 106 步里的同一句话来自 tool，来源为 memory 的消息有 0 条。要证明加载，还需检查下一次会话的首份请求。",
    notes: ["约定已保存的记录", "保存后发出的请求"],
    model: [105, 106],
  },
];
export const featured = [
  1, 37, 39, 43, 49, 53, 56, 61, 71, 73, 78, 79, 83, 88, 89, 93, 97, 103, 104, 105, 106, 108,
];

export function review(task: Task, { choice, pins }: Answer) {
  const missing = task.notes.filter(
    (_, i) => !task.requirements[i]?.some(group => group.every(n => pins.includes(n))),
  );
  const valid = task.requirements.flat(2);
  const support = task.support?.pairs ?? [];
  const unmatched = support.filter(([request, evidence]) => pins.includes(request) && !pins.includes(evidence));
  const extra = pins.filter(n => !valid.includes(n) && !support.some(([request]) => request === n));
  const state =
    choice === null
      ? "blank"
      : choice !== task.answer
        ? "wrong"
        : missing.length
          ? "missing"
          : extra.length
            ? "extra"
            : "pass";
  return { state, missing, extra, unmatched, why: choice === null ? "尚未选择判断。" : task.why[choice] };
}

function check(ok: boolean, where: string) {
  if (!ok) throw new Error("实战录制与教学依据不符，请重新核对" + where + "。");
}

type Finished = Extract<TraceEvent, { type: "tool.finished" }>;
function callFor(trace: PublicTrace, event: Finished) {
  const call = trace.events.find(
    e =>
      e.type === "tool.requested" &&
      e.seq < event.seq &&
      e.agentId === event.agentId &&
      e.payload.call.id === event.payload.callId,
  );
  if (call?.type !== "tool.requested") throw new Error("实战工具返回缺少对应调用");
  return call;
}

function verify(trace: PublicTrace) {
  const { source, capture, events } = trace;
  check(
    trace.id === practicumTrace &&
      trace.lessonId === "lesson-06" &&
      capture.mode === "live" &&
      capture.sanitized &&
      source.kind === "pinned" &&
      source.tag === "course-v1-06" &&
      source.commit === "ef88e053e7a4b03c4a928aed82158afbc1abd345",
    "录制来源",
  );
  check(
    events.length === 108 &&
      events.every((e, i) => e.seq === i + 1) &&
      eventAt(trace, 108, "run.finished").payload.status === "completed" &&
      trace.snapshots.length === 19 &&
      events.filter(e => e.type === "model.requested").length === 19 &&
      events.filter(e => e.type === "approval.resolved").length === 4,
    "任务范围",
  );
  function result(n: number, name: string, file?: string, failed = false) {
    const event = eventAt(trace, n, "tool.finished");
    const call = callFor(trace, event).payload.call;
    check(
      call.name === name &&
        (!file || call.arguments.path === file) &&
        !event.payload.denied &&
        event.payload.isError === failed,
      "第 " + n + " 步工具",
    );
    return { event, call, content: event.payload.content };
  }
  for (const [n, file, agent] of [
    [37, "docs/start.md", "main-readme"],
    [43, "OVERVIEW.md", "main-guide"],
  ] satisfies [number, string, string][]) {
    const { event, content } = result(n, "read_file", file, true);
    check(
      event.agentId === agent && content.includes("FILE_NOT_FOUND") && callFor(trace, event).seq === n - 1,
      "读取失败的位置",
    );
  }
  function approved(n: number, kind: string) {
    const a = eventAt(trace, n - 1, "approval.requested");
    const b = eventAt(trace, n, "approval.resolved");
    const { approval } = a.payload;
    check(
      a.agentId === "main" &&
        b.agentId === "main" &&
        approval.id === b.payload.approvalId &&
        approval.digest === b.payload.digest &&
        approval.kind === kind &&
        b.payload.decision === "allow",
      "第 " + n + " 步授权",
    );
    return approval.callId;
  }
  const plan = result(73, "submit_plan");
  check(approved(71, "plan") === plan.call.id && plan.content.includes("尚未批准任何文件写入"), "计划范围");
  for (const [n, file] of [
    [78, "README.md"],
    [88, "docs/guide.md"],
  ] satisfies [number, string][]) {
    const write = result(n + 1, "write_file", file);
    check(
      write.call.id === approved(n, "tool") &&
        write.event.agentId === "main" &&
        callFor(trace, write.event).seq < n - 1 &&
        write.content.includes("已写入 " + file),
      "写入对象",
    );
  }
  const readme = { file: "README.md", target: "docs/start.md", exists: false };
  const guide = { file: "docs/guide.md", target: "../OVERVIEW.md", exists: false };
  const fixed = [
    { file: readme.file, target: guide.file, exists: true },
    { file: guide.file, target: "../README.md", exists: true },
  ];
  for (const [n, expected] of [
    [39, [readme]],
    [49, [guide]],
    [61, [readme, guide]],
    [97, fixed],
  ] satisfies [number, typeof fixed][]) {
    const rows = targets(result(n, "check_links").content);
    check(
      rows.length === expected.length &&
        expected.every(
          (r, i) => r.file === rows[i]?.file && r.target === rows[i]?.target && r.exists === rows[i]?.exists,
        ),
      "链接复查",
    );
  }
  const proposal = eventAt(trace, 101, "memory.updated").payload;
  const memory = eventAt(trace, 104, "memory.updated").payload;
  const { call, content: saved } = result(105, "remember");
  const request = eventAt(trace, 106, "model.requested");
  const messages = selectSnapshot(trace, request.payload.requestId).messages;
  check(
    approved(103, "memory") === memory.proposalId &&
      proposal.status === "proposed" &&
      proposal.proposalId === memory.proposalId &&
      proposal.text === memory.text &&
      call.arguments.text === memory.text &&
      memory.status === "accepted" &&
      saved.includes("MEMORY_ACCEPTED") &&
      request.agentId === "main" &&
      messages.at(-1)?.source === "tool" &&
      messages.at(-1)?.toolCallId === call.id &&
      messages.at(-1)?.content === saved &&
      !messages.some(m => m.source === "memory"),
    "记忆来源",
  );
}

export interface RecordRow {
  event: TraceEvent;
  title: string;
  text: string;
  actor: string;
  kind: string;
  failed: boolean;
  related?: number;
  snapshot?: PublicTrace["snapshots"][number];
}
const tools: Record<string, string> = {
  list_dir: "查看目录",
  read_file: "读取",
  check_links: "检查链接",
  write_file: "写入",
  submit_plan: "提交计划",
  update_plan: "更新计划",
  remember: "保存约定",
  delegate_tasks: "分派调查",
};
function describe(trace: PublicTrace, event: TraceEvent): RecordRow {
  const { agentId, seq, type } = event;
  const actor = agentId === "main" ? "主任务" : agentId === "main-readme" ? "README 子任务" : "指南子任务";
  const base = { event, actor, kind: type, failed: false };
  switch (event.type) {
    case "tool.requested":
    case "tool.finished": {
      const start = event.type === "tool.requested" ? event : callFor(trace, event);
      const { call } = start.payload;
      const path = call.arguments.path;
      const file = typeof path === "string" ? " " + path : "";
      const label = (tools[call.name] ?? call.name) + file;
      if (event.type === "tool.requested")
        return { ...base, title: "请求" + label, text: JSON.stringify(call.arguments, null, 2) };
      const { content, isError } = event.payload;
      let text = content,
        title = isError ? "读取失败 ·" + file : [83, 93].includes(seq) ? "读回" + file : label;
      if (call.name === "check_links") {
        const rows = targets(content);
        title = "检查链接 · " + rows.length + " 条";
        text = rows.map(r => r.file + " → " + r.target + "  " + (r.exists ? "存在" : "不存在")).join("\n");
      }
      return { ...base, title, text, kind: call.name, failed: isError, related: start.seq };
    }
    case "approval.requested":
    case "approval.resolved": {
      const initial = event.type === "approval.requested" ? event : eventAt(trace, seq - 1, "approval.requested");
      const a = initial.payload.approval;
      const c = trace.events.find(e => e.type === "tool.requested" && e.payload.call.id === a.callId);
      const path = c?.type === "tool.requested" ? c.payload.call.arguments.path : null;
      const label =
        a.kind === "plan"
          ? "执行计划"
          : a.kind === "memory"
            ? "保存约定"
            : "写入 " + (typeof path === "string" ? path : "文件");
      return event.type === "approval.requested"
        ? { ...base, title: "申请" + label, text: a.summary }
        : { ...base, title: "批准" + label, text: event.payload.reason + "\n" + a.summary, related: initial.seq };
    }
    case "model.requested": {
      const snapshot = selectSnapshot(trace, event.payload.requestId);
      const messages = snapshot.messages,
        last = required(messages.at(-1), "末条消息");
      const text =
        messages.length +
        " 条消息，" +
        messages.filter(m => m.source === "memory").length +
        " 条来自跨会话记忆。\n末条来源 " +
        last.source +
        " · " +
        last.content;
      return { ...base, title: "发送模型请求", text, snapshot };
    }
    case "model.responded": {
      const { message, finish } = event.payload;
      return {
        ...base,
        title: message.toolCalls?.length ? "模型返回 · 调用工具" : "模型返回",
        text: message.content || JSON.stringify(message.toolCalls, null, 2) || finish,
      };
    }
    case "agent.started":
    case "agent.finished": {
      const label = event.payload.childId === "main-readme" ? "README 子任务" : "指南子任务";
      return event.type === "agent.started"
        ? { ...base, title: "委派" + label, text: event.payload.task }
        : { ...base, title: "收到调查结果 · " + label, text: event.payload.content };
    }
    case "run.started":
      return { ...base, title: seq === 1 ? "接收文档修复任务" : "启动只读调查", text: event.payload.input };
    case "run.finished":
      return { ...base, title: agentId === "main" ? "主任务结束" : "结束只读调查", text: event.payload.content };
    case "memory.updated":
      return {
        ...base,
        title: event.payload.status === "accepted" ? "约定已保存" : "提议保存约定",
        text: event.payload.text,
      };
    case "plan.updated":
      return {
        ...base,
        title: event.payload.status === "draft" ? "拟定计划" : "计划已批准",
        text: event.payload.items.join("\n"),
      };
    default:
      throw new Error("实战出现未核对的事件类型");
  }
}

export function buildPracticum(trace: PublicTrace) {
  verify(trace);
  return trace.events.map(e => describe(trace, e));
}

// 收起时显示和检索同一标题，独立查证不索引引导中的结论。
export function recordTitle(row: RecordRow, guided: boolean) {
  if (guided) return row.title;
  const type = row.event.type;
  // 提议和接受共用同一种事件。
  return row.actor + " · " + (type === "memory.updated" ? "记忆更新" : eventNames[type]);
}

export function findRecords(rows: RecordRow[], query: string, all: boolean, guided = true) {
  const q = query.trim().toLowerCase();
  if (!q) return all ? rows : rows.filter(r => featured.includes(r.event.seq));
  if (/^#?\d+$/u.test(q)) return rows.filter(r => r.event.seq === Number(q.replace("#", "")));
  // 工具返回可能只有内容和调用编号。文件路径取自配对的调用，避免依赖引导标题。
  const paths = new Map<number, string>();
  for (const { event } of rows) {
    if (event.type !== "tool.requested") continue;
    const path = event.payload.call.arguments.path;
    if (typeof path === "string") paths.set(event.seq, path);
  }
  return rows.filter(r => {
    const path = r.related === undefined ? undefined : paths.get(r.related);
    return [r.event.type, r.kind, r.actor, recordTitle(r, guided), path, r.text, JSON.stringify(r.event.payload)]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
}

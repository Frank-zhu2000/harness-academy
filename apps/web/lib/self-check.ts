import type { PublicTrace, TraceEvent } from "@harness/contracts";
import { approvedWrite, decision, eventAt, required, snapshot } from "./evidence.js";

type Option = { text: string; feedback: string; correct: boolean };
export type Question = {
  prompt: string;
  scene: string;
  options: [Option, Option, Option];
  lesson: { slug: string; anchor: string; label: string };
  evidence: { id: string; step: number; kind: TraceEvent["type"]; label: string }[];
};
export type Topic = { title: string; first: Question; second: Question };

const one = "lesson-01-scripted";
const two = "lesson-02-scripted";
const denied = "lesson-03-denied";
const allowed = "lesson-03-scripted";
const save = "lesson-06-scripted";
const next = "lesson-06-next-session";
export const reviewIds = [one, two, denied, allowed, save, next];

function option(text: string, feedback: string, correct = false): Option {
  return { text, feedback, correct };
}

function link(t: PublicTrace, step: number, kind: TraceEvent["type"], label: string) {
  eventAt(t, step, kind);
  return { id: t.id, step, kind, label };
}

function check(valid: boolean, label: string) {
  if (!valid) throw new Error("课后自测证据不符：" + label);
}

function checkTool(t: PublicTrace, at: number, id: string, tool: string, request: number) {
  const call = eventAt(t, at - 1, "tool.requested").payload.call;
  const result = eventAt(t, at, "tool.finished").payload;
  const matches = snapshot(t, request).messages.filter(m => m.toolCallId === id && m.source === "tool");
  check(
    call.id === id && call.name === tool && result.callId === id && !result.isError && !result.denied &&
      matches.length === 1 && matches[0]?.content === result.content,
    "工具结果与下一次请求",
  );
  return result.content;
}

function results(single: PublicTrace, pair: PublicTrace): Topic {
  const body = checkTool(single, 5, "read-request", "read_file", 6);
  const directory = checkTool(pair, 5, "list-root", "list_dir", 8);
  const file = checkTool(pair, 7, "read-request", "read_file", 8);
  check(body.includes("hello.ts") && !snapshot(single, 2).messages.some(m => m.content.includes(body)), "首次请求");
  check(directory.includes("request.md") && !directory.includes("朋友") && file.includes("朋友"), "目录与正文");
  return {
    title: "工具结果",
    first: {
      prompt: "这时模型已经读到正文了吗？",
      scene: "你在调试一个助手。它请求读取 request.md，工具刚返回全文。你暂停了循环，下一次模型请求还没发出。",
      options: [
        option("读到了，模型请求读取时就能访问文件。", "模型只给出了工具名和路径。打开文件的是宿主，发起调用时正文还没返回。"),
        option("还没有。正文要随下一次请求发给模型。", "第 5 步是宿主收到结果。第 6 步的请求快照才有携带正文的工具消息。", true),
        option("读到了，回放里已经能展开完整的工具结果。", "回放展示的是宿主记录。暂停时结果已经能看见，但还没有随请求交给模型。"),
      ],
      lesson: { slug: "minimal-loop", anchor: "result-code", label: "第一课 · 结果如何进入下一轮" },
      evidence: [link(single, 5, "tool.finished", "工具返回"), link(single, 6, "model.requested", "下一次请求")],
    },
    second: {
      prompt: "哪条记录能证明要求已进入模型请求？",
      scene: "助手先列目录，再读文件。你要确认“空名字按朋友处理”这条要求已进入模型输入。两个工具都执行成功了。",
      options: [
        option("请求里有 list-root 的返回，列出了 request.md。", "目录里只有文件名。即使这条消息已经发出，也没带上空名字的处理规则。"),
        option("读取工具返回了正文，事件状态为成功。", "读取成功只说明宿主拿到了正文。还要沿调用编号在后续请求中找到这段文字。"),
        option("后续请求中，read-request 对应的工具消息含这条要求。", "对照第 8 步两条工具消息。list-root 提供文件名，read-request 才带入空名字的处理规则。", true),
      ],
      lesson: { slug: "tools-events", anchor: "read-3", label: "第二课 · 两个结果怎样配对" },
      evidence: [link(pair, 8, "model.requested", "两条工具消息")],
    },
  };
}

function writes(stop: PublicTrace, pass: PublicTrace): Topic {
  const plan = decision(stop, 15, "plan", "allow");
  const failure = approvedWrite(stop, 23, false);
  check(plan.callId !== failure.callId && eventAt(stop, 20, "tool.requested").payload.call.arguments.path === "hello.ts", "写入审批");
  const result = approvedWrite(pass, 23, true);
  const write = eventAt(pass, 20, "tool.requested").payload.call.arguments;
  const approval = eventAt(pass, 21, "approval.requested").payload.approval;
  const marker = "\n完整写入内容：\n";
  const start = approval.summary.indexOf(marker);
  const read = eventAt(pass, 26, "tool.requested").payload.call;
  const verified = eventAt(pass, 27, "tool.finished").payload;
  check(
    write.path === "hello.ts" && read.name === "read_file" && read.arguments.path === write.path &&
      verified.callId === read.id && !verified.isError && !verified.denied && verified.content === write.content &&
      verified.content.length > 0 && approval.summary.split("\n")[1] === "路径：" + write.path &&
      start > 0 && approval.summary.slice(start + marker.length) === verified.content &&
      result.content.includes("未执行"),
    "批准文本与文件读回",
  );
  return {
    title: "写入审批",
    first: {
      prompt: "可以把任务记成“文件已写入”吗？",
      scene: "创建 hello.ts 的计划获准，随后写入工具返回 APPROVAL_DENIED（审批被拒）。",
      options: [
        option("可以，计划已经列出文件名并获准。", "批准计划只允许继续推进。真正写入前要单独确认路径和正文，这次确认被拒绝了。"),
        option("不可以，磁盘上肯定没有这个文件。", "这次写入没有执行。磁盘上可能早有同名文件，要确认还得再查工作区。"),
        option("不可以，计划获准了，这次写入却没有执行。", "两次审批各有编号。第 15 步允许计划，第 22 步拒绝具体写入，第 23 步记录了拒绝结果。", true),
      ],
      lesson: { slug: "permissions-planning", anchor: "planning", label: "第三课 · 两次审批的范围" },
      evidence: [link(stop, 15, "approval.resolved", "计划决定"), link(stop, 22, "approval.resolved", "写入决定")],
    },
    second: {
      prompt: "这次交付可以验收到哪一步？",
      scene: "同事提交了三份记录。写入申请获批，工具报告已写入 hello.ts，重新读取的正文与批准稿逐字相同。验收记录到此为止。",
      options: [
        option("能确认读回的内容与批准稿一致，运行效果待验。", "写入结果和同一路径的读回支持内容验收。要确认函数行为，还需要运行测试。", true),
        option("可以确认问候函数对所有输入都能正常工作。", "读回文本并没有执行函数。即便文本与批准稿一致，也可能遗漏边界条件。"),
        option("只能确认有人批准了写入，磁盘内容仍然未知。", "如果只有审批决定，这样说成立。这里多了写入回执和独立读回，已经能对照当时的文件内容。"),
      ],
      lesson: { slug: "permissions-planning", anchor: "approval", label: "第三课 · 核对路径与完整文本" },
      evidence: [link(pass, 21, "approval.requested", "申请正文"), link(pass, 27, "tool.finished", "读回文件")],
    },
  };
}

function memory(previous: PublicTrace, fresh: PublicTrace): Topic {
  const saved = eventAt(previous, 36, "memory.updated").payload;
  const main = snapshot(fresh, 2).messages;
  const memories = main.filter(m => m.source === "memory");
  check(
    saved.status === "accepted" && saved.text.length > 0 && memories.length === 1 &&
      memories[0]?.content === saved.text && main.map(m => m.source).join(",") === "instruction,memory,user" &&
      eventAt(fresh, 2, "model.requested").agentId === "main" &&
      !snapshot(previous, 38).messages.some(m => m.source === "memory"),
    "记忆保存与新会话加载",
  );
  const child = eventAt(fresh, 9, "model.requested");
  check(
    child.parentAgentId === "main" && child.agentId === "main-readme" &&
      snapshot(fresh, 9).messages.map(m => m.source).join(",") === "instruction,user",
    "只读子任务的首次请求",
  );
  return {
    title: "跨会话记忆",
    first: {
      prompt: "怎样确认新会话加载了这条约定？",
      scene: "上次运行把项目约定记为 accepted。现在你用同一个状态目录启动新会话。哪份证据能支持“这条约定已进入首次请求”？",
      options: [
        option("首次请求有来源为 memory 的消息，文字与保存时一致。", "对照两次运行。上次记录了保存，这次的请求快照带有同一条记忆。是否照做还要看后续行为。", true),
        option("上次运行结束前，保存工具返回了成功回执。", "回执只能说明上一次保存成功。新会话还要读取状态，再把这条约定放进请求。"),
        option("我在新会话的用户提问里又写了一遍这条约定。", "同一句话可能来自你这次的输入。要证明自动加载，得在请求中核对消息来源和保存原文。"),
      ],
      lesson: { slug: "subagents-memory", anchor: "memory", label: "第六课 · 本次保存，下次加载" },
      evidence: [link(previous, 36, "memory.updated", "上次保存"), link(fresh, 2, "model.requested", "新会话加载")],
    },
    second: {
      prompt: "只读助手的首次请求也加载了记忆吗？",
      scene: "在新会话里，你按来源列出了两份首次请求的全部消息。主任务有 instruction、memory、user。只读助手只有 instruction、user。",
      options: [
        option("加载了，主任务和助手共用同一份请求预算。", "共享预算只影响还可以发几次请求。每个助手收到的消息要查它自己的快照。"),
        option("只有主任务带了来源为 memory 的消息。", "第 2 步有记忆消息，第 9 步没有。要判断任务说明有没有转述约定，还要再读正文。", true),
        option("助手没加载，说明上次保存的记忆已经失效。", "主任务已经加载了那条约定。子任务没有这条消息，不能据此推翻主任务的记录。"),
      ],
      lesson: { slug: "subagents-memory", anchor: "exercise", label: "第六课 · 比较主任务和子任务" },
      evidence: [link(fresh, 2, "model.requested", "主任务"), link(fresh, 9, "model.requested", "只读助手")],
    },
  };
}

// 构建期把每个情境与课程版本核对。浏览器只收到题目、解释及跳转位置。
export function buildSelfCheck(traces: ReadonlyMap<string, PublicTrace>): Topic[] {
  function trace(id: string) {
    const t = required(traces.get(id), id);
    check(t.id === id && t.capture.mode === "scripted" && t.source.kind === "pinned", "脚本录制 " + id);
    return t;
  }
  return [results(trace(one), trace(two)), writes(trace(denied), trace(allowed)), memory(trace(save), trace(next))];
}

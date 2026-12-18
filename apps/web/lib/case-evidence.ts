import type { PublicTrace } from "@harness/contracts";
import { loadLessonTrace } from "./content.js";
import type { loadCaseIntroductions } from "./content.js";
import { eventAt, required } from "./experiments.js";

type Intro = Awaited<ReturnType<typeof loadCaseIntroductions>>[number];
type Reference = { step: number; label: string };
type Target = { file: string; target: string; exists: boolean };
export type Branch = "scripted" | "denied" | "live";
export interface Decision {
  kind: "task" | "investigate" | "plan" | "write" | "artifact" | "verify" | "deny" | "stop" | "memory";
  seq: number;
  title: string;
  label: string;
  detail: string;
  body: string;
  text: string;
  links: Reference[];
  targets?: Target[];
  raw: string;
}
export interface CaseRecord {
  id: string;
  mode: Branch;
  capture: PublicTrace["capture"];
  count: number;
  approvals: number;
  requests: number;
  points: Decision[];
  focus: number;
  source: string;
}
function link(step: number, label: string): Reference {
  return { step, label };
}

function targets(content: string): Target[] {
  const value: unknown = JSON.parse(content);
  if (!Array.isArray(value)) throw new Error("没有链接核验清单");
  return value.map((item: unknown) => {
    if (
      item &&
      typeof item === "object" &&
      "file" in item &&
      "target" in item &&
      "exists" in item &&
      typeof item.file === "string" &&
      typeof item.target === "string" &&
      typeof item.exists === "boolean"
    ) {
      return { file: item.file, target: item.target, exists: item.exists };
    }
    throw new Error("无法识别链接核验结果");
  });
}

function extract(trace: PublicTrace, mode: Branch, hello: boolean): CaseRecord {
  const { events, capture, id, source } = trace;
  if (!capture.sanitized || source.kind !== "pinned" || (mode === "live") !== (capture.mode === "live")) {
    throw new Error("案例来源或录制模式不匹配 " + id);
  }
  const actor = mode === "live" ? "用户在终端" : "演示脚本";
  const points: Decision[] = [];
  const push = (point: Omit<Decision, "raw">) => {
    const e = required(
      events.find(v => v.seq === point.seq),
      "案例事件",
    );
    points.push({ ...point, raw: JSON.stringify(e, null, 2) });
  };
  // 按实际返回顺序收集结果。并行子任务完成顺序可能与调用顺序不同。
  const asked = events.filter(e => e.type === "tool.requested");
  const calls = events
    .filter(e => e.type === "tool.finished")
    .map(end => {
      const start = required(
        asked.find(e => e.agentId === end.agentId && e.payload.call.id === end.payload.callId && e.seq < end.seq),
        "工具调用",
      );
      const { name, arguments: args } = start.payload.call;
      return { start, end, name, path: typeof args.path === "string" ? args.path : "", text: end.payload.content };
    });
  const checks = calls.filter(c => c.name === "check_links" && !c.end.payload.isError);
  if (hello) {
    const input = required(
      calls.find(c => c.name === "read_file" && c.path === "request.md"),
      "任务文件",
    );
    push({
      kind: "task",
      seq: input.end.seq,
      title: "需求文件里写了什么？",
      label: "读取需求",
      detail: "request.md",
      body: "宿主从工作区读回了 request.md。文件里的要求还需要后续确认才能执行。",
      text: input.text,
      links: [],
    });
  } else {
    const found = checks.filter(c => c.end.parentAgentId !== null);
    const misses = calls.filter(c => c.name === "read_file" && c.end.payload.isError);
    const links = found.map(c => link(c.end.seq, c.end.agentId === "main-guide" ? "指南检查" : "入口检查"));
    for (const m of misses) links.push(link(m.end.seq, m.path + " 读取失败"));
    const broken = found.flatMap(c => targets(c.text));
    if (broken.length !== 2 || broken.some(row => row.exists)) throw new Error("缺少两处失效链接");
    push({
      kind: "investigate",
      seq: required(found.at(-1), "调查结果").end.seq,
      label: "两个子任务调查",
      title: "两份独立的调查结果",
      detail: "发现两处失效链接",
      targets: broken,
      text: "",
      links,
      body:
        "两个只读子任务各自检查一份文档。下方按工具返回顺序排列。" +
        (misses.length ? "真实录制中两次读取返回 FILE_NOT_FOUND。" : ""),
    });
  }

  const decisions = events.filter(e => e.type === "approval.resolved");
  const readbacks = [];
  for (const result of decisions) {
    const ask = required(
      events
        .filter(e => e.type === "approval.requested")
        .find(e => e.payload.approval.id === result.payload.approvalId),
      "审批申请",
    );
    const a = ask.payload.approval;
    if (a.digest !== result.payload.digest || ask.seq >= result.seq) throw new Error("审批摘要或顺序不匹配");
    if (a.kind === "plan") {
      if (result.payload.decision !== "allow") throw new Error("案例计划未获批准");
      push({
        kind: "plan",
        seq: result.seq,
        label: "确认执行计划",
        title: "计划已获批准",
        detail: "计划已通过",
        body: actor + "批准了这份计划。每一次具体写入仍需单独申请。",
        text: a.summary,
        links: [link(ask.seq, "计划申请")],
      });
    } else if (a.kind === "tool") {
      const change = required(
        calls.find(c => c.name === "write_file" && c.start.payload.call.id === a.callId),
        "写入结果",
      );
      if (change.end.seq <= result.seq) throw new Error("写入与审批顺序不符");
      if (result.payload.decision === "deny") {
        if (!change.end.payload.denied) throw new Error("错误的拒绝分支");
        push({
          kind: "deny",
          seq: change.end.seq,
          label: "写入被拒绝",
          title: hello ? "没有生成 hello.ts" : "修订在第一次写入前停止",
          detail: change.path,
          body:
            "计划已经通过，写入 " +
            change.path +
            " 的申请被拒绝。" +
            (hello ? "演示目录没有新增文件。" : "两份文档保留原文，之前找到的两条坏链仍未修复。"),
          text: change.text,
          links: [link(result.seq, "拒绝决定"), link(ask.seq, "写入申请")],
        });
      } else {
        const saved = required(
          calls.find(c => c.name === "read_file" && c.path === change.path && c.start.seq > change.end.seq),
          "写后读回",
        );
        if (
          change.end.payload.isError ||
          saved.end.payload.isError ||
          change.start.payload.call.arguments.content !== saved.text
        )
          throw new Error("读回与写入内容不符");
        readbacks.push(saved);
        push({
          kind: "write",
          seq: result.seq,
          label: "批准写入",
          detail: change.path,
          title: "写入 " + change.path,
          body: actor + "批准了这一次写入。" + change.text,
          text: saved.text,
          links: [link(ask.seq, "写入申请"), link(change.end.seq, "工具报告"), link(saved.end.seq, "读回文本")],
        });
      }
    }
  }
  const last = eventAt(trace, events.length, "run.finished");
  let focus: number;
  if (mode === "denied") {
    if (readbacks.length || last.payload.status !== "failed") throw new Error("拒绝后不能报告成功");
    focus = required(
      points.find(p => p.kind === "deny"),
      "拒绝结果",
    ).seq;
    push({
      kind: "stop",
      seq: last.seq,
      label: "运行结束",
      title: "任务未完成",
      detail: "任务未完成",
      body: last.payload.content,
      text: [last.payload.status, last.payload.code].join(" · "),
      links: [link(focus, "被拒的操作")],
    });
  } else if (hello) {
    const file = required(readbacks[0], "问候文件");
    focus = file.end.seq;
    push({
      kind: "artifact",
      seq: focus,
      label: "读回文件",
      title: "读回 hello.ts",
      detail: "核对 hello.ts",
      body:
        "读回文本与获批的写入内容一致。" +
        (mode === "live"
          ? "这个版本仅把空字符串替换为“朋友”。"
          : "这个版本先去掉两端的空白，名字只含空格时会使用“朋友”。"),
      text: file.text,
      links: [],
    });
  } else {
    const final = required(checks.at(-1), "复查结果");
    const verified = targets(final.text);
    if (readbacks.length !== 2 || verified.length !== 2 || !verified.every(v => v.exists))
      throw new Error("案例核验未通过");
    focus = final.end.seq;
    push({
      kind: "verify",
      seq: focus,
      label: "复查链接",
      title: "两条链接都找到了目标",
      detail: "两处目标均存在",
      body: "主任务读回了两份文档，再检查相对路径。以下结果来自工作区内的链接检查器。",
      targets: verified,
      text: "",
      links: readbacks.map(c => link(c.end.seq, "读回 " + c.path)),
    });
    const updates = events.filter(e => e.type === "memory.updated");
    const accepted = required(
      updates.find(e => e.payload.status === "accepted"),
      "记忆保存结果",
    );
    const proposal = required(
      updates.find(e => e.payload.status === "proposed" && e.payload.proposalId === accepted.payload.proposalId),
      "记忆提议",
    );
    const ask = required(
      events
        .filter(e => e.type === "approval.requested")
        .find(e => e.payload.approval.callId === proposal.payload.proposalId),
      "记忆审批",
    );
    const decision = required(
      decisions.find(e => e.payload.approvalId === ask.payload.approval.id && e.payload.decision === "allow"),
      "记忆批准",
    );
    if (
      proposal.payload.text !== accepted.payload.text ||
      proposal.seq >= decision.seq ||
      decision.seq >= accepted.seq
    )
      throw new Error("记忆记录不匹配");
    push({
      kind: "memory",
      seq: accepted.seq,
      label: "保存项目约定",
      title: "约定已确认保存",
      detail: "记忆已单独确认",
      body: "链接核验完成后，保存项目约定还需要独立确认。它将在下次运行时加载。",
      text: accepted.payload.text,
      links: [link(proposal.seq, "提出约定"), link(decision.seq, "批准保存")],
    });
  }
  return {
    id,
    mode,
    focus,
    count: events.length,
    approvals: decisions.length,
    points,
    capture,
    requests: events.filter(e => e.type === "model.requested").length,
    source: source.tag + " · " + source.commit,
  };
}

export async function caseEvidence(entry: Intro) {
  const live = entry.live;
  if (!live) throw new Error("缺少已登记的真实案例");
  const from = async (id: string, mode: Branch) =>
    extract(await loadLessonTrace(entry.lesson, id), mode, entry.id === "hello-workspace");
  return Promise.all([
    from(entry.allow.traceId, "scripted"),
    from(entry.deny.traceId, "denied"),
    from(live.id, "live"),
  ]);
}

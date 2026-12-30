import type { PublicTrace } from "@harness/contracts";
import { analysis } from "../exercises/observability/reference.ts";
import { extract } from "./observability-data.ts";

// 只接收已通过 parseTrace 的完整课程录制。区间保留原始时钟，事件以开始步编号。
export function buildEvidence(trace: PublicTrace) {
  const run = extract(trace);
  const start = trace.events[0]?.atMs;
  if (start === undefined) throw new Error("缺少运行起点");
  const rows = [...run.requests, ...run.tools, ...run.approvals].sort((a, b) => a.step - b.step);
  const boundaries = new Set([start, start + run.elapsedMs]);
  for (const row of rows) {
    boundaries.add(row.startMs);
    boundaries.add(row.endMs);
  }
  const intervals: { startMs: number; endMs: number; steps: number[] }[] = [];
  const byDepthMs = [0];
  let left = start;
  for (const right of [...boundaries].sort((a, b) => a - b)) {
    if (right === left) continue;
    const steps = rows.filter(row => row.startMs <= left && left < row.endMs).map(row => row.step);
    intervals.push({ startMs: left, endMs: right, steps });
    while (byDepthMs.length <= steps.length) byDepthMs.push(0);
    byDepthMs[steps.length] = (byDepthMs[steps.length] ?? 0) + right - left;
    left = right;
  }
  const sumMs = rows.reduce((sum, row) => sum + row.endMs - row.startMs, 0);
  const coveredMs = analysis.coveredMs(rows);
  const overlapMs = byDepthMs.slice(2).reduce((sum, duration) => sum + duration, 0);
  const uncoveredMs = run.elapsedMs - coveredMs;
  const extraMs = sumMs - coveredMs;
  if (byDepthMs[0] !== uncoveredMs || byDepthMs.reduce((sum, duration, depth) => sum + duration * depth, 0) !== sumMs) {
    throw new Error("录制区间与累计时长不一致");
  }
  const approvals = trace.events.filter(e => e.type === "approval.requested").map(event => {
    const { kind, callId } = event.payload.approval;
    // 记忆的 callId 指向提议。仅凭时间重合无法推断审批对象。
    const target = trace.events.find(e => e.seq < event.seq && e.agentId === event.agentId && (kind === "memory"
      ? e.type === "memory.updated" && e.payload.status === "proposed" && e.payload.proposalId === callId
      : e.type === "tool.requested" && e.payload.call.id === callId));
    if (!target) throw new Error("无法确认审批对象");
    return { step: event.seq, kind, target: target.seq };
  });
  return {
    source: { id: run.id, tag: run.tag },
    timing: { elapsedMs: run.elapsedMs, sumMs, coveredMs, uncoveredMs, overlapMs, extraMs, byDepthMs },
    intervals, approvals, repeats: analysis.repeats(run.tools), jump: analysis.largestJump(run.requests),
  };
}

// 仅投影本课要展示的量，省去工具参数、审批原文和消息正文。
export function buildLab(trace: PublicTrace) {
  if (trace.id !== "repo-review-live" || trace.source.kind !== "pinned" || trace.source.tag !== "course-v1-06") {
    throw new Error("需要第六课的文档修复录制");
  }
  const run = extract(trace);
  const { source, timing, approvals, repeats, jump, intervals } = buildEvidence(trace);
  const first = trace.events[0];
  if (!first || jump?.from !== 10 || jump.to !== 58) throw new Error("输入增长对应的请求发生变化");
  function request(step: number) {
    const row = run.requests.find(item => item.step === step);
    if (!row || row.inputTokens === null) throw new Error("缺少请求上报值");
    return { step, agent: row.agent, inputTokens: row.inputTokens, messageCount: row.messageCount, toolSteps: row.toolSteps };
  }
  function tool(step: number) {
    const row = run.tools.find(item => item.step === step);
    if (!row || row.agent !== "main" || row.outcome !== "ok") throw new Error("无法确认主任务工具证据");
    return row;
  }
  const delegate = tool(16);
  const write = tool(76);
  const decision = approvals.find(item => item.kind === "tool" && item.target === write.step);
  const approval = run.approvals.find(item => item.step === decision?.step);
  if (delegate.name !== "delegate_tasks" || write.name !== "write_file" || !approval
    || approval.startMs < write.startMs || approval.endMs > write.endMs) throw new Error("委派或审批证据有变化");
  const tracks = [
    ...["main", "main-readme", "main-guide"].map(agent => ({ agent, rows: run.requests.filter(item => item.agent === agent) })),
    { agent: "tools", rows: run.tools }, { agent: "approvals", rows: run.approvals },
  ].map(({ agent, rows }) => ({ agent, spans: rows.map(({ step, finish, startMs, endMs }) => ({ step, finish, startMs, endMs })) }));
  function result(step: number) {
    const row = trace.events.find(e => e.seq === step);
    if (row?.type !== "tool.finished") throw new Error("缺少工具返回");
    return row.payload.content;
  }
  function countLinks(step: number) {
    const rows: unknown = JSON.parse(result(step));
    if (!Array.isArray(rows) || rows.length !== 2) throw new Error("缺少两条链接的检查结果");
    let found = 0;
    for (const [index, value] of rows.entries()) {
      const item: unknown = value;
      if (typeof item !== "object" || !item || !("file" in item) || !("exists" in item)
        || typeof item.exists !== "boolean" || item.file !== ["README.md", "docs/guide.md"][index]) {
        throw new Error("链接与文件不匹配");
      }
      if (item.exists) found++;
    }
    return found;
  }
  const pairs = repeats.map(([before, after]) => {
    const earlier = tool(before);
    const later = tool(after);
    const call = trace.events.find(e => e.seq === before);
    if (call?.type !== "tool.requested") throw new Error("缺少同参调用");
    const file = call.payload.call.arguments.path;
    const title = typeof file === "string" ? file : earlier.name;
    const writes = trace.events.filter(e => e.seq > before && e.seq < after && e.type === "tool.requested"
      && e.payload.call.name === "write_file" && (file === undefined || e.payload.call.arguments.path === file))
      .map(e => tool(e.seq).step);
    const links = earlier.name === "check_links";
    if (!links) {
      const change = trace.events.find(e => e.seq === writes[0]);
      if (writes.length !== 1 || change?.type !== "tool.requested" || result(later.finish) !== change.payload.call.arguments.content) {
        throw new Error("写入与读回证据不匹配");
      }
    }
    return { before, after, resultBefore: earlier.finish, resultAfter: later.finish, title, writes,
      beforeCount: links ? countLinks(earlier.finish) : null, afterCount: links ? countLinks(later.finish) : null };
  });
  const parallel = intervals.find(interval => interval.steps.length === 3);
  if (!parallel || parallel.steps[0] !== delegate.step || pairs.length !== 3) throw new Error("并行或同参证据有变化");
  return {
    source, firstMs: first.atMs, timing, tracks, delegate, parallel, write, approval, pairs,
    bands: intervals.filter(row => row.steps.length > 0).map(({ startMs, endMs, steps }) => ({ startMs, endMs, depth: steps.length })),
    context: { previous: request(jump.from), interleaved: request(50), current: request(jump.to) },
  };
}

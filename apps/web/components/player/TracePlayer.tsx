"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PublicTrace, Snapshot, TraceEvent } from "@harness/contracts";
import { projectTrace } from "@harness/core/replay";
import { createStaticTraceSource } from "../../lib/trace-source.js";

type LoadState = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; trace: PublicTrace };
const eventNames: Record<TraceEvent["type"], string> = {
  "run.started": "运行开始", "model.requested": "请求模型", "model.responded": "模型回答",
  "tool.requested": "请求工具", "tool.finished": "工具结果", "run.finished": "运行结束",
  "approval.requested": "请求确认", "approval.resolved": "确认结果", "plan.updated": "计划更新",
  "context.changed": "上下文变化", "skill.loaded": "技能载入", "hook.resolved": "钩子结果",
  "agent.started": "子任务开始", "agent.finished": "子任务结束", "memory.updated": "记忆提议",
};
const source = createStaticTraceSource(process.env.NEXT_PUBLIC_BASE_PATH ?? "");
const contextStrategies = { truncate: "截断单条结果", clear: "清理旧结果", summarize: "摘要旧轮次" };

function eventSource(event: TraceEvent): "model" | "tool" | "host" {
  if (event.type.startsWith("model.")) return "model";
  if (event.type.startsWith("tool.")) return "tool";
  return "host";
}
function eventSummary(event: TraceEvent): string {
  switch (event.type) {
    case "run.started": return event.payload.input;
    case "model.requested": return `${event.payload.purpose === "summary" ? "摘要请求 · " : ""}上下文快照 ${event.payload.snapshotId}`;
    case "model.responded": return event.payload.message.toolCalls?.map(call => call.name).join("、") || event.payload.message.content.slice(0, 180);
    case "tool.requested": return `${event.payload.call.name} · ${JSON.stringify(event.payload.call.arguments)}`;
    case "tool.finished": return event.payload.isError ? "工具返回错误" : "工具返回结果";
    case "approval.requested": return event.payload.approval.kind === "plan" ? "确认完整计划" : event.payload.approval.kind === "memory" ? "确认跨会话记忆原文" : `确认本次调用 ${event.payload.approval.callId}`;
    case "approval.resolved": return `${event.payload.decision === "allow" ? "批准" : "拒绝"} · ${event.payload.reason}`;
    case "plan.updated": return `${event.payload.status === "approved" ? "已批准" : event.payload.status === "rejected" ? "已拒绝" : "草稿"} · ${event.payload.items.length} 条计划`;
    case "run.finished": return event.payload.status === "completed" ? "本次运行完成" : `运行状态：${event.payload.status}`;
    case "context.changed": return contextStrategies[event.payload.strategy];
    case "skill.loaded": return `按需载入 ${event.payload.name} · source=skill`;
    case "hook.resolved": return `${event.payload.hookId} · ${event.payload.decision === "allow" ? "允许" : "拒绝"} · ${event.payload.reason}`;
    case "agent.started": return `${event.payload.childId} · ${event.payload.task}`;
    case "agent.finished": return `${event.payload.childId} · ${event.payload.status}`;
    case "memory.updated": return `${event.payload.status === "proposed" ? "提议保存" : event.payload.status === "accepted" ? "已确认保存" : "未保存"} · ${event.payload.text}`;
    default: { const unreachable: never = event; return unreachable; }
  }
}

function eventContent(event: TraceEvent | undefined, trace: PublicTrace): string {
  if (!event) return "";
  switch (event.type) {
    case "run.started": return event.payload.input;
    case "tool.requested": return JSON.stringify(event.payload.call.arguments, null, 2);
    case "tool.finished": return event.payload.content;
    case "model.requested": return "宿主保存了本轮消息与工具定义的快照，再向模型发出请求。右侧可检查当时的请求上下文。";
    case "model.responded": return event.payload.message.content || JSON.stringify(event.payload.message.toolCalls, null, 2);
    case "approval.requested": return `${event.payload.approval.summary}\n\ncallId：${event.payload.approval.callId}\n摘要：${event.payload.approval.digest}\n本页只回放已记录的确认。`;
    case "approval.resolved": return `${event.payload.decision === "allow" ? "本次批准" : "本次拒绝"}\n原因：${event.payload.reason}\n摘要：${event.payload.digest}`;
    case "plan.updated": return `${eventSummary(event)}\n${event.payload.items.map((item, index) => `${index + 1}. ${item}`).join("\n")}`;
    case "run.finished": return event.payload.content;
    case "context.changed": return `${contextStrategies[event.payload.strategy]}\n处理前：${event.payload.beforeSnapshotId}\n处理后：${event.payload.afterSnapshotId}\n下方展示准备阶段的候选工作集。右侧仍是最近一次实际模型请求。`;
    case "skill.loaded": return `技能：${event.payload.name}\nsource=skill\n消息 ID：${event.payload.messageId}\n\n${trace.snapshots.flatMap(snapshot => snapshot.messages).find(message => message.id === event.payload.messageId && message.source === "skill")?.content ?? "资料快照不可用"}`;
    case "hook.resolved": return `${event.payload.hookId.startsWith("after-") ? "宿主执行后观察（不代表工具获准或成功）" : "宿主执行前检查"}\n${eventSummary(event)}\n调用 ID：${event.payload.callId}\n是否实际执行，请检查对应工具结果。`;
    case "agent.started": return `只读子任务：${event.payload.childId}\n独立调查输入：${event.payload.task}\n与父任务共享模型预算，不能写入、保存记忆或再次委派。`;
    case "agent.finished": return `子任务：${event.payload.childId}\n实际终止状态：${event.payload.status}\n${event.payload.content}\n结果数组按输入顺序返回，事件按实际完成顺序记录。`;
    case "memory.updated": return `${eventSummary(event)}\n原文：${event.payload.text}\n${event.payload.status === "accepted" ? "已保存，只在下次运行加载；不修改本次请求快照。" : event.payload.status === "rejected" ? "本次未保存新记忆。" : "仍在等待单独确认，尚未保存。"}`;
    default: return eventSummary(event);
  }
}

function ContextComparison({ before, after }: { before: Snapshot | undefined; after: Snapshot | undefined }) {
  if (!before || !after) return null;
  return <section className="context-comparison" data-testid="context-comparison" aria-label="上下文处理前后对比">
    <h3>上下文处理前后对比</h3><p>JSON 字符数包含消息、调用参数与工具定义，使用 UTF-16 长度，不是 token。</p>
    {[{ label: "处理前", snapshot: before }, { label: "处理后", snapshot: after }].map(({ label, snapshot }) => <details key={snapshot.id}>
      <summary>{label} · {JSON.stringify({ messages: snapshot.messages, tools: snapshot.tools }).length.toLocaleString("zh-CN")} 字符 · {snapshot.messages.length} 条消息</summary>
      <p className="snapshot-label">{snapshot.id}</p><ol>{snapshot.messages.map(message => <li key={message.id}><details>
        <summary><code>{message.id}</code> · {message.role} · source={message.source}{message.toolCallId ? ` · callId=${message.toolCallId}` : ""}</summary>
        <pre>{message.content}</pre>{message.toolCalls?.map(call => <pre key={call.id}>{JSON.stringify(call, null, 2)}</pre>)}
      </details></li>)}</ol>
    </details>)}
  </section>;
}

export function TracePlayer({ traceId }: { traceId: string }) {
  const [loaded, setLoaded] = useState<LoadState>({ kind: "loading" });
  useEffect(() => {
    const controller = new AbortController();
    source.load(traceId, controller.signal).then(trace => { if (!controller.signal.aborted) setLoaded({ kind: "ready", trace }); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setLoaded({ kind: "error", message: error instanceof Error ? error.message : "轨迹无法读取，请返回课程后重试。" }); });
    return () => { controller.abort(); };
  }, [traceId]);
  if (loaded.kind === "loading") return <p className="player-loading" role="status">正在读取运行记录…</p>;
  const lessonPath = traceId.startsWith("lesson-06-") || traceId.startsWith("repo-review-") ? "/learn/subagents-memory/" : traceId.startsWith("lesson-05-") ? "/learn/skills-hooks/" : traceId.startsWith("lesson-04-") ? "/learn/context-engineering/" : traceId.startsWith("lesson-03-") ? "/learn/permissions-planning/" : traceId === "lesson-02-scripted" ? "/learn/tools-events/" : "/learn/minimal-loop/";
  if (loaded.kind === "error") return <div className="player-error" role="alert"><h2>暂时无法播放</h2><p>{loaded.message}</p><Link href={lessonPath}>返回课程 →</Link></div>;
  return <Playback key={loaded.trace.id} trace={loaded.trace} />;
}

function Playback({ trace }: { trace: PublicTrace }) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"events" | "context">("events");
  const state = projectTrace(trace, step);
  const current = trace.events[state.step];
  const snapshot = trace.snapshots.find(entry => entry.id === state.snapshotId);
  const atEnd = state.step === trace.events.length - 1;
  useEffect(() => {
    if (!playing || atEnd) return;
    const timer = window.setTimeout(() => { setStep(value => Math.min(value + 1, trace.events.length - 1)); }, 1200);
    return () => { window.clearTimeout(timer); };
  }, [playing, atEnd, step, trace.events.length]);
  const jump = (next: number) => { setPlaying(false); setStep(Math.max(0, Math.min(trace.events.length - 1, next))); };
  return <div className="player">
    <div className="playback-toolbar"><div className="playback-controls"><button type="button" className="play-button" onClick={() => { if (atEnd) setStep(0); setPlaying(value => !value || atEnd); }}>{playing && !atEnd ? "暂停" : "播放"}</button><button type="button" onClick={() => jump(step - 1)} disabled={step === 0}>上一步</button><button type="button" onClick={() => jump(step + 1)} disabled={atEnd}>下一步</button><button type="button" className="reset-button" onClick={() => jump(0)}>重置</button></div><span className="step-position" data-testid="step-position" aria-live="polite">{state.step + 1} / {trace.events.length}</span><span className="playback-mode">已有记录 · 浏览器只回放</span></div>
    <div className="mobile-panel-tabs" role="group" aria-label="回放面板"><button type="button" aria-pressed={mobilePanel === "events"} onClick={() => setMobilePanel("events")}>事件与结果</button><button type="button" aria-pressed={mobilePanel === "context"} onClick={() => setMobilePanel("context")}>请求上下文</button></div>
    <div className="playback-grid" data-mobile-panel={mobilePanel}>
      <section className="events-panel"><div className="panel-heading"><h2>运行时间线</h2><span>{trace.events.length} 个事件</span></div><ol className="event-list">{trace.events.map((event, index) => <li key={event.id} className={`${index === step ? "current" : ""} ${index > step ? "future" : ""}`}><button type="button" onClick={() => jump(index)} aria-current={index === step ? "step" : undefined}><span className={`event-marker ${eventSource(event)}`}>{String(index + 1).padStart(2, "0")}</span><span className="event-description"><strong>{eventNames[event.type]}</strong><span>{event.parentAgentId !== null ? `${event.agentId} · ` : ""}{eventSummary(event)}</span></span><span className="event-time">{event.atMs} ms</span></button></li>)}</ol>
        <div className="event-detail"><p className="eyebrow">当前步骤 / {current ? eventNames[current.type] : "运行记录"}</p><h3>{current?.type === "tool.finished" ? "工具实际返回的内容" : "这一步发生了什么"}</h3><pre data-testid="event-content">{eventContent(current, trace)}</pre>
        {current ? <p className="source-location">Agent：<code>{current.agentId}</code> · 父 Agent：<code>{current.parentAgentId ?? "无（根任务）"}</code></p> : null}
        {current?.type === "context.changed" ? <ContextComparison before={trace.snapshots.find(entry => entry.id === current.payload.beforeSnapshotId)} after={trace.snapshots.find(entry => entry.id === current.payload.afterSnapshotId)} /> : null}
        {current?.type === "model.responded" ? <p className="usage-note">输入用量：{current.payload.usage.inputTokens ?? "未知"} · 输出用量：{current.payload.usage.outputTokens ?? "未知"}{current.payload.usage.source === "estimated" ? "（估算）" : ""}</p> : null}
        {current?.anchorId ? <p className="source-location">源码讲解位置：<code>{trace.anchors[current.anchorId]?.path}</code><span>锚点 {current.anchorId} · 开发预览</span></p> : null}</div>
      </section>
      <aside className="context-panel"><div className="panel-heading"><h2>请求上下文</h2><span>{snapshot ? `${snapshot.messages.length} 条消息` : "等待首次请求"}</span></div><p className="context-intro">检查模型在最近一次请求时实际看到的内容。</p>
        {snapshot ? <><div className="snapshot-label">快照 <code>{snapshot.id}</code></div><div className="message-stack">{snapshot.messages.map(message => <details key={message.id} className="context-message" open={message.role === "tool" || message.role === "user"}><summary><span className={`source-badge ${message.role === "tool" ? "tool" : message.role === "assistant" ? "model" : "host"}`}>{message.source === "summary" ? "历史摘要" : message.source === "skill" ? "技能" : message.source === "memory" ? "已确认记忆" : message.role === "system" ? "系统" : message.role === "user" ? "用户" : message.role === "tool" ? "工具" : "模型"}</span><code>{message.toolCallId ?? message.id}</code></summary><pre>{message.content || "（无文本，模型请求了工具）"}</pre>{message.toolCalls?.map(call => <pre key={call.id}>{JSON.stringify(call, null, 2)}</pre>)}</details>)}</div><details className="tool-definitions"><summary>本轮工具定义 · {snapshot.tools.length} 个</summary><pre>{JSON.stringify(snapshot.tools, null, 2)}</pre></details></> : <div className="context-empty"><span aria-hidden="true">{ "{ }" }</span><strong>快照尚未产生</strong><p>走到“请求模型”，查看这轮的消息和工具定义。</p></div>}
        <p className="context-note">历史快照不随后续运行变化。<br />这里展示公开消息，不包含隐藏推理。</p>
      </aside>
    </div>
  </div>;
}

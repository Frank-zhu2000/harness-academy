import { useState } from "react";
import type { PublicTrace, Snapshot } from "@harness/contracts";
import { selectSnapshot } from "@harness/core/replay";
import type { ReplayState } from "@harness/core/replay";
import { eventContent, eventNames } from "./event-text.js";

export function ContextInspector({
  trace,
  state,
  agentId,
}: {
  trace: PublicTrace;
  state: ReplayState;
  agentId: string;
}) {
  const [requestId, setRequestId] = useState("");
  const [view, setView] = useState<"request" | "history">("request");
  const requests = state.visibleEvents.filter(
    event => event.type === "model.requested" && event.agentId === state.activeAgentId,
  );
  const latest = requests.at(-1);
  const selectedId = requestId || (latest?.type === "model.requested" ? latest.payload.requestId : "");
  let snapshot: Snapshot | undefined;
  let error = "";
  if (selectedId) {
    try {
      snapshot = selectSnapshot(trace, selectedId);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "请求快照缺失。";
    }
  }
  const response = state.visibleEvents.find(
    event =>
      event.type === "model.responded" &&
      event.agentId === state.activeAgentId &&
      event.payload.requestId === selectedId,
  );
  const usage = response?.type === "model.responded" ? response.payload.usage : undefined;
  return (
    <aside className="context-panel">
      <div className="panel-heading">
        <h2>请求上下文</h2>
        <span>{snapshot ? `${snapshot.messages.length} 条消息` : "等待首次请求"}</span>
      </div>
      <p className="context-intro">检查 {state.activeAgentId} 在所选请求时实际看到的内容。</p>
      <div className="context-tabs" role="group" aria-label="上下文视图">
        <button type="button" aria-pressed={view === "request"} onClick={() => setView("request")}>
          本次请求
        </button>
        <button type="button" aria-pressed={view === "history"} onClick={() => setView("history")}>
          全部历史
        </button>
      </div>
      {requests.length ? (
        <label className="request-picker">
          检查模型请求
          <select
            aria-label="检查模型请求"
            value={selectedId}
            onChange={event => setRequestId(event.currentTarget.value)}
          >
            {requests.map(event =>
              event.type === "model.requested" ? (
                <option key={event.id} value={event.payload.requestId}>
                  {event.payload.requestId}
                  {event.payload.purpose === "summary" ? " · 摘要请求" : ""}
                </option>
              ) : null,
            )}
          </select>
        </label>
      ) : null}
      {view === "history" ? (
        <section data-testid="public-history" className="public-history">
          <p>
            截至当前步骤的公开事件历史{agentId ? `（${agentId}）` : "（全部 Agent）"}
            ，与本次请求的消息工作集分别保存。
          </p>
          <ol>
            {state.visibleEvents
              .filter(event => !agentId || event.agentId === agentId)
              .map(event => (
                <li key={event.id}>
                  <details>
                    <summary>
                      {event.seq} · {eventNames[event.type]} · {event.agentId}
                    </summary>
                    <pre tabIndex={0}>{eventContent(event, trace)}</pre>
                  </details>
                </li>
              ))}
          </ol>
        </section>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : snapshot ? (
        <>
          <div className="snapshot-label">
            快照 <code data-testid="snapshot-id">{snapshot.id}</code>
          </div>
          <p className="usage-note" data-testid="context-usage">
            输入用量：{usage?.inputTokens ?? "未知"} · 输出用量：{usage?.outputTokens ?? "未知"}
            {usage?.source === "estimated"
              ? "（估算）"
              : usage?.source === "reported"
                ? "（模型报告）"
                : "（未报告）"}
          </p>
          <div className="message-stack">
            {snapshot.messages.map(message => (
              <details
                key={message.id}
                className="context-message"
                open={message.role === "tool" || message.role === "user"}
              >
                <summary>
                  <span
                    className={`source-badge ${message.role === "tool" ? "tool" : message.role === "assistant" ? "model" : "host"}`}
                  >
                    {message.source === "summary"
                      ? "历史摘要"
                      : message.source === "skill"
                        ? "技能"
                        : message.source === "memory"
                          ? "已确认记忆"
                          : message.role === "system"
                            ? "系统"
                            : message.role === "user"
                              ? "用户"
                              : message.role === "tool"
                                ? "工具"
                                : "模型"}
                  </span>
                  <code>{message.toolCallId ?? message.id}</code>
                  <small>source={message.source}</small>
                </summary>
                <pre tabIndex={0}>{message.content || "（无文本，模型请求了工具）"}</pre>
                {message.toolCalls?.map(call => (
                  <pre key={call.id}>{JSON.stringify(call, null, 2)}</pre>
                ))}
              </details>
            ))}
          </div>
          <details className="tool-definitions">
            <summary>本轮工具定义 · {snapshot.tools.length} 个</summary>
            <pre tabIndex={0}>{JSON.stringify(snapshot.tools, null, 2)}</pre>
          </details>
        </>
      ) : (
        <div className="context-empty">
          <span aria-hidden="true">{"{ }"}</span>
          <strong>快照尚未产生</strong>
          <p>走到“请求模型”，查看这轮的消息和工具定义。</p>
        </div>
      )}
      <p className="context-note">
        历史快照不随后续运行变化。
        <br />
        这里展示公开消息，不包含隐藏推理。
      </p>
    </aside>
  );
}

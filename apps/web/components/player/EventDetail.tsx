import type { PublicTrace, Snapshot, TraceEvent } from "@harness/contracts";
import { eventContent, eventNames } from "./event-text.js";

function ContextComparison({ before, after }: { before: Snapshot | undefined; after: Snapshot | undefined }) {
  if (!before || !after) return null;
  return (
    <section className="context-comparison" data-testid="context-comparison" aria-label="上下文处理前后对比">
      <h3>上下文处理前后对比</h3>
      <p>JSON 字符数包含消息、调用参数与工具定义，使用 UTF-16 长度，不是 token。</p>
      {[
        { label: "处理前", snapshot: before },
        { label: "处理后", snapshot: after },
      ].map(({ label, snapshot }) => (
        <details key={snapshot.id}>
          <summary>
            {label} ·{" "}
            {JSON.stringify({ messages: snapshot.messages, tools: snapshot.tools }).length.toLocaleString("zh-CN")}{" "}
            字符 · {snapshot.messages.length} 条消息
          </summary>
          <p className="snapshot-label">{snapshot.id}</p>
          <ol>
            {snapshot.messages.map(message => (
              <li key={message.id}>
                <details>
                  <summary>
                    <code>{message.id}</code> · {message.role} · source={message.source}
                    {message.toolCallId ? ` · callId=${message.toolCallId}` : ""}
                  </summary>
                  <pre>{message.content}</pre>
                  {message.toolCalls?.map(call => (
                    <pre key={call.id}>{JSON.stringify(call, null, 2)}</pre>
                  ))}
                </details>
              </li>
            ))}
          </ol>
        </details>
      ))}
    </section>
  );
}

export function EventDetail({
  trace,
  current,
  notes,
}: {
  trace: PublicTrace;
  current: TraceEvent | undefined;
  notes: Readonly<Record<string, string>>;
}) {
  return (
    <div className="event-detail">
      <p className="eyebrow">当前步骤 / {current ? eventNames[current.type] : "运行记录"}</p>
      <h3>{current?.type === "tool.finished" ? "工具实际返回的内容" : "这一步发生了什么"}</h3>
      <pre data-testid="event-content" tabIndex={0}>
        {eventContent(current, trace)}
      </pre>
      {current && notes[current.id] ? (
        <aside className="author-note" data-testid="author-note">
          <strong>作者讲解</strong>
          <p>{notes[current.id]}</p>
        </aside>
      ) : null}
      {current ? (
        <p className="source-location">
          Agent：<code>{current.agentId}</code> · 父 Agent：<code>{current.parentAgentId ?? "无（根任务）"}</code>
        </p>
      ) : null}
      {current && (
        <details key={current.id}>
          <summary>事件原文</summary>
          <pre tabIndex={0}>{JSON.stringify(current, null, 2)}</pre>
        </details>
      )}
      {current?.type === "context.changed" ? (
        <ContextComparison
          before={trace.snapshots.find(entry => entry.id === current.payload.beforeSnapshotId)}
          after={trace.snapshots.find(entry => entry.id === current.payload.afterSnapshotId)}
        />
      ) : null}
      {current?.type === "model.responded" ? (
        <p className="usage-note">
          输入用量：{current.payload.usage.inputTokens ?? "未知"} · 输出用量：
          {current.payload.usage.outputTokens ?? "未知"}
          {current.payload.usage.source === "estimated" ? "（估算）" : ""}
        </p>
      ) : null}
    </div>
  );
}

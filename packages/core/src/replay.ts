import type { PublicTrace, RunStatus, Snapshot, TraceEvent } from "@harness/contracts";

export interface ReplayState {
  step: number;
  activeAgentId: string;
  visibleEvents: TraceEvent[];
  snapshotId: string | null;
  lastContent: string;
  status: "idle" | RunStatus;
}
export function projectTrace(trace: PublicTrace, requestedStep: number, selectedAgentId?: string): ReplayState {
  const step = Math.max(0, Math.min(trace.events.length - 1, Number.isFinite(requestedStep) ? Math.floor(requestedStep) : 0));
  const rootId = trace.events[0]?.agentId ?? "main";
  const visibleEvents = structuredClone(trace.events.slice(0, step + 1));
  const activeAgentId = selectedAgentId || visibleEvents.at(-1)?.agentId || rootId;
  if (!trace.events.some(event => event.agentId === activeAgentId)) throw new Error("回放中不存在这个 Agent。");
  let snapshotId: string | null = null;
  let lastContent = "";
  let status: ReplayState["status"] = "idle";
  for (const event of visibleEvents) {
    if (event.agentId === activeAgentId) {
      if (event.type === "model.requested") snapshotId = event.payload.snapshotId;
      if (event.type === "model.responded") lastContent = event.payload.message.content;
      if (event.type === "tool.finished" || event.type === "run.finished") lastContent = event.payload.content;
    }
    if (event.type === "run.finished") {
      if (event.agentId === rootId) status = event.payload.status;
    }
  }
  return { step, activeAgentId, visibleEvents, snapshotId, lastContent, status };
}

export function selectSnapshot(trace: PublicTrace, requestId: string): Snapshot {
  const request = trace.events.find(event => event.type === "model.requested" && event.payload.requestId === requestId);
  if (request?.type !== "model.requested") throw new Error(`找不到模型请求：${requestId}。`);
  const snapshot = trace.snapshots.find(entry => entry.id === request.payload.snapshotId);
  if (!snapshot) throw new Error(`请求 ${requestId} 的快照缺失，不能用其他快照替代。`);
  return structuredClone(snapshot);
}

export interface PlayerLocation { step: number; agentId: string }

function parsePlayerLocation(url: URL, trace: PublicTrace): { location: PlayerLocation; notice: string | null } {
  const steps = url.searchParams.getAll("step");
  const rawStep = steps[0];
  const numeric = Number(rawStep ?? "1");
  const badStep = steps.length > 1 || (rawStep !== undefined
    && (!/^[1-9]\d*$/u.test(rawStep) || !Number.isSafeInteger(numeric) || numeric > trace.events.length));
  const agents = url.searchParams.getAll("agent");
  const rawAgent = agents[0] ?? "";
  // 空串只表示全部 Agent；事件契约禁止空的 Agent ID，因此不会与真实任务重名。
  const badAgent = agents.length > 1 || (rawAgent !== "" && !trace.events.some(event => event.agentId === rawAgent));
  const notices = [badStep ? "URL 步骤无效，已回退到第 1 步。" : "", badAgent ? "URL Agent 无效，已回退为全部 Agent。" : ""].filter(Boolean);
  return { location: { step: badStep ? 0 : numeric - 1, agentId: badAgent ? "" : rawAgent }, notice: notices.length ? notices.join(" ") : null };
}

export function readPlayerLocation(url: URL, trace: PublicTrace): PlayerLocation { return parsePlayerLocation(url, trace).location; }
export function getPlayerLocationNotice(url: URL, trace: PublicTrace): string | null { return parsePlayerLocation(url, trace).notice; }
export function writePlayerLocation(url: URL, location: PlayerLocation): string {
  if (!Number.isSafeInteger(location.step) || location.step < 0 || location.step >= Number.MAX_SAFE_INTEGER) throw new TypeError("步骤必须是有效的非负整数。");
  const next = new URL(url.href);
  next.searchParams.set("step", String(location.step + 1));
  if (location.agentId) next.searchParams.set("agent", location.agentId); else next.searchParams.delete("agent");
  return `${next.pathname}${next.search}${next.hash}`;
}

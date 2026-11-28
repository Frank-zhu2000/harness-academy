import type { PublicTrace, RunStatus, TraceEvent } from "@harness/contracts";

export interface ReplayState {
  step: number;
  activeAgentId: string;
  visibleEvents: TraceEvent[];
  snapshotId: string | null;
  lastContent: string;
  status: "idle" | RunStatus;
}
export function projectTrace(trace: PublicTrace, requestedStep: number): ReplayState {
  const step = Math.max(0, Math.min(trace.events.length - 1, Number.isFinite(requestedStep) ? Math.floor(requestedStep) : 0));
  const rootId = trace.events[0]?.agentId ?? "main";
  const visibleEvents = structuredClone(trace.events.slice(0, step + 1));
  let snapshotId: string | null = null;
  let lastContent = "";
  let status: ReplayState["status"] = "idle";
  for (const event of visibleEvents) {
    if (event.type === "model.requested") snapshotId = event.payload.snapshotId;
    if (event.type === "model.responded") lastContent = event.payload.message.content;
    if (event.type === "tool.finished") lastContent = event.payload.content;
    if (event.type === "run.finished") {
      lastContent = event.payload.content;
      if (event.agentId === rootId) status = event.payload.status;
    }
  }
  return { step, activeAgentId: visibleEvents.at(-1)?.agentId ?? rootId, visibleEvents, snapshotId, lastContent, status };
}

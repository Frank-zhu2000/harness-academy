import type { ApprovalRequest, Message, RunMode, RunStatus, Snapshot, ToolCall, ToolDefinition, TraceEvent, Usage } from "@harness/contracts";

export interface ModelRequest {
  messages: readonly Message[];
  tools: readonly ToolDefinition[];
  purpose: "task" | "summary";
}
export interface ModelResponse {
  message: Message;
  usage: Usage;
  finish: "complete" | "tools" | "refusal" | "limit";
}
export interface ModelPort {
  complete(request: ModelRequest, signal: AbortSignal): Promise<ModelResponse>;
}
export interface RunScope {
  agentId: string;
  parentAgentId: string | null;
  depth: number;
  mode: RunMode;
  budget: { remaining: number };
}
export interface ToolResult {
  callId: string;
  content: string;
  isError: boolean;
  denied: boolean;
}
export interface ToolExecutor {
  definitions(): readonly ToolDefinition[];
  execute(call: ToolCall, scope: RunScope, signal: AbortSignal): Promise<ToolResult>;
}
export interface EventContext {
  agentId: string;
  parentAgentId: string | null;
  anchorId: string | null;
}
export interface RecordedRun { events: TraceEvent[]; snapshots: Snapshot[] }
export interface TraceRecorder {
  emit<T extends TraceEvent["type"]>(type: T, payload: Extract<TraceEvent, { type: T }>["payload"], context: EventContext): void;
  snapshot(snapshot: Snapshot): void;
  read(): RecordedRun;
}
export interface ApprovalPort {
  decide(request: ApprovalRequest, signal: AbortSignal): Promise<{ decision: "allow" | "deny"; reason: string }>;
}
export interface RunDependencies {
  model: ModelPort;
  tools: ToolExecutor;
  recorder: TraceRecorder;
  scope: RunScope;
  signal: AbortSignal;
  maxSteps: number;
  instructions?: string;
  memories?: readonly string[];
  settle?: () => Promise<void>;
  guardCompletion?: () => { code: string; content: string } | null;
  afterTool?: (call: Readonly<ToolCall>, result: Readonly<ToolResult>) => readonly Message[];
  prepare?: (messages: readonly Message[]) => Promise<readonly Message[]>;
}
export interface RunResult {
  status: RunStatus;
  content: string;
  code: string | null;
  messages: Message[];
}

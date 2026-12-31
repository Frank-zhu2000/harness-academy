import type { Limits, Reason, Refusal, Result } from "../resource-budget/types.ts";

export type TaskId = "intro" | "guide";
export type Artifacts = Readonly<Partial<Record<TaskId, "verified">>>;
export type Handoff = { done: TaskId[]; remaining: TaskId[]; reason: Reason | null };
export type Attempt = Readonly<{ id: string; approvedFor: string | null; nowMs: number }>;
export type Block = Refusal | "NOT_BUDGET_PAUSE" | "NOT_BLOCKED_REQUEST" | "STALE_CLOCK" | "OPEN_USAGE" | "OVER_RESERVATION" | "APPROVAL";
export type Decision = { kind: "blocked"; reason: Block } | { kind: "eligible"; id: string };
export interface RecoveryPolicy {
  handoff(this: void, run: Result, artifacts: Artifacts): Handoff;
  resume(this: void, limits: Limits, run: Result, attempt: Attempt): Decision;
}

import type { Limits, Result } from "../resource-budget/types.ts";
import type { Artifacts, Attempt, Block, Decision, Handoff, TaskId } from "./types.ts";

const tasks: readonly TaskId[] = ["intro", "guide"];
const blocked = (reason: Block): Decision => ({ kind: "blocked", reason });

export function handoff(run: Result, artifacts: Artifacts): Handoff {
  const done: TaskId[] = [];
  const remaining: TaskId[] = [];
  for (const id of tasks) {
    const returned = run.rows.some(row => row.kind === "receipt" && row.id === id);
    (returned && artifacts[id] === "verified" ? done : remaining).push(id);
  }
  return { done, remaining, reason: run.stop?.reason ?? null };
}

export function resume(limits: Limits, run: Result, attempt: Attempt): Decision {
  const { rows, stop, ledger } = run;
  const { id, approvedFor, nowMs } = attempt;
  if (rows.some(row => row.kind === "receipt" && row.settlement.kind === "overrun")) return blocked("OVER_RESERVATION");
  const unresolved = new Set<string>();
  for (const row of rows) {
    if (row.kind === "reserved") unresolved.add(row.id);
    if (row.kind === "receipt" && row.settlement.kind === "paid") unresolved.delete(row.id);
  }
  if (unresolved.size > 0 || ledger.held.credits !== 0 || ledger.held.tokens !== 0) return blocked("OPEN_USAGE");
  if (!stop || (stop.reason !== "CREDIT_LIMIT" && stop.reason !== "TOKEN_LIMIT")) return blocked("NOT_BUDGET_PAUSE");
  const refusal = rows.find(row => row.kind === "refused" && row.id === stop.id && row.atMs === stop.atMs && row.reason === stop.reason);
  if (!refusal || refusal.kind !== "refused" || id !== refusal.id || rows.some(row => row.id === id && row.kind === "reserved")) {
    return blocked("NOT_BLOCKED_REQUEST");
  }
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 || rows.some(row => row.atMs > nowMs)) return blocked("STALE_CLOCK");
  if (approvedFor !== id) return blocked("APPROVAL");
  if (nowMs >= limits.deadlineMs) return blocked("DEADLINE");
  if (ledger.requests >= limits.requests) return blocked("REQUEST_LIMIT");
  if (ledger.paid.tokens + refusal.quote.tokens > limits.tokens) return blocked("TOKEN_LIMIT");
  if (ledger.paid.credits + refusal.quote.credits > limits.credits) return blocked("CREDIT_LIMIT");
  return { kind: "eligible", id };
}

import type { Limits, Result } from "../resource-budget/types.ts";
import type { Artifacts, Attempt, Decision, Handoff, TaskId } from "./types.ts";

export function handoff(run: Result, artifacts: Artifacts): Handoff {
  // 第一步：产物核对和回执缺一不可。修正下面只要求其中一项的判断。
  const tasks: readonly TaskId[] = ["intro", "guide"];
  const done = tasks.filter(id => artifacts[id] === "verified" || run.rows.some(row => row.kind === "receipt" && row.id === id));
  return { done, remaining: tasks.filter(id => !done.includes(id)), reason: run.stop?.reason ?? null };
}

export function resume(_limits: Limits, _run: Result, attempt: Attempt): Decision {
  // 第二步：批准之前要核实账本、恢复对象和当前限制。此处只检查了审批。
  return attempt.approvedFor === attempt.id
    ? { kind: "eligible", id: attempt.id }
    : { kind: "blocked", reason: "APPROVAL" };
}

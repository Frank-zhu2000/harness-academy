import type { Admission, Append, Decision, RecordState, Timeout } from "./types.ts";

function same(a: Append, b: Append) {
  return a.key === b.key && a.board === b.board && a.text === b.text;
}

export function admit(request: Append, current: RecordState | undefined): Admission {
  if (!current) return { kind: "reserve" };
  if (!same(request, current.request)) return { kind: "conflict" };
  if (current.kind === "pending") return { kind: "wait" };
  return { kind: "reuse", receipt: current.receipt };
}

export function afterTimeout(state: Timeout): Decision {
  const { request, lookup, approved, attempts, nowMs, deadlineMs, protectedUntilMs } = state;
  // 已有记录只用于核对，不启动新写入。
  if (lookup.kind === "committed" || lookup.kind === "pending") {
    if (!same(request, lookup.request)) return { kind: "conflict" };
    if (lookup.kind === "pending") return { kind: "wait" };
    return { kind: "reuse", receipt: lookup.receipt };
  }
  if (!approved || !same(request, approved)) return { kind: "stop", reason: "APPROVAL" };
  if (attempts !== 1 && attempts !== 2) return { kind: "stop", reason: "LIMIT" };
  const atMs = nowMs + (attempts === 1 ? 5 : 10);
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 || !Number.isSafeInteger(deadlineMs) || atMs >= deadlineMs) {
    return { kind: "stop", reason: "DEADLINE" };
  }
  // 工具拒绝到期及之后的到达。防重承诺必须覆盖所有还能被接纳的迟到请求。
  if (protectedUntilMs === null || !Number.isSafeInteger(protectedUntilMs) || protectedUntilMs < deadlineMs) {
    return { kind: "stop", reason: "NO_GUARANTEE" };
  }
  return { kind: "retry", request, atMs };
}

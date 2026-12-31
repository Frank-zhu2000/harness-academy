import type { Admission, Append, Lookup, Policy, RecordState } from "./types.ts";

export type Scenario = "ok" | "lost-write" | "lost-ack" | "late" | "pending" | "overlap"
  | "unavailable" | "legacy" | "short-window" | "exhausted" | "deadline" | "revoked";
export const scenarios: readonly Scenario[] = [
  "ok", "lost-write", "lost-ack", "late", "pending", "overlap",
  "unavailable", "legacy", "short-window", "exhausted", "deadline", "revoked",
];
const original: Append = Object.freeze({ key: "K17", board: "ops", text: "请复核指南页链接" });
const cost = 4;
type Event = { time: number; attempt: number; kind: Admission["kind"] | "send" | "timeout" | "commit" | "deny"; detail: string };

// 每次运行一个内存工具。查询与占位同步完成，提交可能晚于下一次到达。
function tool(policy: Policy, protectedUntilMs: number | null, deadlineMs: number, events: Event[]) {
  const records = new Map<string, RecordState>();
  const entries: Append[] = [];
  function lookup(time: number): Lookup {
    if (protectedUntilMs === null || time >= protectedUntilMs) return { kind: "unavailable" };
    return records.get(original.key) ?? { kind: "missing" };
  }
  function receive(request: Append, attempt: number, time: number) {
    if (time >= deadlineMs) return "DEADLINE";
    const protectedNow = protectedUntilMs !== null && time < protectedUntilMs;
    const action: Admission = protectedNow ? policy.admit(request, records.get(request.key)) : { kind: "reserve" };
    const detail = action.kind === "reuse" ? action.receipt : request.key;
    events.push({ time, attempt, kind: action.kind, detail });
    if (action.kind === "reuse") return action.receipt;
    if (action.kind === "conflict") return "CONFLICT";
    if (action.kind === "wait") return "WAIT";
    if (protectedNow) records.set(request.key, { kind: "pending", request });
    return (at: number) => {
      entries.push(request);
      const receipt = "R" + entries.length;
      if (protectedNow) records.set(request.key, { kind: "committed", request, receipt });
      events.push({ time: at, attempt, kind: "commit", detail: receipt });
      return receipt;
    };
  }
  return { lookup, receive, totals: () => ({ writes: entries.length, credits: entries.length * cost }) };
}

// 单独演示两次投递，只改变第二次使用的键。两组账本彼此隔离。
export function compare(policy: Policy) {
  function pair(key: string) {
    const server = tool(policy, 40, 40, []);
    const receipts = [original, { ...original, key }].map((request, index) => {
      const arrival = server.receive(request, index + 1, index);
      return typeof arrival === "function" ? arrival(index) : arrival;
    });
    return { sends: receipts.length, receipts, ...server.totals() };
  }
  return { same: pair(original.key), fresh: pair("K18") };
}

const evidence = { pending: "执行中", committed: "已提交", unavailable: "无法查询", missing: "暂无记录" };

export function run(name: Scenario, policy: Policy) {
  const events: Event[] = [];
  const sentAt: number[] = [];
  const deadlineMs = name === "deadline" ? 10 : 40;
  const protectedUntilMs = name === "legacy" ? null : name === "short-window" ? 9 : 40;
  const server = tool(policy, protectedUntilMs, deadlineMs, events);
  // 故障只影响送达、回执或查询。策略看不到场景名或事后账本。
  const approved = (time: number) => name === "revoked" && time >= 8 ? null : original;
  let delayed: { time: number; settle(): void } | undefined;
  function advance(time: number) {
    if (delayed && delayed.time <= time) {
      const current = delayed;
      delayed = undefined;
      current.settle();
    }
  }
  function attemptAt(time: number): string {
    advance(time);
    const attempt = sentAt.length + 1;
    if (!approved(time) || time >= deadlineMs) {
      const reason = approved(time) ? "DEADLINE" : "APPROVAL";
      events.push({ time, attempt, kind: "deny", detail: reason });
      return reason;
    }
    sentAt.push(time);
    events.push({ time, attempt, kind: "send", detail: original.key });
    if (name === "exhausted" || (attempt === 1 && (name === "lost-write" || name === "deadline" || name === "revoked"))) {
      return timeout(time + 5);
    }
    if (attempt === 1 && name === "late") {
      delayed = { time: 12, settle: () => {
        const first = server.receive(original, 1, 12);
        if (typeof first === "function") first(12);
      } };
      return timeout(5);
    }
    const arrival = server.receive(original, attempt, time);
    if (typeof arrival !== "function") return arrival;
    if (attempt === 1 && (name === "pending" || name === "overlap")) {
      delayed = { time: 12, settle: () => { arrival(12); } };
      return timeout(5);
    }
    advance(time + 1);
    const receipt = arrival(time + 1);
    return attempt === 1 && name !== "ok" ? timeout(5) : receipt;
  }
  function timeout(nowMs: number): string {
    advance(nowMs);
    const lookup: Lookup = name === "overlap" || name === "unavailable" || name === "short-window"
      ? { kind: "unavailable" } : server.lookup(nowMs);
    const attempts = sentAt.length;
    events.push({ time: nowMs, attempt: attempts, kind: "timeout", detail: evidence[lookup.kind] });
    const decision = policy.afterTimeout({ request: original, approved: approved(nowMs), lookup,
      attempts, nowMs, deadlineMs, protectedUntilMs });
    switch (decision.kind) {
      case "wait": return "WAIT";
      case "conflict": return "CONFLICT";
      case "reuse": return decision.receipt;
      case "stop": return decision.reason;
      case "retry": {
        // 即使策略有误，实验也不能无限递归或偷偷替换获批操作。
        const { request, atMs } = decision;
        if (attempts >= 3 || !Number.isSafeInteger(atMs) || atMs <= nowMs || request.key !== original.key
          || request.board !== original.board || request.text !== original.text) return "INVALID_RETRY";
        return attemptAt(atMs);
      }
    }
  }
  const result = attemptAt(0);
  advance(Number.POSITIVE_INFINITY);
  return { result, events, sentAt, sends: sentAt.length, ...server.totals() };
}

import { amount } from "./types.ts";
import type { Amount, Job, Ledger, Policy, Result, Row, Scenario } from "./types.ts";

type Tick = { kind: "start"; atMs: number; job: Job }
  | { kind: "finish"; atMs: number; job: Extract<Job, { receipt: object }> };

// 排程是固定测试数据。限制量级，让所有整数运算都在安全范围内。
function schedule({ limits, jobs }: Scenario) {
  const ticks: Tick[] = [];
  const seen = new Set<string>();
  function check(n: number) {
    if (!Number.isSafeInteger(n) || n < 0 || n > 1_000_000_000) throw new Error("样本数值越界");
  }
  if (jobs.length > 10_000) throw new Error("样本动作过多");
  Object.values(limits).forEach(check);
  for (const job of jobs) {
    if (seen.has(job.id)) throw new Error("动作编号重复");
    seen.add(job.id);
    check(job.atMs);
    ticks.push({ kind: "start", atMs: job.atMs, job });
    if ("receipt" in job) {
      check(job.action.input);
      check(job.action.maxOutput);
      const { atMs, usage } = job.receipt;
      check(atMs);
      if (atMs <= job.atMs) throw new Error("回执必须晚于请求");
      if (usage.input !== null) check(usage.input);
      if (usage.output !== null) check(usage.output);
      ticks.push({ kind: "finish", atMs, job });
    }
  }
  // 同时刻先完成结算，再按清单顺序尝试开始。每个请求只登记一份回执。
  return ticks.sort((a, b) => a.atMs - b.atMs || Number(a.kind === "start") - Number(b.kind === "start"));
}

function adjust(total: Amount, delta: Amount, sign = 1): Amount {
  return { tokens: total.tokens + sign * delta.tokens, credits: total.credits + sign * delta.credits };
}

export function simulate(scenario: Scenario, policy: Policy): Result {
  const pending = new Map<string, Amount>();
  let ledger: Ledger = { requests: 0, tools: 0, paid: amount(0, 0), held: amount(0, 0) };
  let stop: Result["stop"] = null;
  const rows: Row[] = [];
  for (const tick of schedule(scenario)) {
    const { atMs } = tick;
    const { id, actor } = tick.job;
    if (tick.kind === "finish") {
      const quote = pending.get(id);
      if (!quote) continue; // 没有发出的请求也不会有回执。
      pending.delete(id);
      const { usage } = tick.job.receipt;
      const settlement = policy.settle(tick.job.action, usage);
      if (settlement.kind === "unknown") {
        // 没有可靠用量，继续占用这笔预留。只记录第一次停止原因。
        stop ??= { id, atMs, reason: "USAGE_UNKNOWN" };
      } else {
        ledger = { ...ledger, held: adjust(ledger.held, quote, -1), paid: adjust(ledger.paid, settlement.actual) };
        if (settlement.kind === "overrun") stop ??= { id, atMs, reason: "OVER_RESERVATION" };
      }
      rows.push({ kind: "receipt", id, actor, atMs, ledger, usage, settlement });
      continue;
    }
    if (stop) continue;
    const { action } = tick.job;
    const quote = action.kind === "model" ? policy.reserve(action) : amount(0, 0);
    const reason = policy.refuse(scenario.limits, ledger, atMs, action, quote);
    if (reason !== null) {
      stop = { id, atMs, reason };
      rows.push({ kind: "refused", id, actor, atMs, ledger, reason, quote });
      continue;
    }
    if ("receipt" in tick.job) {
      // 所有执行者同步占用同一份预算。下一笔判断之前不会等待模型返回。
      pending.set(id, quote);
      ledger = { ...ledger, requests: ledger.requests + 1, held: adjust(ledger.held, quote) };
      rows.push({ kind: "reserved", id, actor, atMs, ledger, request: tick.job.action, quote });
    } else {
      ledger = { ...ledger, tools: ledger.tools + 1 };
      rows.push({ kind: "tool", id, actor, atMs, ledger, name: tick.job.action.name, result: tick.job.result });
    }
  }
  return { ledger, stop, rows };
}

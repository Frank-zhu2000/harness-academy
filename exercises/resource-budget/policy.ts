import { amount } from "./types.ts";
import type { Policy } from "./types.ts";

// 这是要修的三处策略。运行 node budget.ts check，按组查看第一条失败。
export const policy: Policy = {
  reserve(request) {
    // 任务一：如果回复写到允许的最大长度，这笔预留够吗？
    return amount(request.input, 0);
  },
  refuse(limits, ledger, atMs, action, next) {
    // 任务二：同一毫秒来了两个子任务，第一笔还没有回执。
    if (atMs > limits.deadlineMs) return "DEADLINE";
    if (action.kind === "tool") return null;
    if (ledger.requests >= limits.requests) return "REQUEST_LIMIT";
    if (ledger.paid.tokens + next.tokens > limits.tokens) return "TOKEN_LIMIT";
    return null;
  },
  settle(request, usage) {
    // 任务三：一份回执缺少输出用量。现在可以释放预留吗？
    return { kind: "paid", actual: amount(usage.input ?? request.input, usage.output ?? 0) };
  },
};

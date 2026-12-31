import { amount } from "./types.ts";
import type { Policy } from "./types.ts";

export const policy: Policy = {
  reserve(request) {
    return amount(request.input, request.maxOutput);
  },
  refuse(limits, ledger, atMs, action, next) {
    if (atMs >= limits.deadlineMs) return "DEADLINE";
    if (action.kind === "tool") return ledger.tools >= limits.tools ? "TOOL_LIMIT" : null;
    if (ledger.requests >= limits.requests) return "REQUEST_LIMIT";
    if (ledger.paid.tokens + ledger.held.tokens + next.tokens > limits.tokens) return "TOKEN_LIMIT";
    if (ledger.paid.credits + ledger.held.credits + next.credits > limits.credits) return "CREDIT_LIMIT";
    return null;
  },
  settle(request, usage) {
    const { input, output } = usage;
    if (usage.source !== "reported" || input === null || output === null) return { kind: "unknown" };
    const overrun = input > request.input || output > request.maxOutput;
    return { kind: overrun ? "overrun" : "paid", actual: amount(input, output) };
  },
};

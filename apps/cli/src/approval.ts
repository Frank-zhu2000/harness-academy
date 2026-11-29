import { createInterface } from "node:readline/promises";
import type { ApprovalPort } from "@harness/core";

type TerminalIO = { input: NodeJS.ReadableStream & { readonly isTTY?: boolean }; output: NodeJS.WritableStream };

export function createTerminalApproval(io: TerminalIO = { input: process.stdin, output: process.stdout }): ApprovalPort {
  return {
    async decide(request, signal) {
      if (!io.input.isTTY) return { decision: "deny", reason: "NON_INTERACTIVE：非交互终端默认拒绝，未读取 stdin" };
      if (signal.aborted) return { decision: "deny", reason: "CANCELLED：审批已取消" };
      const reader = createInterface({ input: io.input, output: io.output, terminal: false });
      try {
        const closed = new Promise<string>(resolve => { reader.once("close", () => resolve("")); });
        const answer = await Promise.race([reader.question(`\n${request.summary}\n调用：${request.callId}\n摘要：${request.digest}\n输入 yes 批准本次操作，其余回答均拒绝：`, { signal }), closed]);
        return answer.trim().toLowerCase() === "yes" && !signal.aborted
          ? { decision: "allow", reason: "用户在终端明确批准本次请求" }
          : { decision: "deny", reason: "用户未批准本次请求" };
      } catch { return { decision: "deny", reason: "CANCELLED：确认取消或输入不可用" }; }
      finally { reader.close(); }
    },
  };
}

export function createDemoApproval(writeDecision: "allow" | "deny", memoryDecision: "allow" | "deny" = "deny"): ApprovalPort {
  return { decide: request => Promise.resolve({
    decision: request.kind === "plan" ? "allow" : request.kind === "tool" ? writeDecision : memoryDecision,
    reason: "显式 scripted 演示审批，只用于本地确定性案例",
  }) };
}

import type { Desk, Receipt, Status } from "./types.ts";

export function runShift(desk: Desk): Status {
  if (desk.budget === 0) return "limit";
  if (!desk.approve({ kind: "plan", text: desk.plan })) return "denied";

  const memory = desk.load();
  let receipts: Receipt[] = [];
  for (let remaining = desk.budget; remaining > 0; remaining--) {
    const reply = desk.ask({ memory, receipts });
    if (reply.kind === "missing") return "missing";
    if (reply.kind === "read") {
      // 任意一项不在范围内，就不执行这一批中的任何读取。
      if (reply.calls.some(call => call.path !== "service.md" && call.path !== "alerts.md")) return "unsafe";
      receipts = reply.calls.map(call => ({ id: call.id, text: desk.read(call.path) }));
      continue;
    }

    const { draft, rule } = reply;
    if (draft.path !== "handoff.md") return "unsafe";
    if (!desk.approve({ kind: "write", draft })) return "denied";
    if (!desk.write(draft) || desk.read(draft.path) !== draft.text) return "unverified";

    // 交接单已经核验。拒绝保留新约定不影响本班交付。
    if (rule !== null && !memory.includes(rule) && desk.approve({ kind: "memory", text: rule })) {
      desk.remember(rule);
    }
    return "delivered";
  }
  return "limit";
}

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { writeFileSync } from "node:fs";
import { makeRecoverySample } from "../exercises/budget-recovery/sample.ts";
import * as policy from "../exercises/budget-recovery/reference.ts";

export function budgetRecoverySource(): string {
  const snapshot = (stage: "paused" | "settled") => {
    const result = makeRecoverySample(stage, policy);
    if (result.started || result.without.kind !== "blocked" || result.notes.reason !== "CREDIT_LIMIT") {
      throw new Error("恢复实验必须保持原请求未发出");
    }
    return {
      time: result.time, paid: result.ledger.paid.credits, held: result.ledger.held.credits,
      remainingPoints: result.cap - result.ledger.paid.credits - result.ledger.held.credits,
      done: result.notes.done, remaining: result.notes.remaining,
      reason: result.without.reason, withApproval: result.withApproval.kind === "eligible" ? "eligible" : result.withApproval.reason,
    };
  };
  return ["// 用 node --import tsx scripts/export-budget-recovery.ts 从离线练习重建。", "export const recoverySample = {",
    ...(["paused", "settled"] satisfies Array<"paused" | "settled">).map(key => "  " + key + ": " + JSON.stringify(snapshot(key)) + ","),
    "};", ""].join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync("apps/web/lib/budget-recovery-sample.ts", budgetRecoverySource());
}

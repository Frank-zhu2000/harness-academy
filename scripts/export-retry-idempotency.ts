import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as starter from "../exercises/retry-idempotency/policy.ts";
import * as reference from "../exercises/retry-idempotency/reference.ts";
import { compare, run } from "../exercises/retry-idempotency/simulator.ts";

const scenarios = ["late", "lost-ack", "lost-write", "pending", "legacy"] satisfies Parameters<typeof run>[0][];

export function retrySampleSource(): string {
  const entries = scenarios.map(id => {
    const fixed = run(id, reference);
    const broken = run(id, starter);
    const observed = fixed.events.find(event => event.kind === "timeout");
    if (!observed || observed.detail !== broken.events.find(event => event.kind === "timeout")?.detail) {
      throw new Error("起始与参考策略必须在相同证据下作出首次判断");
    }
    return "  " + JSON.stringify(id) + ": " + JSON.stringify({ observed: observed.detail, at: observed.time, fixed, broken }) + ",";
  });
  return ["// 用 node --import tsx scripts/export-retry-idempotency.ts 重建。", "export const retrySample = {",
    ...entries, "};", "export const retryComparison = " + JSON.stringify(compare(reference)) + ";", ""].join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync("apps/web/lib/retry-idempotency-sample.ts", retrySampleSource());
}

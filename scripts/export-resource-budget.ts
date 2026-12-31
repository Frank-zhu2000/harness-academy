import { writeFileSync } from "node:fs";
import { policy } from "../exercises/resource-budget/reference.ts";
import { scenarios } from "../exercises/resource-budget/scenarios.ts";
import { simulate } from "../exercises/resource-budget/simulator.ts";
import type { Row, Scenario } from "../exercises/resource-budget/types.ts";

function summarize(row: Row) {
  const { id, kind, atMs: ms, ledger } = row;
  if (row.kind === "receipt" && row.settlement.kind !== "paid") throw new Error("主场景需要完整、未超额的回执");
  const points = row.kind === "reserved" || row.kind === "refused" ? row.quote.credits
    : row.kind === "receipt" && row.settlement.kind === "paid" ? row.settlement.actual.credits : 0;
  return { id, kind, ms, paid: ledger.paid.credits, held: ledger.held.credits, points };
}

// 对于教学用的两个排程，额度变化只会改变指南页能否启动。
function sample(scenario: Scenario) {
  const model = (credits: number) => simulate({ ...scenario, limits: { ...scenario.limits, credits } }, policy);
  const high = model(46);
  const low = model(30);
  if (high.stop || low.stop?.id !== "guide" || low.stop.reason !== "CREDIT_LIMIT") throw new Error("案例不适合此范围");
  const threshold = Math.max(...high.rows.map(row => row.ledger.paid.credits + row.ledger.held.credits));
  for (let n = 30; n <= 46; n += 1) {
    if (JSON.stringify(model(n)) !== JSON.stringify(n < threshold ? low : high)) throw new Error("排程还有未覆盖的变化");
  }
  return { threshold, allowed: high.rows.map(summarize), blocked: low.rows.map(summarize) };
}

const lab = { parallel: sample(scenarios.parallel), serial: sample(scenarios.serial) };
writeFileSync("apps/web/lib/resource-budget-sample.ts", [
  "// 由 node --import tsx scripts/export-resource-budget.ts 从教学模拟生成。",
  "export const lab = {",
  ...Object.entries(lab).map(([key, data]) => "  " + key + ": " + JSON.stringify(data) + ","),
  "};", "",
].join("\n"));

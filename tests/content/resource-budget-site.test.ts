import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { simulate } from "../../exercises/resource-budget/simulator.ts";
import { policy } from "../../exercises/resource-budget/reference.ts";
import { scenarios } from "../../exercises/resource-budget/scenarios.ts";
import { lab } from "../../apps/web/lib/resource-budget-sample.js";

it("运行分析页能进入预算实验，浏览器只读静态数据", () => {
  expect(readFileSync("apps/web/app/observability/page.tsx", "utf8")).toContain('href="/resource-budget/"');
  expect(readFileSync("scripts/check-content.ts", "utf8")).toContain('"resource-budget"');
  expect(readFileSync("tests/e2e/site-routes.ts", "utf8")).toContain('"resource-budget/"');
  for (const path of ["app/resource-budget/page.tsx", "components/BudgetLab.tsx", "lib/resource-budget-sample.ts"]) {
    expect(readFileSync("apps/web/" + path, "utf8")).not.toMatch(/exercises\/|@harness\/runtime|from "node:|fetch\(|localStorage|sessionStorage/u);
  }
});

it("所有上限的时间线、动作与账本逐行对应本地模拟，拒绝后也保留迟到回执", () => {
  for (const mode of ["parallel", "serial"] satisfies (keyof typeof lab)[]) {
    const scenario = scenarios[mode];
    const sample = lab[mode];
    expect(sample.threshold).toBe(mode === "parallel" ? 43 : 34);
    for (let credits = 30; credits <= 46; credits += 1) {
      const expected = simulate({ ...scenario, limits: { ...scenario.limits, credits } }, policy);
      const selected = credits >= sample.threshold ? sample.allowed : sample.blocked;
      expect(selected).toHaveLength(expected.rows.length);
      expected.rows.forEach((r, index) => {
        const row = selected[index];
        expect(row).toEqual({ id: r.id, kind: r.kind, ms: r.atMs, paid: r.ledger.paid.credits, held: r.ledger.held.credits,
          points: r.kind === "receipt" && r.settlement.kind === "paid" ? r.settlement.actual.credits
            : r.kind === "reserved" || r.kind === "refused" ? r.quote.credits : 0 });
        if (r.kind === "refused") expect(r.reason).toBe("CREDIT_LIMIT");
      });
      expect(expected.stop?.id).toBe(credits >= sample.threshold ? undefined : "guide");
    }
  }
});

it.each(["Starter", "Reference"])("%s 下载件逐项与预算练习源码一致，起始包没有参考实现", kind => {
  const ref = kind === "Reference";
  const bytes = readFileSync("apps/web/public/downloads/Harness-Resource-Budget-" + kind + ".zip");
  const files = ["README.md", "package.json", "budget.ts", "cli.ts", "checks.ts", "types.ts", "scenarios.ts", "simulator.ts", "policy.ts"];
  if (ref) files.push("NOTES.md");
  let offset = 0;
  for (const file of files) {
    expect(bytes.readUInt32LE(offset)).toBe(0x04034b50);
    expect(bytes.readUInt16LE(offset + 8)).toBe(0);
    const end = offset + 30 + bytes.readUInt16LE(offset + 26);
    expect(bytes.toString("utf8", offset + 30, end)).toBe("Harness-Resource-Budget/" + file);
    const start = end + bytes.readUInt16LE(offset + 28);
    offset = start + bytes.readUInt32LE(offset + 18);
    const source = ref && file === "policy.ts" ? "reference.ts" : file;
    expect(bytes.toString("utf8", start, offset)).toBe(readFileSync("exercises/resource-budget/" + source, "utf8").replaceAll("\r\n", "\n"));
  }
  expect(bytes.readUInt32LE(offset)).toBe(0x02014b50);
  expect(bytes.readUInt16LE(bytes.length - 12)).toBe(files.length);
});

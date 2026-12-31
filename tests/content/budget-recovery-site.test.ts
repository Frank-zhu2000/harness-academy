import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { budgetRecoverySource } from "../../scripts/export-budget-recovery.ts";

it("交接时点静态数据可以从同一个模拟器逐字重建", () => {
  const file = readFileSync("apps/web/lib/budget-recovery-sample.ts", "utf8").replace(/\r\n/gu, "\n");
  expect(file).toBe(budgetRecoverySource());
});

it("预算页原路由连接两个恢复包，客户端不读取本地执行逻辑或保存答案", () => {
  const page = readFileSync("apps/web/app/resource-budget/page.tsx", "utf8");
  expect(page).toContain('id="recovery"');
  for (const kind of ["Starter", "Reference"]) {
    const name = "Harness-Budget-Recovery-" + kind + ".zip";
    expect(page).toContain("/downloads/" + name);
    expect(readFileSync("apps/web/public/downloads/" + name).subarray(0, 4)).toEqual(Buffer.from([80, 75, 3, 4]));
  }
  for (const path of ["app/resource-budget/page.tsx", "components/BudgetRecovery.tsx", "lib/budget-recovery-sample.ts"]) {
    expect(readFileSync("apps/web/" + path, "utf8")).not.toMatch(/exercises\/|@harness\/runtime|from "node:|fetch\(|localStorage|sessionStorage/u);
  }
});

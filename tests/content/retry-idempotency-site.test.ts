import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { retrySampleSource } from "../../scripts/export-retry-idempotency.ts";

it("重试演练的时间线与账本从离线模拟逐字重建", () => {
  const file = readFileSync("apps/web/lib/retry-idempotency-sample.ts", "utf8").replace(/\r\n/gu, "\n");
  expect(file).toBe(retrySampleSource());
});

it("两处原有页面连接演练和下载，客户端不加载运行器或保存选择", () => {
  const fault = readFileSync("apps/web/app/fault-lab/page.tsx", "utf8");
  expect(fault).toContain('id="retry-idempotency"');
  expect(readFileSync("apps/web/app/resource-budget/page.tsx", "utf8")).toContain('href="/fault-lab/#retry-idempotency"');
  for (const kind of ["Starter", "Reference"]) {
    const name = "Harness-Retry-Idempotency-" + kind + ".zip";
    expect(fault).toContain("/downloads/" + name);
    expect(readFileSync("apps/web/public/downloads/" + name).subarray(0, 4)).toEqual(Buffer.from([80, 75, 3, 4]));
  }
  for (const path of ["app/fault-lab/page.tsx", "components/RetryIdempotency.tsx", "lib/retry-idempotency-sample.ts"]) {
    expect(readFileSync("apps/web/" + path, "utf8")).not.toMatch(/exercises\/|@harness\/runtime|from "node:|fetch\(|localStorage|sessionStorage/u);
  }
});

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

function cli(...args: string[]) {
  const child = spawnSync(process.execPath, ["retry.ts", ...args], {
    cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8",
  });
  assert.ifError(child.error);
  return { code: child.status, out: child.stdout, err: child.stderr };
}

await test("命令 · 未登记的场景或多余参数不能悄悄运行", () => {
  for (const args of [[], ["run"], ["run", "constructor"], ["compare", "lost-ack"], ["run", "ok", "extra"]]) {
    const result = cli(...args);
    assert.equal(result.code, 2);
    assert.match(result.err, /用法/u);
    assert.equal(result.out, "");
  }
});
await test("命令 · 输出需要明确区分执行器结论和事后查账", () => {
  const result = cli("run", "ok");
  assert.equal(result.code, 0);
  assert.match(result.out, /执行器.*R1/u);
  assert.match(result.out, /事后查账.*发送 1 次.*追加 1 条.*扣 4 点/u);
});
await test("命令 · 两笔演示各自从空账本开始", () => {
  const result = cli("compare");
  assert.equal(result.code, 0);
  assert.match(result.out, /同键.*发送 2 次.*追加 1 条.*扣 4 点/u);
  assert.match(result.out, /换键.*发送 2 次.*追加 2 条.*扣 8 点/u);
});

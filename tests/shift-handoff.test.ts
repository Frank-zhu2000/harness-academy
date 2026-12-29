import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

const source = resolve("exercises/shift-handoff");
function run(dir: string, code: number, ...args: string[]) {
  const result = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8", timeout: 10000 });
  if (result.error) throw result.error;
  expect(result.status, result.stderr + result.stdout).toBe(code);
  return result.stdout + result.stderr;
}

it("离线交接任务从未实现开始，错误参数只显示用法", () => {
  expect(run(source, 1, "demo.ts")).toMatch(/未实现[\s\S]*0 次请求/u);
  expect(run(source, 1, "check.ts")).toMatch(/未实现[\s\S]*0 \/ /u);
  expect(run(source, 2, "demo.ts", "dest")).toContain("用法");
  expect(run(source, 2, "check.ts", "skip")).toContain("用法");
});

it("只替换 harness.ts 即可用相同检查器完成任务，演示能区分五种现场", () => {
  mkdirSync(".verification", { recursive: true });
  const dir = mkdtempSync(resolve(".verification/shift-reader-"));
  cpSync(source, dir, { recursive: true });
  copyFileSync(join(dir, "reference.ts"), join(dir, "harness.ts"));
  expect(run(dir, 0, "check.ts")).toMatch(/通过 (\d+) \/ \1 项/u);
  expect(run(dir, 0, "demo.ts")).toMatch(/请求 2.*s8.*a3[\s\S]*读回.*handoff.md[\s\S]*delivered/u);
  expect(run(dir, 0, "demo.ts", "once")).toMatch(/读取.*alerts.md[\s\S]*limit.*1 次请求/u);
  expect(run(dir, 0, "demo.ts", "deny")).toMatch(/计划.*批准[\s\S]*正文.*拒绝[\s\S]*0 次写入/u);
  expect(run(dir, 0, "demo.ts", "stale")).toMatch(/写入.*成功[\s\S]*读回.*旧稿[\s\S]*unverified/u);
  expect(run(dir, 0, "demo.ts", "next")).toMatch(/保存.*接班人[\s\S]*会话 B[\s\S]*请求 1.*接班人/u);
}, 20000);

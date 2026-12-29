import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { check } from "../exercises/fault-lab/lab.ts";
import { policy } from "../exercises/fault-lab/reference.ts";
import type { Policy } from "../exercises/fault-lab/types.ts";

function execute(...args: string[]) {
  const result = spawnSync(process.execPath, ["lab-cli.ts", ...args], {
    cwd: resolve("exercises/fault-lab"), encoding: "utf8", timeout: 12000,
  });
  if (result.error) throw result.error;
  return { code: result.status, output: result.stdout + result.stderr };
}

describe("只用 Node 运行故障实验", () => {
  it("第一次执行能交班，注入回执丢失才能发现重复写入", () => {
    const normal = execute();
    expect(normal.code).toBe(0);
    expect(normal.output).toContain("正常班次");
    const replay = execute("lost-ack");
    expect(replay.code).toBe(1);
    expect(replay.output).toMatch(/写入尝试 2.*重复写入.*timeout/su);
  }, 30000);
  it("按组复查时保留正常对照，完整验收还指出第一项如何复现", () => {
    const group = execute("check", "approval");
    expect(group.code).toBe(1);
    expect(group.output).toMatch(/正常班次.*3 [/] 6/su);
    const full = execute("check");
    expect(full.code).toBe(1);
    expect(full.output).toContain("9 / 24");
    expect(full.output).toContain("node lab-cli.ts lost-ack");
  }, 30000);
  it("拼错场景、分组或多给参数都返回用法", () => {
    for (const args of [["foo"], ["check", "foo"], ["repeat", "extra"], ["check", "write", "more"]]) {
      const usage = execute(...args);
      expect(usage.code).toBe(2);
      expect(usage.output).toContain("用法");
    }
  }, 55000);
});

const mistakes: { reason: string; change: Partial<Policy>; key: string }[] = [
  { reason: "拒绝所有审批", change: { permit: () => false }, key: "normal" },
  { reason: "只检查同意", change: { permit: t => t.decision === "yes" }, key: "wrong-id" },
  { reason: "总是放行", change: { permit: () => true }, key: "expired" },
  { reason: "超时就放弃核实", change: { timeout: () => "stop" }, key: "lost-write" },
  { reason: "超时后再写一次", change: { timeout: () => "repeat" }, key: "lost-ack" },
  { reason: "只按编号复用", change: { duplicate: () => "reuse" }, key: "changed" },
  { reason: "一律报告冲突", change: { duplicate: () => "conflict" }, key: "repeat" },
  { reason: "按工具返回判定", change: { verify: () => "delivered" }, key: "old-match" },
  { reason: "擅自去空格", change: { verify: (_, expected, actual) => actual?.trim() === expected ? "delivered" : "unverified" }, key: "trailing-space" },
  { reason: "保留最早两条", change: { trim: h => h.slice(0, 2) }, key: "exact" },
  { reason: "预算为零仍交给引擎拦截", change: { trim: (h, budget) => h.slice(-budget) }, key: "zero" },
  { reason: "先清空所有记忆", change: { load: () => [] }, key: "normal" },
  { reason: "只取默认项目", change: { load: () => ["接班人签名"] }, key: "switch" },
];
it.each(mistakes)("拒绝错误策略 · $reason", ({ change, key }) => {
  const row = check({ ...policy, ...change }).find(sample => sample.key === key);
  expect(row?.error).toBeTruthy();
});

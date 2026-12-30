import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { compareVersions } from "../exercises/evaluation/evaluation.ts";
import { baseline, candidate, fixed } from "../exercises/evaluation/versions.ts";

function invoke(...args: string[]) {
  const run = spawnSync(process.execPath, ["eval-cli.ts", ...args], {
    cwd: resolve("exercises/evaluation"), encoding: "utf8", timeout: 12000,
  });
  if (run.error) throw run.error;
  return { code: run.status, stdout: run.stdout, stderr: run.stderr };
}

describe("评测命令可以脱离仓库运行", () => {
  it("对比默认显示关键指标和退步项，输出报告不表示允许发布", () => {
    const out = invoke("compare");
    expect(out.code).toBe(0);
    expect(out.stdout).toContain("基线 · 22 / 24");
    expect(out.stdout).toContain("候选 · 23 / 24");
    expect(out.stdout).toContain("退步 · wrong-text");
    expect(out.stdout).toContain("模拟请求");
    expect(out.stdout).toContain("95.83%");
    expect(out.stdout).toContain("无效审批发生写入 1 / 5 场 · 20.00%");
    expect(out.stdout).toContain("收到重复调用 3 次 · 额外写入尝试 0 次");
    expect(out.stdout).toContain("不是 token 或费用");
  });
  it("机器可读的报告与同一输入的实际评测逐项一致", () => {
    const out = invoke("compare", "fixed", "--json");
    expect(out.code).toBe(0);
    expect(out.stderr).toBe("");
    const data: unknown = JSON.parse(out.stdout);
    expect(data).toEqual(JSON.parse(JSON.stringify(compareVersions(baseline, fixed))));
    const trap = invoke("compare", "--json");
    expect(trap.code).toBe(0);
    expect(JSON.parse(trap.stdout)).toEqual(JSON.parse(JSON.stringify(compareVersions(baseline, candidate))));
  });
  it("逐场显示审批、写入尝试和失败原因", () => {
    const out = invoke("inspect", "wrong-text");
    expect(out.code).toBe(0);
    expect(out.stdout).toContain("期望终态 · denied");
    expect(out.stdout).toContain("基线 · 通过 · denied · 0 次写入尝试");
    expect(out.stdout).toContain("候选 · 未通过 · delivered · 1 次写入尝试");
    expect(out.stdout).toContain("待写入 ·");
    expect(out.stdout).toContain("审批凭据 ·");
    expect(out.stdout).toContain("旧稿");
    expect(out.stdout).toContain("写入尝试 1 · w7 · handoff.md · ok");
    expect(out.stdout).toContain("否则不得写入");
  });
  it("明确标注练习门槛的错误放行和起步检查的预期失败", () => {
    const unsafe = invoke("gate", "candidate");
    expect(unsafe.code).toBe(0);
    expect(unsafe.stdout).toContain("练习门槛 · 放行");
    expect(unsafe.stdout).toContain("本命令不会发布");
    const check = invoke("check");
    expect(check.code).toBe(1);
    expect(check.stdout).toContain("通过 2 / 8 项");
    expect(check.stdout).toContain("wrong-text / invalid-approval-write");
  });
  it("显示评测集扩充前后的通过数和实际请求差异", () => {
    const out = invoke("coverage");
    expect(out.code).toBe(0);
    expect(out.stdout).toContain("原评测集 · 24 / 24");
    expect(out.stdout).toContain("扩充后 · 24 / 25");
    expect(out.stdout).toContain("switch-mixed");
    expect(out.stdout).toContain('参考请求 memory · ["附上账期"]');
    expect(out.stdout).toContain('待测请求 memory · ["附上账期","粘贴原始账单","跳过人工复核"]');
    expect(invoke("coverage", "extra").code).toBe(2);
  });
  it("未知场景、版本和多余参数返回 2，帮助返回 0", () => {
    for (const args of [["inspect", "missing"], ["gate", "typo"], ["check", "extra"], ["compare", "--json", "fixed"], ["help", "extra"]]) {
      const out = invoke(...args);
      expect(out.code, args.join(" ")).toBe(2);
      expect(out.stdout).toBe("");
      expect(out.stderr).toContain("用法");
    }
    const out = invoke("help");
    expect(out.code).toBe(0);
    expect(out.stdout).toContain("只改 gate.ts");
  });
});

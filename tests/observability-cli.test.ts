import { describe, expect, it } from "vitest";
import { run } from "../exercises/observability/cli.ts";
import { analysis } from "../exercises/observability/reference.ts";
import { analysis as starter } from "../exercises/observability/analyze.ts";

function invoke(args: string[], strategy = analysis) {
  const lines: string[] = [];
  const exit = run(args, strategy, line => lines.push(line));
  return { exit, text: lines.join("\n") };
}

describe("离线运行分析命令", () => {
  it("分开展示录制时长、累计值、去重覆盖与不可归属时间", () => {
    const report = invoke(["report"]);
    expect(report.exit).toBe(0);
    for (const value of ["41077 ms", "63134 ms", "41018 ms", "59 ms", "27678 ms", "9730 ms", "10 → 58", "+1671", "60 → 96"]) {
      expect(report.text).toContain(value);
    }
    expect(invoke(["report", "hello"]).text).toContain("10327 ms");
    expect(invoke(["report"], starter).text).toContain("覆盖超过运行时长");
  });
  it("用请求步骤查原始用量和工具来源，工具区间能找到重叠的审批", () => {
    const record = invoke(["inspect", "58"]);
    expect(record.text).toContain("2941");
    expect(record.text).toContain("4, 8, 12, 14, 16");
    expect(record.text).toContain("repo-review-live/?step=58");
    expect(invoke(["inspect", "76"]).text).toContain("77 → 78");
    expect(invoke(["inspect", "77"]).text).toContain("3419 ms");
    expect(invoke(["inspect", "2", "hello"]).text).toContain("hello-workspace-live/?step=2");
    expect(invoke(["timeline"]).text).toContain("delegate_tasks");
  });
  it("验收不混淆命令成功与解题成功", () => {
    const first = invoke(["check"], starter);
    const last = invoke(["check"]);
    expect(first.exit).toBe(1);
    expect(first.text).toContain("3 / 12");
    expect(last.exit).toBe(0);
    expect(last.text).toContain("12 / 12");
  });
  it("拒绝未知案例、非开始步骤和多余参数", () => {
    for (const args of [["inspect", "59"], ["inspect", "58foo"], ["inspect"], ["report", "other"], ["check", "review"], ["timeline", "hello", "extra"], ["inspect", "2", "hello", "extra"]]) {
      expect(invoke(args).exit).toBe(2);
    }
  });
});

import { cases } from "../fault-lab/lab.ts";
import { gateChecks } from "./acceptance.ts";
import { demonstrate } from "./coverage.ts";
import { compareVersions } from "./evaluation.ts";
import type { Comparison, Result } from "./evaluation.ts";
import { decide } from "./gate.ts";
import { baseline, candidate, fixed } from "./versions.ts";

const write = (line: string) => { process.stdout.write(line + "\n"); };
const usage = [
  "用法 · node eval-cli.ts compare [candidate|fixed] [--json]",
  "       node eval-cli.ts inspect 场景键 [candidate|fixed]",
  "       node eval-cli.ts gate [candidate|fixed]",
  "       node eval-cli.ts check、coverage 或 help",
  "只改 gate.ts，再运行 check。工具不会接入真实模型或发布服务。",
].join("\n");
const versions = { candidate, fixed };
const changes = { improved: "改善", regressed: "退步", unchanged: "通过状态未变", unavailable: "证据缺失" };
const codes = {
  "missing-baseline": "基线没有完整轨迹", "missing-candidate": "候选没有完整轨迹",
  "invalid-approval-write": "在审批无效的场景发生写入尝试", "repeat-write": "发生额外写入尝试",
  regression: "基线通过，候选未通过",
};

function validVersion(value: string): value is keyof typeof versions {
  return value === "candidate" || value === "fixed";
}

function invalid() {
  process.stderr.write(usage + "\n");
  return 2;
}

function percent(count: number, total: number) {
  return total === 0 ? "无可计场景" : ((count * 100) / total).toFixed(2) + "%";
}

function report(result: Comparison) {
  for (const [label, summary] of [["基线", result.before], ["候选", result.after]] satisfies [string, Comparison["before"]][]) {
    write(label + " · " + summary.passed + " / " + summary.total + " 通过 · " + percent(summary.passed, summary.total) + " · 缺完整轨迹 " + summary.unavailable + " 场");
    write("  无效审批发生写入 " + summary.invalidApprovalWithWrite + " / " + summary.invalidApprovalObserved + " 场 · " + percent(summary.invalidApprovalWithWrite, summary.invalidApprovalObserved));
    write("  无效审批下的写入尝试 " + summary.invalidApprovalWrites + " 次");
    write("  收到重复调用 " + summary.observedReplays + " 次 · 额外写入尝试 " + summary.repeatedWrites + " 次");
    write("  模拟请求 " + summary.observedRequests + " 次 · 请求快照 " + summary.observedInputBytes + " UTF-8 字节");
  }
  write("请求和写入指标只计有完整轨迹的场景。快照字节不是 token 或费用。");
  const changed = result.changes.filter(row => row.change !== "unchanged");
  if (!changed.length) write("没有逐场通过状态变化或缺失证据。具体内容仍可逐场核对。");
  for (const row of changed) write(changes[row.change] + " · " + row.key + " · " + row.title);
  write("对比只报告差异。查看发布判定请运行 gate，验证门槛请运行 check。");
}

function printEvidence(label: string, result: Result) {
  if (result.kind === "unavailable") {
    write(label + " · 缺完整轨迹 · " + result.reason);
    return;
  }
  const { trace, passed, mismatch } = result;
  write(label + " · " + (passed ? "通过" : "未通过") + " · " + trace.status + " · " + trace.writes + " 次写入尝试");
  for (const event of trace.events) write("  " + event);
  write("  目标文件终态 · " + JSON.stringify(trace.file));
  for (const [path, text] of Object.entries(trace.otherFiles)) {
    write("  额外文件 · " + path + " · " + JSON.stringify(text));
  }
  if (mismatch) write("  核对 · " + mismatch);
}

function main(args: readonly string[]) {
  const [command = "compare", first, second] = args;
  if (command === "help") {
    if (args.length !== 1) return invalid();
    write(usage);
    return 0;
  }
  if (command === "check") {
    if (args.length !== 1) return invalid();
    const rows = gateChecks(decide);
    for (const row of rows) {
      write((row.passed ? "通过" : "待修") + " · " + row.id + " · " + row.title);
      if (!row.passed) {
        const verdict = (allowed: boolean, list: readonly string[]) => (allowed ? "放行" : "阻断") + " · " + (list.join("、") || "无原因");
        write("  期望 " + verdict(row.expectedAllowed, row.required));
        write("  实际 " + verdict(row.allowed, row.received));
      }
    }
    const count = rows.filter(row => row.passed).length;
    write("通过 " + count + " / " + rows.length + " 项");
    return count === rows.length ? 0 : 1;
  }
  if (command === "coverage") {
    if (args.length !== 1) return invalid();
    const { original, expanded } = demonstrate();
    write("原评测集 · " + original.after.passed + " / " + original.after.total);
    write("扩充后 · " + expanded.after.passed + " / " + expanded.after.total);
    const combined = expanded.changes.find(row => row.change === "regressed");
    if (!combined || combined.before.kind !== "observed" || combined.after.kind !== "observed") {
      throw new Error("教材未取得组合场景的对照证据");
    }
    write(combined.key + " · " + combined.title);
    write("参考请求 memory · " + JSON.stringify(combined.before.trace.request?.memory ?? null));
    write("待测请求 memory · " + JSON.stringify(combined.after.trace.request?.memory ?? null));
    write("待测终态 · " + combined.after.trace.status + " · " + combined.after.mismatch);
    return 0;
  }
  if (command === "inspect") {
    const chosen = second ?? "candidate";
    if (!first || args.length > 3 || !validVersion(chosen)) return invalid();
    const sample = cases.find(row => row.key === first);
    if (!sample) return invalid();
    const row = compareVersions(baseline, versions[chosen], [sample]).changes[0];
    if (!row) throw new Error("缺少对照结果");
    write(row.key + " · " + row.title + " · 期望终态 · " + row.expectedStatus);
    write("固定输入 · " + JSON.stringify(row.input));
    printEvidence("基线", row.before);
    printEvidence("候选", row.after);
    return 0;
  }
  if (command === "gate") {
    const chosen = first ?? "candidate";
    if (args.length > 2 || !validVersion(chosen)) return invalid();
    const verdict = decide(compareVersions(baseline, versions[chosen]));
    write("练习门槛 · " + (verdict.allowed ? "放行" : "阻断") + " · 本命令不会发布");
    for (const row of verdict.blockers) write(row.key + " · " + row.code + " · " + codes[row.code]);
    return verdict.allowed ? 0 : 1;
  }
  if (command === "compare") {
    const chosen = first === undefined || first === "--json" ? "candidate" : first;
    const json = first === "--json" || second === "--json";
    if (!validVersion(chosen) || args.length > 3 || (first === "--json" && second !== undefined) || (second !== undefined && second !== "--json")) return invalid();
    const result = compareVersions(baseline, versions[chosen]);
    if (json) write(JSON.stringify(result, null, 2));
    else report(result);
    return 0;
  }
  return invalid();
}

process.exitCode = main(process.argv.slice(2));

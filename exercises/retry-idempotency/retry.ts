import { argv, stderr, stdout } from "node:process";
import * as policy from "./policy.ts";
import { compare, run, scenarios } from "./simulator.ts";

const labels = { send: "发出", reserve: "开始处理", commit: "追加并扣点", timeout: "超时后查询",
  reuse: "复用回执", wait: "已有尝试在处理", conflict: "键与内容冲突", deny: "发送前拦截" };
const totals = (row: { sends: number; writes: number; credits: number }) =>
  "发送 " + row.sends + " 次，追加 " + row.writes + " 条，扣 " + row.credits + " 点";
const [command, name, ...rest] = argv.slice(2);
const scenario = scenarios.find(value => value === name);
if (command === "run" && scenario && rest.length === 0) {
  const report = run(scenario, policy);
  stdout.write("离线模拟 · " + scenario + "（时间线含工具端事后记录）\n");
  for (const row of report.events) {
    stdout.write(row.time + " ms · 尝试 " + row.attempt + " · " + labels[row.kind] + " · " + row.detail + "\n");
  }
  stdout.write("执行器结论　" + report.result + "\n事后查账　" + totals(report) + "\n");
} else if (command === "compare" && name === undefined) {
  const { same, fresh } = compare(policy);
  stdout.write("同键 K17 / K17　" + totals(same) + "　" + same.receipts.join(" → ") + "\n");
  stdout.write("换键 K17 / K18　" + totals(fresh) + "　" + fresh.receipts.join(" → ") + "\n");
} else {
  stderr.write("用法　node retry.ts compare　或　node retry.ts run <" + scenarios.join("|") + ">\n");
  process.exitCode = 2;
}

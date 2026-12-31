import { argv, stderr, stdout } from "node:process";
import * as policy from "./policy.ts";
import { makeRecoverySample, sampleName } from "./sample.ts";
import type { TaskId } from "./types.ts";

const labels = { intro: "介绍页", guide: "指南页" };
const names = (ids: readonly TaskId[]) => ids.map(id => labels[id]).join("、") || "无";
const [cmd, name, approval, ...rest] = argv.slice(2);
const key = sampleName(name);
if (cmd !== "inspect" || key === undefined || (approval !== undefined && approval !== "approve-guide") || rest.length > 0) {
  stderr.write("用法  node recovery.ts inspect <paused|settled|tight|unknown|overrun|expired> [approve-guide]\n");
  process.exitCode = 2;
} else {
  const { time, ledger, cap, notes, without, withApproval } = makeRecoverySample(key, policy);
  const choice = approval === "approve-guide" ? withApproval : without;
  stdout.write([
    "模拟时刻：" + time + " 毫秒",
    "已核实：" + names(notes.done),
    "待完成：" + names(notes.remaining),
    "首次停止：" + (notes.reason ?? "无"),
    "账本：已结算 " + ledger.paid.credits + " 点，仍占用 " + ledger.held.credits + " 点，当前上限 " + cap + " 点",
    choice.kind === "eligible" ? "恢复决定：允许另行启动指南页，尚未发出。" : "恢复决定：仍需停止 · " + choice.reason,
    "",
  ].join("\n"));
}

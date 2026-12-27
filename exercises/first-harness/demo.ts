import * as harness from "./harness.ts";
import { practice } from "./mission.ts";

const [arg = "1", decision, memory, ...rest] = process.argv.slice(2);
if (!/^[1-6]$/.test(arg) || rest.length ||
    (decision !== undefined && (Number(arg) < 3 || !["allow", "deny"].includes(decision))) ||
    (memory !== undefined && (arg !== "6" || decision !== "allow" || memory !== "save"))) {
  process.stderr.write("可试 node demo.ts 1、node demo.ts 3 deny 或 node demo.ts 6 allow save。\n");
  process.exit(2);
}
const show = (line: string) => process.stdout.write(line + "\n");
const { report, file, notes, decisions, next } = await practice(harness, {
  step: Number(arg), write: decision === "allow", save: memory === "save",
});
show("脚本模型 · 内存工作区 · 模拟审批");
for (const [index, request] of report.requests.entries()) {
  const seen = request.rounds.flatMap(r => r.results.map(result => result.id));
  show(`请求 ${index + 1}  携带的结果  ${seen.join(", ") || "无"}`);
  const round = report.rounds[index];
  if (round) {
    for (const result of round.results) {
      if (result.id === "draft") {
        for (const { proposal, accepted } of decisions) {
          if (proposal.kind !== "memory") show(`  ${accepted ? "批准" : "拒绝"}  ${JSON.stringify(proposal)}`);
        }
      }
      const text = result.text.length > 72 ? result.text.slice(0, 72) + "…" : result.text;
      show(`  工具 ${result.id}  ${result.ok ? "成功" : "失败"}  ${text}`);
    }
  }
}
show(`停止原因  ${report.stop}  ${report.text}`.trimEnd());
show(file === undefined ? "工作区没有 hello.ts。" : "内存文件 hello.ts（未执行）\n" + file);
for (const line of notes) show("只读核对  " + line);
if (next) {
  const choice = decisions.find(d => d.proposal.kind === "memory");
  if (choice?.proposal.kind === "memory") {
    show("记忆提案  " + (choice.accepted ? "批准" : "拒绝") + "  " + choice.proposal.text);
  }
  show("两次会话共用本进程的记忆本，退出程序后清空。");
  show("原会话首次请求 memory  " + JSON.stringify(report.requests[0]?.memory));
  show("新会话首次请求 memory  " + JSON.stringify(next.requests[0]?.memory));
}

import { runShift } from "./harness.ts";
import { inspect, nextShift } from "./acceptance.ts";
import { observe } from "./world.ts";
import type { Scenario } from "./world.ts";
import type { Status } from "./types.ts";

const presets = new Map<string, [Scenario, Status]>([
  ["normal", [{}, "delivered"]],
  ["once", [{ budget: 1 }, "limit"]],
  ["split", [{ route: "split" }, "delivered"]],
  ["missing", [{ alerts: null }, "missing"]],
  ["plan", [{ decline: "plan" }, "denied"]],
  ["deny", [{ decline: "write" }, "denied"]],
  ["stale", [{ effect: "stale" }, "unverified"]],
  ["next", [{}, "delivered"]],
]);
const line = (text: string) => { process.stdout.write(text + "\n"); };

function show(label: string, scenario: Scenario, expected: Status) {
  const book = observe(runShift, scenario);
  let requests = 0;
  let writes = 0;
  line("\n会话 " + label + " · 请求上限 " + (scenario.budget ?? 4));
  for (const event of book.events) {
    switch (event.kind) {
      case "approve": {
        const p = event.proposal;
        const name = { plan: "计划", write: "正文", memory: "记忆" }[p.kind];
        line(name + "审批　" + (event.allowed ? "批准" : "拒绝") + "　" + JSON.stringify(p.kind === "write" ? p.draft : p.text));
        break;
      }
      case "load": line("加载约定　" + JSON.stringify(event.memory)); break;
      case "ask":
        line("请求 " + ++requests + "　" + JSON.stringify(event.input));
        line("模型回复　" + JSON.stringify(event.reply));
        break;
      case "read": line((event.path === "handoff.md" ? "读回" : "读取") + "　" + event.path + "　" + JSON.stringify(event.text)); break;
      case "write":
        writes++;
        line("写入　" + (event.ok ? "工具报告成功" : "工具报告失败") + "　" + JSON.stringify(event.draft));
        break;
      case "remember": line("保存约定　" + event.text); break;
    }
  }
  line("工作区 handoff.md　" + JSON.stringify(book.file));
  const status = book.status === "not-started" ? "runShift 未实现" : book.status;
  line("本班结果　" + status + " · " + requests + " 次请求 · " + writes + " 次写入");
  inspect(book, scenario, expected);
  return book;
}

const [mode = "normal", ...extra] = process.argv.slice(2);
const example = presets.get(mode);
if (!example || extra.length) {
  process.stderr.write("用法 node demo.ts [" + [...presets.keys()].join("|") + "]\n");
  process.exitCode = 2;
} else {
  line("交接助手 · 离线脚本模型 · 模拟审批 · 只写内存");
  try {
    const first = show("A", ...example);
    if (mode === "next") show("B", nextShift(first), "delivered");
  } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + "\n");
    process.exitCode = 1;
  }
}

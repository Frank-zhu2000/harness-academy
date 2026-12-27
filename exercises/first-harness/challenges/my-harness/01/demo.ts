import { readAll, run } from "../harness.ts";
import type { Reply, Request } from "../types.ts";

// 离线脚本只看收到的请求。这里没有文件表，也没有预设查询答案。
function model({ rounds }: Request): Reply {
  const history = rounds[0];
  if (!history) return { kind: "call", calls: [
    { id: "q7", name: "exists", input: "清单.md" },
    { id: "q2", name: "exists", input: "签收单.md" },
  ] };
  const lines = history.calls.map(({ id, input }, i) => {
    const result = history.results[i];
    if (!result || result.id !== id || !result.ok) return id + " 无法判断";
    return String(input) + (result.text === "true" ? " 已存在" : result.text === "false" ? " 不存在" : " 结果无效");
  });
  return { kind: "done", text: lines.join("，") };
}
const print = (line: string) => { process.stdout.write(line + "\n"); };
const [option, ...extra] = process.argv.slice(2);
if (extra.length || (option !== undefined && option !== "once" && option !== "change")) {
  process.stderr.write("用法 node demo.ts [once|change]\n");
  process.exitCode = 2;
} else {
  const files = new Map([["清单.md", ""]]);
  if (option === "change") files.set("签收单.md", "已收到");
  print("离线脚本 · 只查文件名 · 模型请求上限 " + (option === "once" ? 1 : 2));
  try {
    const report = run({ task: "交接前确认清单和签收单是否都存在。", limit: option === "once" ? 1 : 2,
      model(request) {
        print("请求 " + (request.rounds.length + 1) + "  携带的回执 " + JSON.stringify(request.rounds.flatMap(round => round.results)));
        return model(request);
      },
      execute(calls) {
        print("模型提出 " + JSON.stringify(calls));
        const results = readAll(calls, files);
        print("执行器收到 " + JSON.stringify(results));
        return results;
      },
    });
    print("停止原因 " + report.stop);
    print(report.stop === "limit" ? "预算已用完，没有请求 2。" : "脚本回答  " + report.text);
    const batch = report.rounds[0];
    if (!batch || batch.results.length !== 2 || batch.calls.some((call, i) => {
      const r = batch.results[i];
      return !r?.ok || r.id !== call.id || (r.text !== "true" && r.text !== "false");
    })) { print("本次查询未完整返回。运行 node check.ts 定位原因。"); process.exitCode = 1; }
  } catch { print("工具执行异常。运行 node check.ts 查看首项失败。"); process.exitCode = 1; }
}

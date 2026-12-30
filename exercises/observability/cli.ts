import { check } from "./checks.ts";
import { hello, review } from "./samples.ts";
import type { Analysis, Invocation, Request, Run, Span } from "./types.ts";

type Write = (line: string) => void;

function describe(row: Span | Invocation | Request) {
  const interval = row.step + " → " + row.finish + " · " + row.agent + " · " + (row.endMs - row.startMs) + " ms";
  if ("purpose" in row) return interval + " · 模型 " + row.purpose + " · 输入 token " + (row.inputTokens ?? "未知");
  if ("name" in row) return interval + " · 工具 " + row.name + " · 参数组 " + row.argumentGroup + " · " + row.outcome;
  return interval + " · 审批";
}

function intervals(data: Run): (Span | Invocation | Request)[] {
  return [...data.requests, ...data.tools, ...data.approvals].sort((a, b) => a.step - b.step);
}

function report(data: Run, analysis: Analysis, write: Write) {
  write("运行时长 · " + data.elapsedMs + " ms（开始到结束）");
  write("以下数值由你的 analyze.ts 计算，请运行 check 再采信。");
  function line(label: string, rows: readonly Span[]) {
    const sum = rows.reduce((count, row) => count + row.endMs - row.startMs, 0);
    const covered = analysis.coveredMs(rows);
    write(label + " · " + rows.length + " 段 · 累计 " + sum + " ms · 去重覆盖 " + covered + " ms");
    return covered;
  }
  line("模型", data.requests);
  line("工具", data.tools);
  line("审批", data.approvals);
  const covered = line("合并", intervals(data));
  write(covered > data.elapsedMs ? "覆盖超过运行时长，请检查重叠区间。" : "未覆盖 · " + (data.elapsedMs - covered) + " ms");
  const pairs = analysis.repeats(data.tools);
  write("同参复查线索 · " + pairs.length + " 对（是否必要需另行查证）");
  for (const [from, to] of pairs) write("  " + from + " → " + to);
  const jump = analysis.largestJump(data.requests);
  write(jump ? "最大输入增长 · " + jump.from + " → " + jump.to + " · +" + jump.tokens + " token" : "无可确认的正增长");
  write("运行 node observe.ts inspect 起始步 " + (data.id === hello.id ? "hello" : "review") + " 查看配对依据。");
}

export function run(args: readonly string[], analysis: Analysis, write: Write): number {
  const [command, first, second] = args;
  if (command === "check" && args.length === 1) {
    const rows = check(analysis);
    for (const row of rows) {
      write((row.pass ? "通过" : "待修") + " · " + row.area + " · " + row.title);
      if (!row.pass) write("  预期 " + JSON.stringify(row.expected) + "，得到 " + JSON.stringify(row.actual));
    }
    const count = rows.filter(row => row.pass).length;
    write("通过 " + count + " / " + rows.length + " 项");
    return count === rows.length ? 0 : 1;
  }
  const selected = command === "inspect" ? second : first;
  const data = selected === "hello" ? hello : selected === "review" || selected === undefined ? review : null;
  if (data && args.length <= (command === "inspect" ? 3 : 2)) {
    write("课程录制 · " + data.id + " · " + data.tag);
    if (command === "report") {
      report(data, analysis, write);
      return 0;
    }
    if (command === "timeline") {
      for (const row of intervals(data)) write(describe(row));
      return 0;
    }
    if (command === "inspect" && first && /^[1-9][0-9]*$/u.test(first)) {
      const rows = intervals(data);
      const row = rows.find(item => item.step === Number(first));
      if (!row) { write("找不到这个起始步骤，先用 timeline 查询。"); return 2; }
      write(describe(row));
      write("录制时钟 · " + row.startMs + " ms → " + row.endMs + " ms");
      if ("purpose" in row) {
        write("快照消息数 · " + row.messageCount + " · 工具来源步骤 · " + (row.toolSteps.join(", ") || "无"));
      }
      for (const other of rows) {
        if (other !== row && Math.min(row.endMs, other.endMs) > Math.max(row.startMs, other.startMs)) {
          write("时间重叠 · " + describe(other));
        }
      }
      write("课程回放 · https://frank-zhu2000.github.io/harness-academy/playground/" + data.id + "/?step=" + row.step);
      return 0;
    }
  }
  write("用法 · node observe.ts report|timeline [review|hello]，inspect 起始步 [review|hello]，或 check");
  return 2;
}

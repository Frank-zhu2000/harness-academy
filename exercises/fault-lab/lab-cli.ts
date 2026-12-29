import { cases, check } from "./lab.ts";
import { policy } from "./policy.ts";

const print = (line: string) => { process.stdout.write(line + "\n"); };
const groups = [...new Set(cases.map(c => c.fault))].filter(fault => fault !== "control");
function usage() {
  print("用法 · node lab-cli.ts [场景名] 或 node lab-cli.ts check [分组]");
  print("normal · 正常班次");
  for (const group of groups) {
    print(group + " · " + cases.filter(c => c.fault === group).map(c => c.key).join(" / "));
  }
}
function main(args: string[]) {
  const [action = "normal", group] = args;
  const batch = action === "check";
  if (args.length > (batch ? 2 : 1) || (group !== undefined && !groups.some(g => g === group))) {
    usage();
    return 2;
  }
  if (action === "help") { usage(); return 0; }
  const selected = cases.filter(c => batch ? !group || c.fault === group || c.fault === "control" : c.key === action);
  if (selected.length === 0) { usage(); return 2; }
  const results = check(policy, selected);
  print("故障实验 · 本地模拟 · 写入只在内存中发生");
  for (const row of results) {
    print((row.error ? "待修" : "通过") + "  " + row.key + " · " + row.title);
    if (!batch && row.trace) {
      for (const event of row.trace.events) print("  " + event);
      print("  终态 · " + row.trace.status + " · " + row.trace.writes + " 次写入尝试");
      print("  实验结束后查看 handoff.md · " + JSON.stringify(row.trace.file));
      for (const [path, text] of Object.entries(row.trace.otherFiles)) {
        print("  额外文件 · " + path + " · " + JSON.stringify(text));
      }
    }
    if (!batch && row.error) print("复查 · " + row.error);
  }
  const failed = results.filter(row => row.error);
  const first = failed[0];
  if (batch) {
    print("通过 " + (results.length - failed.length) + " / " + results.length + " 项");
    if (first) print("先复现 · node lab-cli.ts " + first.key + "\n" + first.error);
  } else {
    const fault = results[0]?.fault;
    if (fault === "control") print("下一步 · node lab-cli.ts lost-ack");
    else if (fault) print("同组复查 · node lab-cli.ts check " + fault);
  }
  return first ? 1 : 0;
}
process.exitCode = main(process.argv.slice(2));

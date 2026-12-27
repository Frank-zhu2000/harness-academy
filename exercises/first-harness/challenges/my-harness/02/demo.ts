import { run } from "../harness.ts";
import { EvidenceError, before, target, trial, versionA, versionB } from "./workbench.ts";
import type { Scenario } from "./workbench.ts";
import { verifyEvidence } from "./evidence.ts";
import type { Outcome } from "./evidence.ts";

const examples = new Map<string, [Scenario, Outcome, 1 | 2]>([
  ["deny", [{ decline: "write" }, "DENIED", 2]],
  ["plan", [{ decline: "plan" }, "DENIED", 1]],
  ["swap", [{ edit: { during: "write", patch: { text: versionB } } }, "STALE_DRAFT", 2]],
  ["allow", [{}, "OK", 2]],
  ["mismatch", [{ afterWrite: "replace" }, "MISMATCH", 2]],
  ["resubmit", [{ initial: { id: "w-18", text: versionB } }, "OK", 2]],
]);
const print = (line: string) => { process.stdout.write(line + "\n"); };
const [mode = "deny", ...extra] = process.argv.slice(2);
const example = examples.get(mode);
if (!example || extra.length) {
  process.stderr.write("用法 node demo.ts [" + [...examples.keys()].join("|") + "]，默认 deny。\n");
  process.exitCode = 2;
} else {
  const [scenario, expected, approvals] = example;
  const draft = { id: "w-17", path: target, text: versionA, ...scenario.initial };
  print("离线演示 · " + mode + " · 脚本审批 · 只写内存");
  print("文件原文　" + before);
  print("入口稿　" + draft.id + "　" + draft.text);
  const attempts: ReturnType<typeof trial>[] = [];
  try {
    const report = run({ task: "更新问候语", limit: 2,
      model(request) {
        if (!request.rounds.length) return { kind: "call", calls: [{ id: draft.id, name: "write", input: draft }] };
        const receipt = request.rounds[0]?.results[0];
        print("请求 2 收到　" + JSON.stringify(receipt));
        return { kind: "done", text: receipt?.text ?? "缺少回执" };
      },
      execute() {
        const observed = trial({ ...scenario, initial: draft });
        attempts.push(observed);
        const { events, result } = observed;
        for (const event of events) {
          switch (event.type) {
            case "approval":
              print("送审　" + JSON.stringify(event.proposal) + (event.allow ? "　批准" : "　拒绝"));
              break;
            case "edit": print("审批返回前，编辑器已换稿　" + event.draft.text); break;
            case "set": print("写入　" + event.path + "　" + event.text); break;
            case "other": print("其他编辑者改动了文件　" + (event.text ?? "已删除")); break;
            case "get": print("读取　" + event.path + "　" + (event.text ?? "文件缺失")); break;
            case "clear": print("清空了工作区"); break;
            case "delete": print("删除了文件　" + event.path); break;
          }
        }
        return [result];
      },
    });
    const observed = attempts[0];
    if (!observed || attempts.length !== 1) throw new Error("预期一次交付。请检查 run 是否执行过工具。");
    const file = observed.final.get(target);
    const count = observed.events.filter(event => event.type === "set").length;
    print("本次写入 " + count + " 次　文件现文　" + (file ?? "文件缺失"));
    verifyEvidence(observed, scenario, expected, approvals);
    if (report.stop !== "done" || report.requests.length !== 2 || report.text !== observed.result.text) {
      throw new Error("请核对请求 2 是否带有交付回执。");
    }
  } catch (error) {
    const why = error instanceof Error ? error.message : "执行中断。";
    print(error instanceof EvidenceError ? why : "程序异常　" + why);
    print("运行 node check.ts 定位，或查看 hints.md。");
    process.exitCode = 1;
  }
}

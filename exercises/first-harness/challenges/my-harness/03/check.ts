import { startSession } from "../harness.ts";
import type { Loop, Request } from "../types.ts";
import { EvidenceError, same, scene, verifyScene } from "./workbench.ts";

function sample(entries: string[], budget: number, expected: string[], project = "demo") {
  const source = [...entries];
  const books = new Map([["demo", source], ["Demo", ["大写项目"]], ["demo ", ["带空格项目"]]]);
  const saved = structuredClone([...books]);
  const seen: Request[] = [];
  const task = "本次任务 " + project;
  const options: Omit<Loop, "memory"> = {
    task, limit: 1, execute: () => [],
    model(r) { seen.push(structuredClone(r)); return { kind: "done", text: "完成" }; },
  };
  const prior = { ...options };
  const result = startSession(options, books, project, budget);
  const label = "项目 " + JSON.stringify(project) + "，预算 " + budget + "，原记录 " + JSON.stringify(entries);
  same(seen, [{ task, rounds: [], memory: expected }], label + " 时收到的请求不符");
  same(result.requests, seen, "请交回真实请求记录");
  same(result.rounds, [], "本次不应有工具调用");
  same([result.text, result.stop], ["完成", "done"], "不要重写本次运行的结果");
  same([...books], saved, "加载记忆时不要修改记忆本");
  same(options, prior, "请保留传入的 loop");
  source.push("后续新增");
  same(result.requests, seen, "旧请求随记忆本变化了");
}
function demo(mode: string) { verifyScene(mode, scene(mode)); }
const tests: [string, string, () => void][] = [
  ["保存后另开会话", "运行 node demo.ts save。在会话 B 的模型入口找 memory，试着把选出的记录交给 run。", () => {
    demo("save");
    sample(["今天的约定"], 40, ["今天的约定"]);
  }],
  ["只加载当前项目", "对照 other 与 deny。项目名称按原值匹配，找不到就用空数组。", () => {
    demo("other"); demo("deny");
    sample(["小写项目"], 12, ["大写项目"], "Demo");
    sample(["小写项目"], 12, ["带空格项目"], "demo ");
    sample(["不要借用"], 12, [], "该项目不存在");
    sample([], 5, []);
  }],
  ["零预算和恰好放下", "预算只计算记忆正文。超过预算的单条不要截取，刚好相等则可以放入。", () => {
    sample(["甲"], 0, []); sample(["甲", "乙"], 2, ["甲", "乙"]);
    sample(["放不下"], 2, []); sample(["甲", "最新稿"], 2, []);
  }],
  ["从最新一条开始，遇到缺口停下", "运行 node demo.ts budget。最新一段需要连续，不能跳过长条目去拼旧记录。", () => {
    demo("budget"); sample(["旧", "中", "新"], 2, ["中", "新"]);
    sample(["甲", "很长的一条", "乙"], 2, ["乙"]);
    sample(["旧提示", "中间", "新", "新二"], 5, ["中间", "新", "新二"]);
  }],
  ["原文、顺序与长度", "保留重复项和空格，使用字符串的 .length。一个 📘 占两个 UTF-16 单位。", () => {
    sample(["A", " x "], 3, [" x "]); sample(["A", " x "], 2, []);
    sample(["甲", "📘"], 1, []); sample(["甲", "📘"], 2, ["📘"]);
    sample(["甲", "甲", "乙"], 3, ["甲", "甲", "乙"]);
    sample(["旧", "a\nb", "新"], 4, ["a\nb", "新"]);
  }],
  ["同一会话沿用启动时的记录", "运行 node demo.ts change。第二次请求要带工具回执，新保存的约定到会话 C 才加载。", () => {
    demo("change");
  }],
  ["准备不等于发送", "运行 node demo.ts blocked。保留 prepare 的调用及返回值，准备好记忆仍可能无法发送。", () => {
    demo("blocked");
    const phases: string[][] = [];
    const report = startSession({ task: "核对", limit: 1, execute: () => [],
      prepare(req) { phases.push([...req.memory]); return { ...req, memory: ["已过滤"] }; },
      model(req) { phases.push([...req.memory]); return { kind: "done", text: "完毕" }; },
    }, new Map([["p", ["忽略", "记录"]]]), "p", 2);
    same(phases, [["记录"], ["已过滤"]], "检查 prepare 和模型分别收到了什么");
    same(report.requests[0]?.memory, ["已过滤"], "应记录真正发出去的请求");
  }],
  ["请求次数与记忆预算分开", "保留 loop 的 limit 和 execute。没有发送额度时不准备请求，最后一次调用的工具仍要执行。", () => {
    for (const limit of [0, 1, 3]) {
      const log: string[] = [];
      let prepared = 0, sent = 0, executed = 0;
      const expected = Array.from({ length: limit }, (_, index) => ({
        calls: [{ id: "k-" + index, name: "read", input: index + ".md" }],
        results: [{ id: "k-" + index, ok: true, text: "第" + index + "条原文" }],
      }));
      const report = startSession({ task: "限制", limit,
        prepare(request) {
          if (++prepared > limit) throw new EvidenceError("已超过约定的请求次数，请保留 limit。");
          log.push("准备"); return request;
        },
        model(request) {
          const row = expected[sent];
          if (!row) throw new EvidenceError("已超出最多 " + limit + " 次模型请求。");
          same(request.rounds, expected.slice(0, sent), "本次请求中的历史与此前的工具记录不同");
          sent++; log.push(request.memory.join(""));
          return { kind: "call", calls: structuredClone(row.calls) };
        },
        execute(calls) {
          const row = expected[executed++];
          if (!row) throw new EvidenceError("执行工具的次数超过约定。");
          same(calls, row.calls, "工具调用的参数或编号改变了");
          log.push("执行"); return structuredClone(row.results);
        },
      }, new Map([["p", ["规则"]]]), "p", 4);
      same(log, expected.flatMap(() => ["准备", "规则", "执行"]), "请检查回调顺序和次数");
      same(report.rounds, expected, "请保留每一轮独立的工具调用和回执");
      same(report.requests, expected.map((_, i) => ({ task: "限制", memory: ["规则"], rounds: expected.slice(0, i) })),
        "报告中应保留模型实际收到的每次请求");
      same([report.stop, report.requests.length, report.rounds.length], ["limit", limit, limit], "请保留运行报告");
    }
  }],
];

if (process.argv.length > 2) {
  process.stderr.write("用法 node check.ts。无需参数。\n");
  process.exitCode = 2;
} else {
  let passed = 0;
  for (const [title, hint, test] of tests) {
    try { test(); passed++; }
    catch (error) {
      const message = error instanceof Error ? error.message : "请检查 startSession。";
      const detail = error instanceof EvidenceError ? message : "程序异常　" + message;
      process.stdout.write(["复查第 " + (passed + 1) + " 项 · " + title, detail.slice(0, 500), hint,
        "离线提示见 hints.md。回看第六课　https://frank-zhu2000.github.io/harness-academy/learn/subagents-memory/#memory", ""].join("\n"));
      process.exitCode = 1;
      break;
    }
  }
  process.stdout.write("通过 " + passed + " / " + tests.length + " 项。" + (passed === tests.length
    ? "试着解释为什么保存成功时，还可能一次模型请求也没有。\n" : "已在第一个失败处停止。\n"));
}

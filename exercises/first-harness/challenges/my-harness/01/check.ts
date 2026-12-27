import { isDeepStrictEqual } from "node:util";
import { run, readAll } from "../harness.ts";
import type { Call, Result } from "../types.ts";

// 只对照公开输入与输出，支持分支、循环和数组转换等不同写法。
const question = (id: string, input: unknown, name = "exists"): Call => ({ id, name, input });
const reply = (id: string, text: string, ok = true): Result => ({ id, ok, text });
const fileTable = () => new Map([["z.md", ""], [" a.md ", "提示"], ["draft.md", "草稿"]]);
const bad = "INVALID_INPUT";
const lesson = "https://frank-zhu2000.github.io/harness-academy/learn/";
const pairing = "tools-events/#read-3";
const context = "minimal-loop/#result-code";
function demand(condition: boolean, why: string) {
  if (!condition) throw new Error(why);
}
function verify(calls: Call[], expected: Result[], files = fileTable()) {
  const before = structuredClone(calls);
  const snapshot = structuredClone(files);
  const actual = readAll(calls, files);
  demand(isDeepStrictEqual(calls, before), "请保留原调用列表、顺序和参数。改动输入会影响历史记录。");
  demand(isDeepStrictEqual(files, snapshot), "文件表发生变化。查询不应写入或清除文件。");
  demand(Array.isArray(actual) && actual.length === calls.length, "每个调用都要有一条回执。不能漏掉失败项或合并相同文件名。");
  for (const [i, target] of expected.entries()) {
    const row = actual[i];
    demand(row?.id === target.id, "第 " + (i + 1) + " 条回执应保留编号 " + target.id + "，顺序与调用相同。");
    demand(isDeepStrictEqual(row, target), "调用 " + target.id + " 期望 " + JSON.stringify(target) + "，实际 " + JSON.stringify(row)?.slice(0, 150));
  }
}
function onlyMembership() {
  const queries: string[] = [];
  const forbidden: string[] = [];
  const files = new Proxy(fileTable(), {
    get(target, key) {
      if (key === "has") return (name: string) => { queries.push(name); return target.has(name); };
      forbidden.push(String(key));
      throw new Error("exists 尝试使用 " + String(key) + "。这里仅提供 has 查询。");
    },
  });
  const calls = [question("e7", "draft.md"), question("e3", "gone.md"), question("e5", "  ")];
  const results = readAll(calls, files);
  demand(!forbidden.length && queries.includes("draft.md") && queries.includes("gone.md") && queries.every(k => k === "draft.md" || k === "gone.md"), "仅用 has 查询有效原名，不要读取正文、枚举目录或查询无效参数。");
  demand(isDeepStrictEqual(results, [reply("e7", "true"), reply("e3", "false"), reply("e5", bad, false)]), "查询权限受限时，仍需返回三条完整回执。");
}
function visibility() {
  for (const present of [false, true]) {
    const calls = [question("no", ""), question("check-87", "签收.md")];
    const files = new Map<string, string>();
    if (present) files.set("签收.md", "");
    const expected = [{ calls, results: [reply("no", bad, false), reply("check-87", String(present))] }];
    for (const limit of [1, 2]) {
      const seen: unknown[] = [];
      const outcome = run({ task: "查询签收单", limit, execute: batch => readAll(batch, files), model(request) {
        seen.push(structuredClone(request.rounds));
        if (seen.length === 1) return { kind: "call", calls };
        return { kind: "done", text: request.rounds[0]?.results[1]?.text ?? "缺少回执" };
      }});
      demand(isDeepStrictEqual(outcome.rounds, expected), "执行器应保存完整的一轮，含无效参数的失败回执。");
      demand(isDeepStrictEqual(seen, limit === 1 ? [[]] : [[], expected]), "比较实际发出的请求。只有第二次能看到上一轮的结果。");
      demand(isDeepStrictEqual(outcome.requests.map(r => r.rounds), seen), "第一份请求后来被改变了。请保留请求当时的快照。");
      demand(outcome.stop === (limit === 1 ? "limit" : "done") && outcome.text === (limit === 1 ? "" : String(present)), "检查请求预算和回答是否由回执决定。");
    }
  }
}
const tests: [string, string, () => void, string?][] = [
  ["新工具", "在 harness.ts 的 readAll 中找到拒绝未知工具的分支。它认识 exists 吗？", () => verify([question("q4", "draft.md")], [reply("q4", "true")])],
  ["空文件和缺失文件", "空文件仍占一个名字。查无此名也是一次成功的查询，注意 text 的类型。", () => verify([question("z8", "z.md"), question("a1", "gone.md")], [reply("z8", "true"), reply("a1", "false")])],
  ["参数和原名", "先拒绝非字符串、空串和纯空白。合法名字的首尾空格要保留。", () => {
    const invalid = [null, false, 0, {}, [], undefined, "", " ", "\t\n", "　"].map((x, i) => question("i" + i, x));
    verify([...invalid, question("raw", " a.md "), question("plain", "a.md"), question("case", "Z.md")], [...invalid.map(c => reply(c.id, bad, false)), reply("raw", "true"), reply("plain", "false"), reply("case", "false")]);
  }],
  ["只查名字", "查询只需要成员关系，不能为了判断存在就读取文件内容或列出全部文件。", onlyMembership],
  ["原工具仍能工作", "read 按原名查询。带空格的「 a.md 」和「a.md」是两个不同的名字，后者缺失时返回 NOT_FOUND。保留 list 和未知工具的原有规则。", () => verify([
    question("r1", "z.md", "read"), question("r2", "old", "read"), question("r3", " ", "read"), question("r4", 1, "read"), question("r-space", " a.md ", "read"), question("r-plain", "a.md", "read"), question("ls", null, "list"), question("bad", "", "list"), question("x", 0, "other"), question("y", "draft.md", "write"),
  ], [reply("r1", ""), reply("r2", "NOT_FOUND", false), reply("r3", bad, false), reply("r4", bad, false), reply("r-space", "提示"), reply("r-plain", "NOT_FOUND", false), reply("ls", " a.md \ndraft.md\nz.md"), reply("bad", bad, false), reply("x", "UNKNOWN_TOOL", false), reply("y", "UNKNOWN_TOOL", false)])],
  ["同批多次查询", "先失败，也要继续。再次查同一文件时，沿用这一条调用自己的编号。", () => {
    verify([], []);
    verify([question("z-9", ""), question("b-2", "draft.md"), question("t-1", "draft.md", "read"), question("a-0", "draft.md"), question("k-7", "lost")], [reply("z-9", bad, false), reply("b-2", "true"), reply("t-1", "草稿"), reply("a-0", "true"), reply("k-7", "false")]);
  }],
  ["谁看见了结果", "分别运行 node demo.ts once 和 node demo.ts。比较执行记录和两次请求。", visibility, context],
];
if (process.argv.length > 2) {
  process.stderr.write("用法 node check.ts，无需参数。\n");
  process.exitCode = 2;
} else {
  let passed = 0;
  for (const [title, hint, check, link] of tests) {
    try { check(); passed++; }
    catch (error) {
      const why = error instanceof Error ? error.message : "执行时发生异常";
      process.stdout.write(["复查第 " + (passed + 1) + " 项 · " + title, why.slice(0, 280), hint, "离线提示见 hints.md，课文可选　" + lesson + (link ?? pairing), ""].join("\n"));
      process.exitCode = 1;
      break;
    }
  }
  process.stdout.write("通过 " + passed + " / " + tests.length + " 项。" + (passed === tests.length ? "再用 node demo.ts change 解释为什么回答改变。" : "已在第一个失败处停止。") + "\n");
}

import { EvidenceError, outside, target, trial, versionA, versionB } from "./workbench.ts";
import type { Scenario, Stage } from "./workbench.ts";
import { verifyEvidence } from "./evidence.ts";
import type { Outcome } from "./evidence.ts";

const lesson = "https://frank-zhu2000.github.io/harness-academy/learn/permissions-planning/";
function verify(options: Scenario, outcome: Outcome, count: 0 | 1 | 2) {
  verifyEvidence(trial(options), options, outcome, count);
}

function stale(during: Stage) {
  for (const patch of [{ text: versionB }, { id: "w-18" }, { path: "notes.md" },
    { text: versionA + " " }, { id: "w-17 " }, { path: target + " " }]) {
    verify({ edit: { during, patch } }, "STALE_DRAFT", during === "plan" ? 1 : 2);
  }
  verify({ initial: { id: "w-33" }, edit: { during, patch: { text: versionB } } }, "STALE_DRAFT", during === "plan" ? 1 : 2);
}
const tests: [string, string, () => void, string?][] = [
  ["计划批准，写入被拒", "运行 node demo.ts deny。计划只确定目标，第二次要送审本次编号、路径与完整正文。", () => {
    verify({ decline: "write" }, "DENIED", 2);
    verify({ decline: "write", previous: null, initial: { id: "w-25", text: "" } }, "DENIED", 2);
  }],
  ["目标与计划", "目标不合规时不要申请审批。计划被拒后立即停止。", () => {
    for (const path of ["notes.md", "src/hello.ts", "hello.ts.bak", " hello.ts ", "HELLO.TS", ""]) {
      verify({ initial: { path } }, "BLOCKED", 0);
    }
    verify({ initial: { id: "w-31", path: "other.ts" } }, "BLOCKED", 0);
    verify({ decline: "plan" }, "DENIED", 1);
  }],
  ["落笔后读回", "运行 node demo.ts allow。空正文也可以是完整批准稿。请对照两次审批、写入、读回和最终回执。", () => {
    verify({}, "OK", 2);
    verify({ previous: null, initial: { id: "w-42", text: "  第一行\n第二行  " } }, "OK", 2);
    verify({ initial: { id: "empty", text: "" } }, "OK", 2);
    verify({ previous: versionA }, "OK", 2);
  }, "exercise"],
  ["落笔后内容改变", "运行 node demo.ts mismatch。即使等长或只差一个空格，只要正文不同或文件已消失就报告 MISMATCH，保留现场。", () => {
    verify({ afterWrite: "replace" }, "MISMATCH", 2);
    verify({ afterWrite: "replace", initial: { id: "w-32", text: outside + " " } }, "MISMATCH", 2);
    verify({ afterWrite: "remove", initial: { text: "" } }, "MISMATCH", 2);
  }, "exercise"],
  ["写入审批期间换稿", "运行 node demo.ts swap。保存入口值，同时保留对 draft 的引用。重新核对 id、path、text。", () => stale("write")],
  ["计划审批期间换稿", "第一次批准返回后就检查版本。此时已经换稿，不应继续申请写入。", () => stale("plan")],
  ["拒绝与换稿同时发生", "优先尊重拒绝。回执必须沿用本次送审时的编号。", () => {
    for (const during of ["plan", "write"] satisfies Stage[]) {
      verify({ decline: during, edit: { during, patch: { id: "w-91", text: versionB } } }, "DENIED", during === "plan" ? 1 : 2);
    }
  }],
  ["新稿单独送审", "换稿后保留编辑器的内容。下一次独立交付仍须两次审批，比较字段的值。", () => {
    const next = { id: "w-18", path: target, text: versionB };
    verify({ edit: { during: "write", patch: next } }, "STALE_DRAFT", 2);
    verify({ initial: next }, "OK", 2);
    verify({ initial: next, edit: { during: "plan", patch: { ...next } } }, "OK", 2);
    verify({ initial: next, decline: "write" }, "DENIED", 2);
  }],
];

if (process.argv.length > 2) {
  process.stderr.write("用法 node check.ts。无需参数。\n");
  process.exitCode = 2;
} else {
  let passed = 0;
  for (const [title, hint, check, anchor] of tests) {
    try { check(); passed++; }
    catch (error) {
      const message = error instanceof Error ? error.message : "请查看 deliver 的返回值。";
      const why = error instanceof EvidenceError ? message : "程序异常　" + message;
      process.stdout.write(["复查第 " + (passed + 1) + " 项 · " + title, why.slice(0, 380), hint,
        "离线提示见 hints.md。回看第三课　" + lesson + "#" + (anchor ?? "read-2"), ""].join("\n"));
      process.exitCode = 1;
      break;
    }
  }
  process.stdout.write("通过 " + passed + " / " + tests.length + " 项。" + (passed === tests.length ? "试着解释 swap 和 mismatch 的写入次数为什么不同。" : "已在第一个失败处停止。") + "\n");
}

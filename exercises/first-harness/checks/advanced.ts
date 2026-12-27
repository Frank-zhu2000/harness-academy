import assert from "node:assert/strict";
import type { Approval, Draft, Harness, Mode, Read, Register, Request, Round } from "../types.ts";

function round(...ids: string[]): Round {
  return {
    calls: ids.map(id => ({ id, name: "read", input: id })),
    results: ids.map(id => ({ id, ok: true, text: "内容 " + id })),
  };
}

const size = (request: Request) => JSON.stringify(request).length;
const noApproval = () => assert.fail("此时不应发起审批");
const draft = { id: "w1", path: "hello.ts", text: "新稿" };
const workspace = () => new Map([[draft.path, "旧稿"]]);
const runOnce = (h: Harness, memory: readonly string[]) => h.run({
  task: "检查约定", limit: 1, memory,
  model: () => ({ kind: "done", text: "完成" }), execute: () => [],
});

export function advanced(test: Register, h: Harness) {
  test(4, "恰好装得下就保留全部消息", "用序列化后整个请求的字符数比较，别漏掉任务和记忆。", () => {
    const req = { task: "检查", memory: ["中文"], rounds: [round("a"), round("b"), round("c")] };
    const original = structuredClone(req);
    assert.deepEqual(h.compact(req, size(req)), original);
  });
  test(4, "从最早一轮开始裁剪", "整轮移除调用和结果，够用就停。先前请求仍应能完整回看。", () => {
    const req = { task: "查证", memory: ["保留"], rounds: [round("a", "b"), round("c"), round("d"), round("e")] };
    const original = JSON.stringify(req);
    const kept = { ...req, rounds: req.rounds.slice(1) };
    assert.deepEqual(h.compact(req, size(req) - 1), kept);
    assert.deepEqual(h.compact(req, size(kept) - 1), { ...req, rounds: kept.rounds.slice(1) });
    assert.equal(JSON.stringify(req), original);
  });
  test(4, "保留内容仍超限就停止", "最近两轮不能再删。准备请求失败时不要调用模型。", () => {
    const req = { task: "检查", memory: ["约定"], rounds: [round("a"), round("b", "c")] };
    assert.equal(h.compact(req, size(req) - 1), undefined);
    const report = h.run({ task: "检查", limit: 1, prepare: r => h.compact(r, 0),
      model: () => assert.fail("超限后仍请求了模型"), execute: () => [] });
    assert.equal(report.stop, "context-limit");
    assert.deepEqual(report.requests, []);
  });

  test(5, "按登记名取技能正文", "只返回所选手册的文字，找不到就返回 undefined。", () => {
    const skills = new Map([["review", "先检查"], ["edit", "可以修改"]]);
    assert.equal(h.loadSkill("edit", skills), "可以修改");
    assert.equal(h.loadSkill("review", skills), "先检查");
    assert.equal(h.loadSkill("rev", skills), undefined);
  });
  test(5, "钩子不能绕过模式和路径限制", "先检查模式和路径。不符合要求时，跳过 before 和审批。", () => {
    const blocked: [Mode, string][] = [["plan", draft.path], ["readonly", draft.path], ["normal", "other.ts"]];
    for (const [mode, path] of blocked) {
      const files = workspace();
      const before = () => assert.fail("模式或路径不允许，不应调用 before。");
      const result = h.guardedWrite(mode, { ...draft, path }, before, files, noApproval);
      assert.equal(result.id, draft.id);
      assert.equal(result.ok, false);
      assert.deepEqual(files, workspace());
    }
  });
  test(5, "前置检查拒绝后立即停止", "保留原调用编号和旧稿，不再请求批准。", () => {
    const files = workspace();
    const result = h.guardedWrite("normal", draft, () => false, files, noApproval);
    assert.equal(result.id, draft.id);
    assert.equal(result.ok, false);
    assert.deepEqual(files, workspace());
  });
  test(5, "钩子通过，计划被拒", "计划拒绝时停止，不能再批准写入或覆盖旧稿。", () => {
    const files = workspace(), approvals: Approval[] = [];
    const result = h.guardedWrite("normal", draft, () => true, files, proposal => {
      approvals.push(proposal);
      return false;
    });
    assert.deepEqual(approvals, [{ kind: "plan", path: draft.path }]);
    assert.equal(result.ok, false);
    assert.equal(result.id, draft.id);
    assert.deepEqual(files, workspace());
  });
  test(5, "前置检查通过后仍有两次审批", "依次检查草稿、批准计划、审批实际写入。只有最后获准才能修改。", () => {
    for (const allow of [false, true]) {
      const files = workspace(), seen: (Draft | Approval)[] = [];
      const result = h.guardedWrite("normal", draft, d => { seen.push(d); return true; }, files, p => {
        assert.deepEqual(files, workspace());
        seen.push(p);
        return p.kind === "plan" || allow;
      });
      assert.deepEqual(seen, [draft, { kind: "plan", path: draft.path }, { kind: "write", ...draft }]);
      assert.equal(result.id, draft.id);
      assert.equal(result.ok, allow);
      assert.equal(files.get(draft.path), allow ? draft.text : "旧稿");
    }
  });

  const tasks: [string, string] = ["目录", "文档"], read: Read = path => "读到" + path;
  test(6, "预算不足时不启动任何助手", "两人共用剩余次数，先检查能否同时支付两次请求。", async () => {
    const started: string[] = [];
    assert.deepEqual(await h.review(tasks, 1, read, r => { started.push(r.task); return Promise.resolve(""); }), []);
    assert.deepEqual(started, []);
  });
  test(6, "并行完成，按分工顺序交回", "同时启动两份独立请求。只提供读取函数，先完成的报告也要放回原位。", async () => {
    const started: Request[] = [], finished: string[] = [];
    const reports = await h.review(tasks, 2, read, async (request, get, ...extra: unknown[]) => {
      assert.deepEqual(extra, []);
      started.push(request);
      await Promise.resolve();
      assert.equal(started.length, 2, "第一份结果返回之前，两份委派都应发出。");
      if (request.task === tasks[0]) await Promise.resolve();
      finished.push(request.task);
      return get(request.task) ?? assert.fail("只读助手未拿到文件");
    });
    assert.equal(started.length, 2);
    for (const task of tasks) {
      assert.deepEqual(started.find(r => r.task === task), { task, memory: [], rounds: [] });
    }
    assert.notEqual(started[0]?.rounds, started[1]?.rounds);
    assert.notEqual(started[0]?.memory, started[1]?.memory);
    assert.deepEqual(finished, [tasks[1], tasks[0]]);
    assert.deepEqual(reports, tasks.map(read));
  });
  test(6, "拒绝空白、超长或未批准的记忆", "先检查原文的 UTF-16 长度，合法的条目也需逐条确认。", () => {
    const book: string[] = [], seen: Approval[] = [], full = "📘".repeat(150);
    for (const text of ["", "   ", full + "字"]) assert.equal(h.remember(text, book, noApproval), false);
    assert.equal(h.remember(full, book, p => { seen.push(p); return false; }), false);
    assert.deepEqual(seen, [{ kind: "memory", text: full }]);
    assert.deepEqual(book, []);
  });
  test(6, "记忆总长度最多 2000", "把已有条目也算进去。达到上限后不能再追加。", () => {
    const entries = [...Array.from({ length: 6 }, () => "旧".repeat(300)), "旧".repeat(199)];
    const book = [...entries], last = "新";
    assert.equal(h.remember(last, book, () => true), true);
    assert.equal(h.remember("多", book, noApproval), false);
    assert.deepEqual(book, [...entries, last]);
  });
  test(6, "保存后另开会话检查加载", "确认完整原文，再检查新请求。保存不能反过来改变旧请求。", () => {
    const book: string[] = [], seen: Approval[] = [], text = " " + "约".repeat(298) + " ";
    const old = runOnce(h, book);
    assert.equal(h.remember(text, book, p => { seen.push(p); return true; }), true);
    assert.deepEqual(seen, [{ kind: "memory", text }]);
    assert.deepEqual(book, [text]);
    assert.deepEqual(old.requests[0]?.memory, []);
    assert.deepEqual(runOnce(h, book).requests[0]?.memory, [text]);
  });
}

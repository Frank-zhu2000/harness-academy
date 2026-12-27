import assert from "node:assert/strict";
import type { Approval, Call, Harness, Register, Reply, Request } from "../types.ts";
export function basics(test: Register, h: Harness) {
  const calls = [{ id: "read-1", name: "read", input: "task.md" }];
  const results = [{ id: "read-1", ok: true, text: "向小林问好" }];
  const task = "照着文件问好";
  const unexpected = () => assert.fail("这里不应该发生调用");
  test(1, "工具返回后，下一次请求才带上正文", "保存每次发出的请求，再把调用和结果一起追加到新一轮。检查第一份请求有没有被改写。", () => {
    const seen: Request[] = [];
    const report = h.run({ task, limit: 3, memory: ["用中文"],
      model(request) {
        seen.push(request);
        assert.ok(seen.length <= 2, "收到完成回复后应立即停止");
        if (seen.length === 1) return { kind: "call", calls };
        assert.deepEqual(request.rounds, [{ calls, results }]);
        return { kind: "done", text: "你好，小林！" };
      },
      execute(batch) { assert.deepEqual(batch, calls); return results; },
    });
    assert.equal(seen.length, 2, "这道题应发出两次请求。只读完文件就停，模型还收不到正文。");
    const first = { task, memory: ["用中文"], rounds: [] };
    assert.deepEqual(seen, [first, { ...first, rounds: [{ calls, results }] }]);
    assert.deepEqual(report, { stop: "done", text: "你好，小林！", requests: seen, rounds: [{ calls, results }] });
  });
  test(1, "第一句就完成", "先检查回复的 kind。收到 done 时直接交回答案。", () => {
    let count = 0;
    const model = (): Reply => { assert.equal(++count, 1); return { kind: "done", text: "早上好" }; };
    const report = h.run({ task: "问好", limit: 2, model, execute: unexpected });
    assert.deepEqual(report, { stop: "done", text: "早上好", requests: [{ task: "问好", memory: [], rounds: [] }], rounds: [] });
  });
  test(1, "预算为零时不发请求", "调用模型之前检查还剩几次机会。", () => {
    const report = h.run({ task, limit: 0, model: unexpected, execute: unexpected });
    assert.deepEqual(report, { stop: "limit", text: "", requests: [], rounds: [] });
  });
  test(1, "只剩一次时仍要记下工具结果", "预算按模型请求计数。最后一次工具执行完成后，保留这一轮并停止。", () => {
    let count = 0;
    const model = (): Reply => { assert.equal(++count, 1); return { kind: "call", calls }; };
    const report = h.run({ task, limit: 1, model, execute: () => results });
    assert.deepEqual(report, { stop: "limit", text: "", requests: [{ task, memory: [], rounds: [] }], rounds: [{ calls, results }] });
  });
  test(1, "下一次请求放不下", "每次发送前调用 prepare。它返回 undefined 时，保留上一轮并停止，别记下未发送的请求。", () => {
    let count = 0;
    const model = (): Reply => { assert.equal(++count, 1); return { kind: "call", calls }; };
    const report = h.run({ task, limit: 2, model, execute: () => results,
      prepare: request => request.rounds.length ? undefined : request });
    assert.equal(report.stop, "context-limit");
    assert.equal(report.requests.length, 1);
    assert.deepEqual(report.rounds, [{ calls, results }]);
  });

  test(1, "发出的请求与完整历史分别保留", "用 prepare 返回的请求调用模型，并记下那一份。完整历史仍保留收到的结果。", () => {
    const sent: Request[] = [];
    const report = h.run({ task, limit: 2,
      execute: () => results,
      prepare: req => ({ ...req, rounds: [] }),
      model(req) {
        assert.ok(sent.length < 2);
        sent.push(req);
        return sent.length === 1 ? { kind: "call", calls } : { kind: "done", text: "结束" };
      },
    });
    assert.deepEqual(sent[1]?.rounds, []);
    assert.deepEqual(report.requests, sent);
    assert.deepEqual(report.rounds, [{ calls, results }]);
  });

  const files = () => new Map([["task.md", "向小林问好"], ["empty.md", ""]]);
  test(2, "先列目录，再读正文", "用换行连接排序后的文件名。按调用顺序交回结果，保留各自的编号。", () => {
    const list = { id: "z", name: "list", input: null };
    const table = files();
    assert.deepEqual(h.readAll([list, ...calls], table), [{ id: "z", ok: true, text: "empty.md\ntask.md" }, ...results]);
    assert.deepEqual(table, files());
  });
  test(2, "空文件与缺失文件", "空字符串也是正文。检查 Map 里有没有这个键。", () => {
    const read = (input: string): Call => ({ id: input, name: "read", input });
    assert.deepEqual(h.readAll([read("empty.md"), read("lost.md")], files()), [
      { id: "empty.md", ok: true, text: "" }, { id: "lost.md", ok: false, text: "NOT_FOUND" },
    ]);
  });
  test(2, "检查工具参数", "list 只接受 null。read 需要非空且非纯空白的字符串文件名。", () => {
    const invalid: [string, unknown][] = [["list", ""], ["read", ""], ["read", " "], ["read", null], ["read", 7]];
    for (const [name, input] of invalid) {
      assert.deepEqual(h.readAll([{ id: "x", name, input }], files()), [{ id: "x", ok: false, text: "INVALID_INPUT" }]);
    }
  });
  test(2, "陌生工具也要有回执", "给未知工具返回 UNKNOWN_TOOL，再处理后面的正常调用。", () => {
    const unknown = { id: "u", name: "send", input: null };
    assert.deepEqual(h.readAll([unknown, ...calls], files()), [{ id: "u", ok: false, text: "UNKNOWN_TOOL" }, ...results]);
  });

  const draft = { id: "w", path: "hello.ts", text: "export const greeting = '你好';" };
  const plan = { kind: "plan", path: draft.path };
  const write = { kind: "write", ...draft };
  test(3, "只能写入 hello.ts", "在请求批准前，先逐字核对允许的文件名。", () => {
    const table = files();
    const result = h.deliver({ ...draft, path: "other/hello.ts" }, table, unexpected);
    assert.equal(result.ok, false);
    assert.deepEqual(table, files());
  });
  for (const reject of ["plan", "write"]) {
    const title = reject === "plan" ? "计划被拒就停止" : "计划获准后仍可拒绝写入";
    test(3, title, "每次批准只管一次决定。遭到拒绝就返回失败，保留原文件。", () => {
      const table = new Map([[draft.path, "旧稿"]]);
      const seen: Approval[] = [];
      const result = h.deliver(draft, table, proposal => {
        assert.ok(seen.length < 2);
        assert.equal(table.get(draft.path), "旧稿");
        seen.push(proposal);
        return proposal.kind !== reject;
      });
      assert.deepEqual(seen, reject === "plan" ? [plan] : [plan, write]);
      assert.equal(result.ok, false);
      assert.equal(result.id, draft.id);
      assert.deepEqual([...table], [[draft.path, "旧稿"]]);
    });
  }
  test(3, "两次批准后再写入", "先展示计划，再展示这次写入的编号、路径与完整正文。写入后读回核对。", () => {
    const table = new Map<string, string>();
    const seen: Approval[] = [];
    const result = h.deliver(draft, table, proposal => {
      assert.equal(table.size, 0);
      assert.ok(seen.length < 2);
      seen.push(proposal);
      return true;
    });
    assert.deepEqual(seen, [plan, write]);
    assert.deepEqual([...table], [[draft.path, draft.text]]);
    assert.deepEqual(result, { id: draft.id, ok: true, text: draft.text });
  });
  test(3, "读回内容变了", "批准稿和写入后的正文可能不同。用 files.get 读回比较，发现不一致要报告失败。", () => {
    class Changed extends Map<string, string> {
      override get(key: string) { return this.has(key) ? "别人改了稿" : undefined; }
    }
    let count = 0;
    const approve = () => { assert.ok(++count <= 2); return true; };
    assert.equal(h.deliver(draft, new Changed(), approve).ok, false);
  });
}

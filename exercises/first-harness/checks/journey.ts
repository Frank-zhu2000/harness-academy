import assert from "node:assert/strict";
import type { Harness, Register } from "../types.ts";
import { practice } from "../mission.ts";
import { basics } from "./basics.ts";
import { advanced } from "./advanced.ts";

// 读者和课程工程共用这组检查。前两组检查函数，下面四项检查接到助手之后的行为。
export function exercises(test: Register, h: Harness) {
  basics(test, h);
  advanced(test, h);

  test(2, "助手收到正文，仍保持只读", "分别执行 node demo.ts 1 和 node demo.ts 2，对照第二份请求中的结果编号。", async () => {
    for (const step of [1, 2]) {
      const { report, file, decisions } = await practice(h, { step });
      assert.equal(report.stop, "done");
      assert.equal(report.requests.length, 2);
      assert.deepEqual(report.requests[0]?.rounds, []);
      const results = report.requests[1]?.rounds[0]?.results;
      assert.deepEqual(results?.map(r => r.id), step === 1 ? ["brief"] : ["list", "brief"]);
      assert.ok(results?.at(-1)?.text.includes("朋友"));
      assert.equal(file, undefined);
      assert.deepEqual(decisions, []);
    }
  });

  test(3, "批准计划、拒绝写入，模型能看到失败", "请核对 node demo.ts 3 deny 的最后一次请求。失败回执也应回到模型。", async () => {
    const { decisions, report, file } = await practice(h, { step: 3 });
    assert.deepEqual(decisions.map(d => [d.proposal.kind, d.accepted]), [["plan", true], ["write", false]]);
    assert.equal(report.stop, "done");
    const receipt = report.requests.at(-1)?.rounds.at(-1)?.results.at(-1);
    assert.equal(receipt?.id, "draft");
    assert.equal(receipt?.ok, false);
    assert.equal(file, undefined);
  });

  test(5, "交付同一份稿，旧笔记只从后续请求中退出", "分别用第 3、4、5 步允许写入。检查最后两轮、正文与技能是否对应。", async () => {
    for (const step of [3, 4, 5]) {
      const { decisions, report, file } = await practice(h, { step, write: true });
      assert.equal(report.stop, "done");
      assert.ok(file?.includes("export function greet"));
      assert.deepEqual(decisions[1], { accepted: true, proposal: { kind: "write", path: "hello.ts", id: "draft", text: file } });
      assert.deepEqual(report.rounds.at(-1)?.results[0], { id: "draft", ok: true, text: file });
      if (step >= 4) {
        assert.equal(report.requests[1]?.rounds[0]?.results[0]?.id, "notes");
        assert.deepEqual(report.requests.at(-1)?.rounds, report.rounds.slice(1));
      }
      const calls = report.rounds.flatMap(r => r.calls.map(c => c.name));
      assert.equal(calls.includes("skill"), step >= 5);
      assert.equal(calls.filter(c => c === "write").length, 1);
    }
  });

  test(6, "两位助手独立查证，写入授权和记忆授权互不替代", "对比 node demo.ts 6 allow 和加上 save 后的新请求。", async () => {
    const denied = await practice(h, { step: 6 });
    assert.equal(denied.file, undefined);
    assert.deepEqual(denied.notes, []);
    assert.deepEqual(denied.decisions.map(d => d.accepted), [true, false]);
    for (const save of [false, true]) {
      const result = await practice(h, { step: 6, write: true, save });
      assert.deepEqual(result.notes, ["request.md 含有「朋友」", "hello.ts 含有「朋友」"]);
      assert.deepEqual(result.report.requests[0]?.memory, []);
      assert.deepEqual(result.decisions.at(-1), { accepted: save, proposal: { kind: "memory", text: "空名字用朋友" } });
      assert.deepEqual(result.next?.requests[0]?.memory, save ? ["空名字用朋友"] : []);
    }
  });
}

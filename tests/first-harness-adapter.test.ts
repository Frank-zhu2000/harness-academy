import { describe, expect, test } from "vitest";
import { readAll } from "../exercises/first-harness/reference.ts";
import { bridge } from "../exercises/first-harness/adapter/bridge.ts";
import { bridge as solution } from "../exercises/first-harness/adapter/solution.ts";
import { exercise, sample, simulate } from "../exercises/first-harness/adapter/lab.ts";
import type { Send, Link } from "../exercises/first-harness/adapter/lab.ts";

const call = (id: string, args = '{"path":"request.md"}', name = "read") => ({
  id, type: "function", function: { name, arguments: args },
});
const calls = (...items: unknown[]) => ({
  choices: [{ finish_reason: "tool_calls", message: { role: "assistant", content: null, tool_calls: items } }],
});
const done = (content: string) => ({ choices: [{ finish_reason: "stop", message: { role: "assistant", content } }] });
const pair = (first: unknown, second: unknown = done("朋友")) => {
  const bodies: unknown[] = [];
  const send: Send = body => {
    bodies.push(structuredClone(body));
    return Promise.resolve(bodies.length === 1 ? first : second);
  };
  return { bodies, send };
};
const attempt = (send: Send, patch: Partial<Parameters<typeof exercise>[0]> = {}) =>
  exercise({ send, model: "local", readAll, bridge: solution, ...patch });

describe("选做 · 两次请求与工具回执", () => {
  test("起始实现能读到需求，但缺少回执的请求不会发给服务", async () => {
    const { send, bodies } = pair(calls(call("c_42")));
    const result = await attempt(send, { bridge });
    expect(result.stop).toBe("MISSING_RESULT");
    expect(result.read).toBe(true);
    expect(result.attempts).toHaveLength(1);
    expect(bodies).toHaveLength(1);
  });

  test("首份请求无答案，第二份包含原助手消息和每个工具结果，含出错项", async () => {
    const items = [call("A", '{"path":"notes.md"}'), call("B", '{ "path" : "request.md" }')];
    const { send, bodies } = pair(calls(...items));
    const result = await attempt(send);
    expect(result.stop).toBe("done");
    expect(bodies).toHaveLength(2);
    expect(JSON.stringify(bodies[0])).not.toContain("朋友");
    expect(result.attempts.map(r => [r.carriesText, r.responded])).toEqual([[false, true], [true, true]]);
    expect(bodies[0]).toMatchObject({ model: "local", stream: false, tools: [{ function: { name: "read" } }] });
    expect(JSON.stringify(bodies[0])).toContain("request.md");
    expect(bodies[1]).toMatchObject({ messages: [
      { role: "user" },
      { role: "assistant", content: null, tool_calls: items },
      { role: "tool", tool_call_id: "A", content: JSON.stringify({ ok: false, text: "NOT_FOUND" }) },
      { role: "tool", tool_call_id: "B", content: JSON.stringify({ ok: true, text: sample("朋友") }) },
    ] });
  });

  test("即使提前给出正确称呼，也无法证明工具回填", async () => {
    expect((await attempt(pair(done("朋友")).send)).stop).toBe("NO_CALL");
    const report = await attempt(pair(calls(call("r")), done("同学")).send);
    expect(report.stop).toBe("ANSWER_MISMATCH");
    expect(report.attempts[1]).toMatchObject({ carriesText: true, responded: true });
  });

  test("单次预算仍执行读取，但没有带正文的新请求", async () => {
    const { send, bodies } = pair(calls(call("x")));
    const report = await attempt(send, { limit: 1 });
    expect(report).toMatchObject({ read: true, stop: "limit", attempts: [{ carriesText: false }] });
    expect(bodies).toHaveLength(1);
  });

  test("只改内存里的约定，第二次请求和答案随之改变", async () => {
    const runs: unknown[][] = [];
    for (const who of ["朋友", "同学"]) {
      const bodies: unknown[] = [];
      const result = await attempt(body => { bodies.push(body); return simulate(body); }, { who });
      expect(result.stop).toBe("done");
      expect(JSON.stringify(bodies[1])).toContain(sample(who));
      runs.push(bodies);
    }
    expect(runs[0]?.[0]).toEqual(runs[1]?.[0]);
    expect(runs[0]?.[1]).not.toEqual(runs[1]?.[1]);
  });

  test("工具参数错误、未声明工具和成功调用按编号分别回填，不执行未知工具", async () => {
    const { send, bodies } = pair(calls(call("q", "{}", "list"), call("t", "not-json"),
      call("u", '{"path":"request.md","extra":true}'), call("z")));
    const seen: string[] = [];
    const result = await attempt(send, { readAll(batch, files) {
      seen.push(...batch.map(item => item.id));
      return readAll(batch, files);
    } });
    expect(seen).toEqual(["z"]);
    expect(result.stop).toBe("done");
    expect(JSON.stringify(bodies[1])).toContain("UNKNOWN_TOOL");
    expect(JSON.stringify(bodies[1]).match(/INVALID_INPUT/gu)).toHaveLength(2);
  });

  test("回执缺项、错配或正文被替换时，在第二次调用之前停止", async () => {
    const wrong: Link[] = [a => [a], (a, rows) => solution(a, rows.map(r => ({ ...r, id: "other" }))),
      (a, rows) => solution(a, rows.map(r => ({ ...r, text: "edited" })))];
    for (const resolve of wrong) {
      const { send, bodies } = pair(calls(call("r")));
      const result = await attempt(send, { bridge: resolve });
      expect(result.stop).toBe("MISSING_RESULT");
      expect(bodies).toHaveLength(1);
    }
  });

  test("工具自身回执错误时不发送未经验证的内容", async () => {
    for (const change of [{ id: "other" }, { text: "private content" }, { ok: false }]) {
      const { send, bodies } = pair(calls(call("r")));
      const result = await attempt(send, { readAll(batch, files) { return readAll(batch, files).map(r => ({ ...r, ...change })); } });
      expect(result.stop).toBe("BAD_READ");
      expect(bodies).toHaveLength(1);
      expect(JSON.stringify(result)).not.toContain("private content");
    }
  });

  test("第二次传输失败不能说模型已收到，不能靠脚本演示补全", async () => {
    let count = 0;
    const report = await attempt(() => ++count === 1 ? Promise.resolve(calls(call("x"))) : Promise.reject(new Error("TIMEOUT")));
    expect(report).toMatchObject({ stop: "TIMEOUT", read: true, attempts: [
      { carriesText: false, responded: true }, { carriesText: true, responded: false },
    ] });
    expect(count).toBe(2);
  });

  test("模型原文、隐藏字段和底层异常不能进入验收记录", async () => {
    const message = { role: "assistant", content: null, tool_calls: [call("x")], reasoning_content: "private note" };
    const first = { choices: [{ finish_reason: "tool_calls", message }], usage: { prompt_tokens: 8 } };
    const { send, bodies } = pair(first, { ...done("private answer"), usage: { completion_tokens: 3 } });
    const report = await attempt(send);
    expect(report.attempts.map(r => [r.inputTokens, r.outputTokens])).toEqual([[8, null], [null, 3]]);
    expect(JSON.stringify([bodies, report])).not.toContain("private");
    const failed = await attempt(() => Promise.reject(new Error("private detail")));
    expect(failed.stop).toBe("INVALID_RESPONSE");
    expect(JSON.stringify(failed)).not.toContain("private");
  });

  test.each([
    [calls(call("x"), call("x")), "INVALID_RESPONSE"], [calls(call("")), "INVALID_RESPONSE"],
    [calls(), "INVALID_RESPONSE"], [done("  "), "INVALID_RESPONSE"], [null, "INVALID_RESPONSE"],
    [{ choices: [{ finish_reason: "length", message: { role: "assistant", content: "一半" } }] }, "TRUNCATED"],
    [{ choices: [{ finish_reason: "stop", message: { role: "assistant", refusal: "拒绝", content: null } }] }, "REFUSED"],
  ])("无效或中止的响应 %# 不能进入下一轮", async (bad, reason) => {
    const { send, bodies } = pair(bad);
    expect((await attempt(send)).stop).toBe(reason);
    expect(bodies).toHaveLength(1);
  });

  test("第二轮再次要求工具时不会突破预算，也不会冒充任务完成", async () => {
    const { send, bodies } = pair(calls(call("x")), calls(call("y")));
    const result = await attempt(send);
    expect(result.stop).toBe("CALL_AGAIN");
    expect(bodies).toHaveLength(2);
  });

  test("全部读取失败时省下第二次请求，不把错误当作正文", async () => {
    for (const proposed of [call("x", "{}", "list"), call("x", "{}"), call("x", '{"path":"other.md"}')]) {
      const { send, bodies } = pair(calls(proposed));
      const result = await attempt(send);
      expect(result).toMatchObject({ stop: "NO_READ", read: false });
      expect(bodies).toHaveLength(1);
    }
  });

  test.each([{ function_call: { name: "read", arguments: "{}" } }, { refusal: false }])(
    "旧函数格式或非法拒绝字段不能成为成功答复 %#", async extra => {
      const message = { role: "assistant", content: "朋友", ...extra };
      const result = await attempt(pair(calls(call("x")), { choices: [{ finish_reason: "stop", message }] }).send);
      expect(result.stop).toBe("INVALID_RESPONSE");
    },
  );
});

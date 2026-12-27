import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";
import { checks } from "../exercises/first-harness/adapter/checks.ts";
import { readAll } from "../exercises/first-harness/reference.ts";
import { bridge } from "../exercises/first-harness/adapter/solution.ts";
import { bridge as starter } from "../exercises/first-harness/adapter/bridge.ts";
import type { Link } from "../exercises/first-harness/adapter/lab.ts";
import { run, format } from "../exercises/first-harness/adapter/commands.ts";

const unavailable = (): never => { throw new Error("读取了不该读取的模型配置"); };

test("选做自检在参考解上通过，在起始回填和常见错误上给出对应提示", async () => {
  const result = await checks(bridge, readAll);
  expect(result.passed).toBe(result.total);
  expect(result.total).toBeGreaterThanOrEqual(5);
  const faults: Link[] = [
    starter,
    (a, rows) => {
      const [assistant, ...messages] = bridge(a, rows);
      return [assistant, ...messages.filter(message => !message.content.includes("NOT_FOUND"))];
    },
    (a, rows) => bridge(a, rows.map(r => ({ ...r, id: "brief" }))),
    (a, rows) => bridge(a, rows.map(r => ({ ...r, text: r.text.replaceAll("同学", "朋友") }))),
    (a, rows) => { const result = bridge(a, rows); a.tool_calls.reverse(); return result; },
  ];
  for (const broken of faults) {
    const attempt = await checks(broken, readAll);
    expect(attempt.passed).toBeLessThan(attempt.total);
    expect(attempt.hint.length).toBeGreaterThan(10);
  }
});

for (const [input, expected] of [[[], "朋友"], [["change"], "同学"], [["once"], "limit"]] satisfies [string[], string][]) {
  test("离线模式 " + expected + " 只使用固定样本", async () => {
    const out = await run(input, bridge, readAll, unavailable);
    expect(out.exit).toBe(0);
    expect(out.text).toContain(expected);
    expect(out.text).toContain("离线");
    expect(out.text).not.toContain("密钥已配置");
    if (expected === "limit") expect(out.text).not.toContain("请求 2");
    else {
      expect(out.text).toContain("tool_call_id");
      expect(out.text).toContain("call_73");
      expect(out.text).toContain("空名字用" + expected);
    }
  });
}

test("错误参数或未通过自检的桥接函数不会读取配置或发起真实请求", async () => {
  let hits = 0;
  const connect = (): never => { hits++; throw new Error("CONFIG"); };
  for (const args of [["live"], ["live", "once"], ["--live"], ["live", "--confirm", "extra"]]) {
    expect((await run(args, bridge, readAll, connect)).exit).toBe(2);
  }
  const blocked = await run(["live", "--confirm"], starter, readAll, connect);
  expect(blocked.exit).toBe(1);
  expect(blocked.text).toContain("离线");
  expect(hits).toBe(0);
  expect((await run(["live", "--confirm"], bridge, readAll, connect)).exit).toBe(2);
  expect(hits).toBe(1);
});

test("显式选择真实模式时调用指定提供方，失败不显示敏感原文、不补演示", async () => {
  let attempts = 0;
  const out = await run(["live", "--confirm"], bridge, readAll, () => ({
    model: "test", send() { attempts++; return Promise.reject(new Error("private provider")); },
  }));
  expect(attempts).toBe(1);
  expect(out.exit).toBe(1);
  expect(out.text).toContain("INVALID_RESPONSE");
  expect(out.text).not.toContain("private");
  expect(out.text).not.toContain("朋友");
});

test("第二次超时标明请求包含正文，未获得有效结果，缺失的用量未知", () => {
  const text = format({ read: true, stop: "TIMEOUT", attempts: [
    { responded: true, carriesText: false, inputTokens: 8, outputTokens: null },
    { responded: false, carriesText: true, inputTokens: null, outputTokens: null },
  ] }, "朋友", true);
  expect(text).toContain("TIMEOUT");
  expect(text).toContain("未知");
  expect(text).toContain("未取得");
  expect(text).not.toContain("回答符合");
});

test("仓库里的基础练习有意未完成，进阶检查应给出可执行的诊断", () => {
  const proc = spawnSync(process.execPath, ["exercises/first-harness/adapter/check.ts"], { encoding: "utf8" });
  expect(proc.status).toBe(1);
  expect(proc.stdout + proc.stderr).toContain("readAll");
});

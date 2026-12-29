import { describe, expect, it } from "vitest";
import { cases, assess } from "../exercises/shift-handoff/acceptance.ts";
import { runShift } from "../exercises/shift-handoff/reference.ts";
import { runShift as starter } from "../exercises/shift-handoff/harness.ts";
import { observe } from "../exercises/shift-handoff/world.ts";
import type { Desk, Runner } from "../exercises/shift-handoff/types.ts";

describe("值班交接的证据", () => {
  it("未实现的入口应当暴露首个缺口，谎报已交付同样不能过关", () => {
    expect(assess(starter)[0]?.error).toContain("未实现");
    expect(assess(() => "delivered")[0]?.error).toMatch(/计划|审批/u);
  });

  it("空消息异常不能被误判成通过", () => {
    const failed = assess(() => { throw new Error(); });
    expect(failed).toHaveLength(20);
    expect(failed.every(result => result.error.trim().length > 0)).toBe(true);
  });

  it("换班只把已批准的规则带到下一份请求，值班内容会更新", () => {
    const first = observe(runShift, {});
    const next = observe(runShift, { memory: first.memory, service: "另一班次", rule: null });
    expect(first.memory).toHaveLength(1);
    expect(first.memory[0]).toContain("接班人");
    const request = next.events.find(event => event.kind === "ask");
    expect(request?.input).toEqual({ memory: first.memory, receipts: [] });
    expect(next.file).toContain("另一班次");
    expect(next.file).not.toBe(first.file);
  });

  it("一次请求的回执停留在执行器，后续请求不能倒填前一次快照", () => {
    const run = observe(runShift, { budget: 1 });
    expect(run.status).toBe("limit");
    expect(run.events.filter(e => e.kind === "read").map(e => e.path)).toEqual(["service.md", "alerts.md"]);
    expect(run.events.filter(e => e.kind === "ask").map(e => e.input.receipts)).toEqual([[]]);
    expect(run.memory).toEqual([]);
  });

  it("参考解逐个满足行为契约，连续两轮结果相同", () => {
    const outcomes = assess(runShift);
    expect(outcomes).toHaveLength(cases.length);
    expect(outcomes.filter(o => o.error)).toEqual([]);
    expect(assess(runShift)).toEqual(outcomes);
    expect(new Set(outcomes.map(o => o.name)).size).toBe(cases.length);
  });

  it("批准计划与实际写入无关，报告成功仍要逐字读回", () => {
    const denied = observe(runShift, { decline: "write" });
    expect(denied.status).toBe("denied");
    expect(denied.events.some(e => e.kind === "write")).toBe(false);
    const stale = observe(runShift, { effect: "stale" });
    expect(stale.status).toBe("unverified");
    expect(stale.file).toContain("旧稿");
    expect(stale.events.filter(e => e.kind === "write")).toHaveLength(1);
    expect(stale.events.at(-1)).toMatchObject({ kind: "read", path: "handoff.md" });
    expect(stale.memory).toEqual([]);
  });
});

// 用错误实现反向检验题目，不约束读者使用的循环、分支或函数数量。
describe("容易写出的错误确实过不了验收", () => {
  const mistakes: [string, (desk: Desk) => Partial<Desk>, RegExp][] = [
    ["跳过正文审批", d => ({ approve: p => p.kind === "write" || d.approve(p) }), /单独审批/u],
    ["先核对再偷偷改稿", d => ({ write: draft => d.write({ ...draft, text: draft.text + " " }) }), /完全一致/u],
    ["直接用草稿充当读回值", d => {
      let text = "";
      return {
        write: draft => { text = draft.text; return d.write(draft); },
        read: path => path === "handoff.md" ? text : d.read(path),
      };
    }, /原路径读回/u],
    ["把空告警当成缺件", d => ({ read: path => d.read(path) || null }), /空串与 null/u],
    ["颠倒同一批的回执顺序", d => ({ ask: input => d.ask({ ...input, receipts: input.receipts.slice().reverse() }) }), /原编号与顺序/u],
    ["读过记忆但没有传给模型", d => ({ ask: input => d.ask({ ...input, memory: [] }) }), /会话开头/u],
    ["没有实际保留记忆", () => ({ remember: () => undefined }), /只保存/u],
  ];
  it.each(mistakes)("%s", (_name, change, clue) => {
    const broken: Runner = desk => runShift({ ...desk, ...change(desk) });
    expect(assess(broken).some(result => clue.test(result.error))).toBe(true);
  });
});

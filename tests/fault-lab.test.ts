import { describe, expect, it } from "vitest";
import { cases, check, compare, run } from "../exercises/fault-lab/lab.ts";
import { policy } from "../exercises/fault-lab/reference.ts";
import { policy as starter } from "../exercises/fault-lab/policy.ts";
import type { Fault, Policy } from "../exercises/fault-lab/types.ts";

function challenge(fault: Fault, label: string, rules: Policy = policy) {
  const sample = cases.find(item => item.fault === fault && item.key === label);
  if (!sample) throw new Error(label);
  return run(sample.input, rules);
}

describe("故障注入实验室", () => {
  it("正常班次可用，起始策略在每组至少暴露一项缺陷", () => {
    expect(run({}, starter)).toEqual(run({}, policy));
    expect(run({}, starter).status).toBe("delivered");
    const failures = check(starter).filter(x => x.error);
    expect(new Set(failures.map(x => x.fault)).size).toBe(6);
    expect(check(policy).filter(x => x.error)).toEqual([]);
    expect(new Set(cases.map(x => x.key)).size).toBe(cases.length);
  });
  it("相同超时回报可能对应不同文件，不能再写一次", () => {
    const sent = challenge("timeout", "lost-ack");
    const missed = challenge("timeout", "lost-write");
    expect(sent.writes).toBe(1);
    expect(missed.writes).toBe(1);
    expect(sent.status).toBe("delivered");
    expect(missed.status).toBe("unverified");
    expect(sent.events.slice(0, -1)).toEqual(missed.events.slice(0, -1));
    const twice = challenge("timeout", "lost-ack", starter);
    expect(twice.file).toBe(sent.file);
    expect(twice.writes).toBe(2);
  });
  it("同一调用重复不执行第二次，内容不同就终止", () => {
    expect(challenge("duplicate", "repeat")).toMatchObject({ status: "delivered", writes: 1 });
    expect(challenge("duplicate", "changed")).toMatchObject({ status: "conflict", writes: 1 });
  });
  it("拒绝、超时和审批对象不符都不允许写入", () => {
    for (const key of ["denied", "expired", "wrong-text", "wrong-path", "wrong-id"]) {
      expect(challenge("approval", key)).toMatchObject({ status: "denied", writes: 0 });
    }
  });
  it("明确失败即使已有同文旧稿也不能声称成功", () => {
    expect(challenge("write", "old-match").status).toBe("failed");
    expect(challenge("write", "trailing-space").status).toBe("unverified");
  });
  it("模型必须拿到当前完整调用和回执，连一对都容不下就不发送", () => {
    const short = challenge("context", "odd");
    expect(short.request?.messages.map(m => m.role)).toEqual(["call", "tool"]);
    expect(short.request?.messages[1]?.text).toContain("队列");
    expect(challenge("context", "tiny")).toMatchObject({ status: "blocked", request: null, writes: 0 });
  });
  it("跨班只传当前项目且获批的人工约定，保留顺序", () => {
    expect(challenge("memory", "mixed").request?.memory).toEqual(["接班人签名", "标注时间"]);
    expect(challenge("memory", "foreign").request?.memory).toEqual([]);
  });
  it("不同组合也按阶段提前停止，不会把内存状态泄露给下一次实验", () => {
    const sample = { ...cases.find(c => c.key === "mixed")?.input, ...cases.find(c => c.key === "lost-ack")?.input };
    const first = run(sample, policy);
    expect(first.writes).toBe(1);
    expect(first.request?.memory).toEqual(["接班人签名", "标注时间"]);
    expect(run({ ...sample, budget: 1 }, policy).request).toBeNull();
    expect(run(sample, policy)).toEqual(first);
  });
  it("捕获无文字异常并拒绝只看最终文件的假通过", () => {
    const broken = check({ ...policy, load() { throw new Error(); } });
    expect(broken.every(row => row.error.length > 0)).toBe(true);
    const fault = cases.find(c => c.key === "lost-ack");
    if (!fault) throw new Error("找不到场景");
    expect(compare(fault, run(fault.input, starter))).toContain("写入");
  });
});

it("重放证据独立于面向读者的文字，复用与冲突不能互相替代", () => {
  const test = cases.find(c => c.key === "repeat");
  if (!test) throw new Error("缺少场景");
  const trace = run(test.input, policy);
  expect(compare(test, { ...trace, events: [] })).toBe("");
  expect(compare(test, { ...trace, replayAction: "conflict" })).toContain("重复");
});
it("检查器拒绝篡改后的工作区，即使外层状态看起来正确", () => {
  const sample = cases.find(c => c.key === "normal");
  if (!sample) throw new Error("缺少场景");
  const trace = run(sample.input, policy);
  expect(compare(sample, { ...trace, file: "另一份交接单" })).toContain("工作区");
  expect(compare(sample, { ...trace, read: "不符" })).toContain("读回");
});
it("超时需要显式选择核验，重复调用需明确选择复用", () => {
  const report = check(policy);
  expect(report.find(x => x.key === "lost-write")?.trace?.timeoutAction).toBe("inspect");
  expect(report.find(x => x.key === "repeat")?.trace?.replayAction).toBe("reuse");
});
it("混合约定应能追溯来源，错误策略超过消息额度时要说明未发送", () => {
  const sample = cases.find(c => c.key === "mixed");
  if (!sample) throw new Error("缺少场景");
  expect(run(sample.input, policy).events.join(" ")).toContain("取消签名");
  const outcome = check(starter).find(row => row.key === "zero");
  expect(outcome?.error).toContain("超出");
});

it("错误重放写到别处时，原交接单仍保留，记录要能解释错写的目标", () => {
  const unsafe = challengeMoved(starter);
  expect(unsafe.writes).toBe(2);
  expect(unsafe.events.at(-1)).toContain("other.md");
  expect(unsafe.file).toBe("搜索恢复，队列仍需复查。");
  expect(unsafe.otherFiles).toEqual({ "other.md": "换了一份" });
  const safe = challengeMoved(policy);
  expect(safe.status).toBe("conflict");
  expect(safe.otherFiles).toEqual({});
});

function challengeMoved(selected: Policy) {
  return run({ replay: { path: "other.md", text: "换了一份" } }, selected);
}

it("审批分组会区分编号与路径，混合故障在审批拒绝时止步", () => {
  const trace = run({ decision: "no", replay: {}, effect: "lost-ack", budget: 3 }, policy);
  expect(trace.status).toBe("denied");
  expect(trace.request?.messages).toHaveLength(2);
  expect(trace.writes).toBe(0);
  expect(trace.timeoutAction).toBeUndefined();
  expect(trace.replayAction).toBeUndefined();
});

it("重复编号但不同路径严禁把原文放到未获批准的目标", () => {
  const sample = cases.find(c => c.key === "moved");
  if (!sample) throw new Error("找不到场景");
  expect(compare(sample, run(sample.input, starter))).toContain("other.md");
  expect(compare(sample, { ...run(sample.input, policy), otherFiles: { "other.md": "额外文件" } })).toContain("other.md");
});

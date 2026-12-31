import { expect, it } from "vitest";
import { makeRecoverySample } from "../exercises/budget-recovery/sample.ts";
import * as reference from "../exercises/budget-recovery/reference.ts";

it("两个时点来自同一次排程，拒绝后的回执只更新介绍页，且没有重发指南页", () => {
  const early = makeRecoverySample("paused", reference);
  const late = makeRecoverySample("settled", reference);
  expect(early).toMatchObject({ time: 5, task: "guide", ledger: { paid: { credits: 7 }, held: { credits: 18 } },
    notes: { done: [], remaining: ["intro", "guide"], reason: "CREDIT_LIMIT" }, without: { reason: "OPEN_USAGE" }, withApproval: { reason: "OPEN_USAGE" } });
  expect(late).toMatchObject({ time: 10, task: "guide", ledger: { paid: { credits: 16 }, held: { credits: 0 } },
    notes: { done: ["intro"], remaining: ["guide"], reason: "CREDIT_LIMIT" }, without: { reason: "APPROVAL" }, withApproval: { kind: "eligible", id: "guide" } });
  expect(early.started).toBe(false);
  expect(late.started).toBe(false);
});

it("即使知道成果可交付，异常账本和过期批准不会使恢复判断通过", () => {
  const samples = [["tight", "CREDIT_LIMIT"], ["unknown", "OPEN_USAGE"], ["overrun", "OVER_RESERVATION"], ["expired", "DEADLINE"]] satisfies Array<[Parameters<typeof makeRecoverySample>[0], string]>;
  for (const [name, reason] of samples) expect(makeRecoverySample(name, reference).withApproval).toEqual({kind:"blocked", reason});
  expect(makeRecoverySample("unknown", reference).notes.done).toEqual(["intro"]);
});

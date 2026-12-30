import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseTrace } from "@harness/contracts";
import { hello, review } from "../exercises/observability/samples.ts";
import { buildEvidence } from "../scripts/observability-evidence.ts";

function trace(id: string) {
  return parseTrace(JSON.parse(readFileSync("apps/web/public/academy/traces/" + id + ".json", "utf8")));
}

describe("完整录制的运行证据", () => {
  for (const run of [review, hello]) {
    it(run.id + " 的每毫秒恰好出现一次，同时保留所有活动起始步", () => {
      const data = trace(run.id);
      const evidence = buildEvidence(data);
      const rows = [...run.requests, ...run.tools, ...run.approvals];
      let cursor = data.events[0]?.atMs;
      const observed: number[][] = [];
      const expected: number[][] = Array.from({ length: run.elapsedMs }, () => []);
      for (const row of rows) {
        for (let time = row.startMs; time < row.endMs; time++) {
          expected[time - (cursor ?? 0)]?.push(row.step);
        }
      }
      for (const interval of evidence.intervals) {
        expect(interval.startMs).toBe(cursor);
        expect(interval.endMs).toBeGreaterThan(interval.startMs);
        for (let time = interval.startMs; time < interval.endMs; time++) observed.push(interval.steps);
        cursor = interval.endMs;
      }
      expect(cursor).toBe(data.events.at(-1)?.atMs);
      expect(JSON.stringify(observed)).toBe(JSON.stringify(expected.map(row => row.sort((a,b) => a - b))));
      expect(evidence.source).toEqual({ id: run.id, tag: run.tag });
      expect(evidence.timing.elapsedMs).toBe(run.elapsedMs);
      expect(JSON.stringify(evidence)).not.toMatch(/"(?:content|arguments|text|digest|approvalId|callId|summary|proposalId|input)":/u);
    });
  }
  it("多算的时间与同时有多段活动的时间是两个量", () => {
    const data = buildEvidence(trace(review.id));
    expect(data.timing).toEqual({ elapsedMs: 41077, sumMs: 63134, coveredMs: 41018, uncoveredMs: 59,
      overlapMs: 15954, extraMs: 22116, byDepthMs: [59, 25064, 9792, 6162] });
    expect(data.intervals).toContainEqual({ startMs: 5276, endMs: 6356, steps: [16, 21, 22] });
    expect(data.intervals).toContainEqual({ startMs: 18893, endMs: 22312, steps: [76, 77] });
    expect(data.repeats).toEqual([[12,82],[14,92],[60,96]]);
    expect(data.jump).toEqual({ from: 10, to: 58, tokens: 1671 });
  });
  it("短录制没有三重重叠，保留首尾空档", () => {
    const data = buildEvidence(trace(hello.id));
    expect(data.timing).toEqual({ elapsedMs: 10327, sumMs: 10352, coveredMs: 10308, uncoveredMs: 19,
      overlapMs: 44, extraMs: 44, byDepthMs: [19, 10264, 44] });
    expect(data.intervals[0]).toEqual({ startMs: 9, endMs: 15, steps: [] });
    expect(data.repeats).toEqual([]);
  });
  it("审批绑定真正的发起事件，记忆绑定提议而非外层工具", () => {
    const data = buildEvidence(trace(review.id));
    expect(data.approvals).toEqual([
      { step: 70, kind: "plan", target: 69 }, { step: 77, kind: "tool", target: 76 },
      { step: 87, kind: "tool", target: 86 }, { step: 102, kind: "memory", target: 101 },
    ]);
    const broken = trace(review.id);
    const event = broken.events.find(e => e.seq === 102);
    if (event?.type !== "approval.requested") throw new Error("缺少记忆审批");
    event.payload.approval.callId = "absent";
    expect(() => buildEvidence(broken)).toThrow(/审批对象/u);
  });
});

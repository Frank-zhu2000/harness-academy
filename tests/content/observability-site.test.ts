import { hash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseTrace } from "@harness/contracts";
import { expect, it } from "vitest";
import { buildLab } from "../../scripts/observability-evidence.ts";
import { lab } from "../../apps/web/lib/observability-sample.js";

function source() {
  return parseTrace(JSON.parse(readFileSync("apps/web/public/academy/traces/repo-review-live.json", "utf8")));
}

it("实验室数据与第六课的真实文档修复回放一致，所有展示步号都有事件", () => {
  const trace = source();
  expect(lab).toEqual(buildLab(trace));
  expect(lab.source).toEqual({ id: "repo-review-live", tag: "course-v1-06" });
  expect(lab.firstMs).toBe(12);
  expect(lab.timing.byDepthMs).toEqual([59, 25064, 9792, 6162]);
  expect(lab.tracks.map(track => track.spans.length)).toEqual([13, 3, 3, 24, 4]);
  for (const row of lab.tracks.flatMap(track => track.spans)) {
    expect(trace.events[row.step - 1]?.atMs).toBe(row.startMs);
    expect(trace.events[row.finish - 1]?.atMs).toBe(row.endMs);
  }
  expect(lab.pairs.map(pair => [pair.before, pair.after])).toEqual([[12, 82], [14, 92], [60, 96]]);
  expect(lab.pairs.map(pair => [pair.resultBefore, pair.resultAfter])).toEqual([[13, 83], [15, 93], [61, 97]]);
  expect(lab.context.previous.step).toBe(10);
  expect(lab.context.interleaved.step).toBe(50);
  expect(lab.context.current.step).toBe(58);
  expect(lab.context.current.toolSteps).toEqual([4, 8, 12, 14, 16]);
  expect(lab.bands.reduce((total, event) => total + (event.endMs - event.startMs) * event.depth, 0)).toBe(lab.timing.sumMs);
  expect(lab.bands.reduce((total, event) => total + event.endMs - event.startMs, 0)).toBe(lab.timing.coveredMs);
  expect(lab.approval.step).toBe(77);
  expect(lab.write.step).toBe(76);
  expect(lab.delegate.finish).toBe(57);
  expect(JSON.stringify(lab)).not.toMatch(/"(?:content|arguments|digest|text|idempotencyKey|callId|proposalId|key|snapshotId)":/u);
});

it("文档写后读回与两条链接复查都要有返回证据", () => {
  expect(lab.pairs.map(pair => [pair.title, pair.writes])).toEqual([
    ["README.md", [76]], ["docs/guide.md", [86]], ["check_links", [76, 86]],
  ]);
  expect(lab.pairs.map(pair => [pair.beforeCount, pair.afterCount])).toEqual([[null, null], [null, null], [0, 2]]);
  const trace = source();
  const after = trace.events.find(e => e.seq === 97);
  if (after?.type !== "tool.finished") throw new Error("缺少复查结果");
  after.payload.content = "[]";
  expect(() => buildLab(trace)).toThrow(/链接/u);
  const before = source();
  const changed = before.events.find(e => e.seq === 83);
  if (changed?.type !== "tool.finished") throw new Error("缺少读回");
  changed.payload.content = "与批准的正文不同";
  expect(() => buildLab(before)).toThrow(/读回/u);
});

it("样本与讲解错位时停止生成，不能把未知上报量写成零", () => {
  const trace = source();
  expect(() => buildLab({ ...trace, id: "other" })).toThrow(/文档修复/u);
  const event = trace.events.find(e => e.seq === 59);
  if (event?.type !== "model.responded") throw new Error("缺少请求响应");
  event.payload.usage.source = "estimated";
  expect(() => buildLab(trace)).toThrow(/请求/u);
});

it("评测页可达，网页只引用本地固定证据", () => {
  expect(readFileSync("apps/web/app/evaluation/page.tsx", "utf8")).toContain('href="/observability/"');
  expect(readFileSync("scripts/check-content.ts", "utf8")).toContain('"observability"');
  expect(readFileSync("tests/e2e/site-routes.ts", "utf8")).toContain('"observability/"');
  for (const path of ["app/observability/page.tsx", "components/ObservationLab.tsx", "lib/observability-sample.ts"]) {
    expect(readFileSync("apps/web/" + path, "utf8")).not.toMatch(/exercises\/|@harness\/runtime|from "node:|fetch\(|localStorage|sessionStorage/u);
  }
});

it.each([
  ["Starter", "1a6b53ff2e037d24f3fb8b204c7d8acc3e58a6e11fdb52a2328f49fed530c317"],
  ["Reference", "7c3b8fb23e2eec841d36ddf4545a46db2ac957636e1d7d096dc0a223035df94c"],
])("运行分析 %s 与本地验收包、教材逐文件一致", (kind, digest) => {
  const ref = kind === "Reference";
  const bytes = readFileSync("apps/web/public/downloads/Harness-Observability-" + kind + ".zip");
  expect(hash("sha256", bytes)).toBe(digest);
  const files = ["README.md", "package.json", "observe.ts", "cli.ts", "checks.ts", "types.ts", "samples.ts", "analyze.ts"];
  if (ref) files.push("NOTES.md");
  let offset = 0;
  for (const file of files) {
    expect(bytes.readUInt32LE(offset)).toBe(0x04034b50);
    expect(bytes.readUInt16LE(offset + 8)).toBe(0);
    const end = offset + 30 + bytes.readUInt16LE(offset + 26);
    expect(bytes.toString("utf8", offset + 30, end)).toBe("Harness-Observability/" + file);
    const start = end + bytes.readUInt16LE(offset + 28);
    offset = start + bytes.readUInt32LE(offset + 18);
    const name = ref && file === "analyze.ts" ? "reference.ts" : file;
    expect(bytes.toString("utf8", start, offset)).toBe(readFileSync("exercises/observability/" + name, "utf8").replaceAll("\r\n", "\n"));
  }
  expect(bytes.readUInt32LE(offset)).toBe(0x02014b50);
});

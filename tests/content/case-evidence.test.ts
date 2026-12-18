import { expect, it } from "vitest";
import { loadCaseIntroductions } from "../../apps/web/lib/content.js";
import { caseEvidence } from "../../apps/web/lib/case-evidence.js";

it("六条案例路径保留真实读回、未执行的写入和独立记忆审批", async () => {
  const [hello, repo] = await Promise.all((await loadCaseIntroductions()).map(caseEvidence));
  expect(hello?.map(b => b.focus)).toEqual([27, 23, 29]);
  expect(repo?.map(b => b.focus)).toEqual([61, 47, 97]);
  expect(repo?.[0]?.points[0]?.seq).toBe(24);
  expect(repo?.[1]?.points.some(p => p.kind === "memory")).toBe(false);
  expect(repo?.[2]?.points.at(-1)).toMatchObject({ seq: 104, kind: "memory" });
  expect(repo?.[2]?.points[0]?.links.map(r => r.step)).toEqual([39, 49, 37, 43]);
  expect(hello?.[2]?.points.at(-1)?.text).toContain("export function greet");
});

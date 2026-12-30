import { readFileSync, writeFileSync } from "node:fs";
import { parseTrace } from "@harness/contracts";
import { extract } from "./observability-data.ts";

function sample(id: string) {
  const trace = parseTrace(JSON.parse(readFileSync("apps/web/public/academy/traces/" + id + ".json", "utf8")));
  if (trace.id !== id) throw new Error("录制编号与文件不一致");
  const { requests, tools, approvals, ...base } = extract(trace);
  const rows = (items: readonly unknown[]) => items.map(row => "    " + JSON.stringify(row) + ",").join("\n");
  return ["{", "  ..." + JSON.stringify(base) + ",", "  requests: [", rows(requests),
    "  ],", "  tools: [", rows(tools), "  ],", "  approvals: [", rows(approvals), "  ],", "};"].join("\n");
}

writeFileSync("exercises/observability/samples.ts", [
  "// 由 node --import tsx scripts/export-observability.ts 从课程公开回放导出。请勿手改。",
  'import type { Run } from "./types.ts";', "",
  'export const review: Run = ' + sample("repo-review-live"), "",
  'export const hello: Run = ' + sample("hello-workspace-live"), "",
].join("\n"));

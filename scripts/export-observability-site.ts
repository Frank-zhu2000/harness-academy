import { readFileSync, writeFileSync } from "node:fs";
import { parseTrace } from "@harness/contracts";
import { buildLab } from "./observability-evidence.ts";

const trace = parseTrace(JSON.parse(readFileSync("apps/web/public/academy/traces/repo-review-live.json", "utf8")));
const lab = buildLab(trace);
writeFileSync("apps/web/lib/observability-sample.ts", [
  "// 由 node --import tsx scripts/export-observability-site.ts 从第六课公开录制生成。",
  "export const lab = {",
  ...Object.entries(lab).map(([key, data]) => "  " + key + ": " + JSON.stringify(data) + ","),
  "};", "",
].join("\n"));

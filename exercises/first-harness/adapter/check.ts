import { readAll } from "../harness.ts";
import { bridge } from "./bridge.ts";
import { checks, score } from "./checks.ts";

if (process.argv.length !== 2) {
  process.stderr.write("用法　node adapter/check.ts（仅离线检查）\n");
  process.exitCode = 2;
} else {
  const report = await checks(bridge, readAll);
  process.stdout.write(score(report) + "\n");
  process.exitCode = report.hint ? 1 : 0;
}

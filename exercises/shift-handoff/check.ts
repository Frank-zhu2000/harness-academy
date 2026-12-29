import { assess } from "./acceptance.ts";
import { runShift } from "./harness.ts";

if (process.argv.length !== 2) {
  process.stderr.write("用法 node check.ts\n");
  process.exitCode = 2;
} else {
  const results = assess(runShift);
  const passed = results.filter(item => !item.error).length;
  const first = results.find(item => item.error);
  if (first) {
    process.stdout.write("先查「" + first.name + "」\n" + first.error + "\n");
    process.exitCode = 1;
  }
  process.stdout.write("通过 " + passed + " / " + results.length + " 项\n");
}

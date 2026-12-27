// 分题的检查都引用同一份 harness.ts。首个失败保留原提示，不继续执行后面的题。
const parts: [string, () => Promise<unknown>][] = [
  ["01", () => import("./01/check.ts")],
  ["02", () => import("./02/check.ts")],
  ["03", () => import("./03/check.ts")],
];
if (process.argv.length > 2) {
  process.stderr.write("用法 node check.ts。单题可用 node 01/check.ts、node 02/check.ts 或 node 03/check.ts。\n");
  process.exitCode = 2;
} else {
  for (const [id, check] of parts) {
    process.stdout.write("\n挑战 " + id + "　题目和提示见 " + id + "/README.md，命令在 " + id + " 目录运行。\n");
    await check();
    if (process.exitCode) break;
  }
  if (!process.exitCode) process.stdout.write("\n通过 23 / 23 项。三个挑战共用的 harness.ts 已完成。\n");
}

export {};

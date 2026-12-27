import { EvidenceError, modes, scene, verifyScene } from "./workbench.ts";

const [mode = "save", ...extra] = process.argv.slice(2);
if (!modes.includes(mode) || extra.length) {
  process.stderr.write("用法 node demo.ts [" + modes.join("|") + "]，默认 save。\n");
  process.exitCode = 2;
} else {
  try {
    const observed = scene(mode);
    process.stdout.write(observed.trace.join("\n") + "\n");
    verifyScene(mode, observed);
    process.stdout.write("记录符合预期。请用模型入口的请求解释本次结果。\n");
  } catch (e) {
    const detail = e instanceof Error ? e.message : "调用未完成";
    process.stdout.write((e instanceof EvidenceError ? "复查　" : "程序异常　") + detail + "\n运行 node check.ts 定位。\n");
    process.exitCode = 1;
  }
}

import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, it } from "vitest";
import { createLesson03Model, createRuntime, HELLO_WORKSPACE_INPUT } from "@harness/runtime";

it("写入后内容被改变时，实际读回核对失败，不能报告任务完成", async () => {
  const root = await mkdtemp(path.resolve(".verification/hello-verify-"));
  const workspace = path.join(root, "workspace");
  const stateDir = path.join(root, "state");
  await Promise.all([mkdir(workspace), mkdir(stateDir)]);
  await copyFile("examples/hello-workspace/request.md", path.join(workspace, "request.md"));
  process.stdout.write(`读回核对测试目录保留：${root}\n`);
  const scripted = createLesson03Model();
  const runtime = createRuntime({ workspace, stateDir, lessonId: "lesson-03", model: {
    async complete(request, signal) {
      const last = request.messages.at(-1);
      if (last?.toolCallId === "write-hello") await writeFile(path.join(workspace, "hello.ts"), "意外变化的文件文本");
      return scripted.complete(request, signal);
    },
  }, approval: { decide: () => Promise.resolve({ decision: "allow", reason: "只用于测试的明确允许" }) } });
  const result = await runtime.run(HELLO_WORKSPACE_INPUT, "plan");
  expect(result.status).toBe("failed");
  expect(result.content).toContain("读回内容");
  expect(result.content).toContain("不能报告");
  expect(await readFile(path.join(workspace, "hello.ts"), "utf8")).toBe("意外变化的文件文本");
});

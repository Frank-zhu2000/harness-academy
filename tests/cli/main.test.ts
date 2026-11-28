import { mkdtemp, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { main } from "../../apps/cli/src/main.js";

let output: string;
beforeEach(() => {
  output = "";
  vi.spyOn(process.stdout, "write").mockImplementation(chunk => { output += String(chunk); return true; });
  vi.spyOn(process.stderr, "write").mockImplementation(chunk => { output += String(chunk); return true; });
});
afterEach(() => { vi.restoreAllMocks(); });

async function fixture(): Promise<string> {
  const workspace = await mkdtemp(path.resolve(".verification/cli-workspace-"));
  await writeFile(path.join(workspace, "request.md"), "CLI 测试专用需求");
  return workspace;
}

it("缺少或错误参数返回中文帮助，live 配置缺失前不访问网络", async () => {
  for (const argv of [[], ["run"], ["run", "--lesson", "lesson-01"], ["run", "--workspace", ".", "--lesson", "lesson-09"], ["run", "--workspace", ".", "--lesson", "lesson-01", "--unknown", "x"]]) {
    expect(await main(argv)).toBe(2);
  }
  expect(output).toContain("用法");
  vi.stubEnv("MODEL_BASE_URL", "");
  vi.stubEnv("MODEL_ID", "");
  vi.stubEnv("MODEL_API_KEY", "");
  try {
    expect(await main(["run", "--lesson", "lesson-01", "--workspace", await fixture(), "--model", "live"])).toBe(2);
    expect(output).toContain("MODEL_CONFIG_REQUIRED");
  } finally { vi.unstubAllEnvs(); }
});

it("默认确定性模式真实读取指定文件，显示路径、结果和完成状态", async () => {
  expect(await main(["run", "--lesson", "lesson-01", "--workspace", await fixture()])).toBe(0);
  expect(output).toContain("确定性演示");
  expect(output).toContain("request.md");
  expect(output).toContain("CLI 测试专用需求");
  expect(output).toContain("completed");
});

it("第二课确定性模式先列目录再读取文件，仍然保持只读", async () => {
  expect(await main(["run", "--lesson", "lesson-02", "--workspace", await fixture()])).toBe(0);
  expect(output).toContain("list_dir");
  expect(output).toContain("read_file");
  expect(output).toContain("CLI 测试专用需求");
  expect(output).toContain("completed");
});

it("工具失败不能用脚本的固定结尾冒充已完成", async () => {
  const workspace = await mkdtemp(path.resolve(".verification/cli-empty-"));
  expect(await main(["run", "--lesson", "lesson-01", "--workspace", workspace])).toBe(1);
  expect(output).toContain("FILE_NOT_FOUND");
  expect(output).not.toContain("任务完成");
});

it("私有录制拒绝仓库、工作区和别名路径；外部文件独占创建", async () => {
  const workspace = await fixture();
  const outside = await mkdtemp(path.join(os.tmpdir(), "harness-private-test-"));
  const args = ["run", "--lesson", "lesson-01", "--workspace", workspace];
  expect(await main([...args, "--record", path.resolve(".verification/forbidden.json")])).toBe(2);
  expect(await main([...args, "--record", path.join(workspace, "record.json")])).toBe(2);
  const alias = path.join(outside, "repository-alias");
  await symlink(path.resolve(".verification"), alias, process.platform === "win32" ? "junction" : "dir");
  expect(await main([...args, "--record", path.join(alias, "forbidden.json")])).toBe(2);
  const recordPath = path.join(outside, "run.json");
  expect(await main([...args, "--record", recordPath])).toBe(0);
  const first = await readFile(recordPath, "utf8");
  expect(first).toContain("CLI 测试专用需求");
  const parsed: unknown = JSON.parse(first);
  expect(parsed).toMatchObject({ schemaVersion: "raw-1", lessonId: "lesson-01", caseId: null, capture: { mode: "scripted" } });
  expect(first).not.toContain("MODEL_API_KEY");
  expect(await main([...args, "--record", recordPath])).toBe(2);
  expect(await readFile(recordPath, "utf8")).toBe(first);
  const target = await realpath(recordPath);
  expect(target).toContain("run.json");
});

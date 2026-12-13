import { createHash } from "node:crypto";
import { access, mkdir, mkdtemp, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { main } from "../../apps/cli/src/main.js";
import { collectSourceAnchors } from "../../scripts/export-course.js";
import { exportRecordingCandidate, CONTEXT_WORKSPACE_NOTES, SKILLS_WORKSPACE_README, REPO_REVIEW_FILES } from "@harness/runtime";

let output: string;
beforeEach(() => {
  output = "";
  vi.spyOn(process.stdout, "write").mockImplementation(chunk => { output += String(chunk); return true; });
  vi.spyOn(process.stderr, "write").mockImplementation(chunk => { output += String(chunk); return true; });
});
afterEach(() => { vi.restoreAllMocks(); });

it("repo-review CLI 支持独立持久状态目录，修复后实际检查并保存已确认记忆", async () => {
  const workspace = await mkdtemp(path.resolve(".verification/review-cli-"));
  await mkdir(path.join(workspace, "docs"));
  for (const [file, text] of Object.entries(REPO_REVIEW_FILES)) await writeFile(path.join(workspace, file), text);
  const state = await mkdtemp(path.join(os.tmpdir(), "academy-memory-test-"));
  expect(await main(["run", "--case", "repo-review", "--workspace", workspace, "--state-dir", state, "--demo-approval", "allow"])).toBe(0);
  expect(output).toContain("子任务"); expect(output).toContain("accepted");
  expect(await readFile(path.join(state, "memory.json"), "utf8")).toContain("文档链接");
});

it("第五课默认离线只读，展示技能来源与宿主钩子拒绝", async () => {
  const workspace = await mkdtemp(path.resolve(".verification/skills-cli-"));
  await writeFile(path.join(workspace, "README.md"), SKILLS_WORKSPACE_README);
  expect(await main(["run", "--lesson", "lesson-05", "--workspace", workspace])).toBe(0);
  expect(output).toContain("技能载入：document-review");
  expect(output).toContain("钩子：before-1 deny");
  expect(output).toContain("HOOK_DENIED");
  expect(output).toContain("未写入");
  expect(await readFile(path.join(workspace, "README.md"), "utf8")).toBe(SKILLS_WORKSPACE_README);
});

it("第四课离线执行上下文清理与摘要，并显示独立摘要请求", async () => {
  const workspace = await mkdtemp(path.resolve(".verification/context-cli-"));
  for (const [file, content] of Object.entries(CONTEXT_WORKSPACE_NOTES)) await writeFile(path.join(workspace, file), content);
  expect(await main(["run", "--lesson", "lesson-04", "--workspace", workspace])).toBe(0);
  expect(output).toContain("上下文变化：clear");
  expect(output).toContain("上下文变化：summarize");
  expect(output).toContain("模型请求：summary");
  expect(output).toContain("状态：completed");
});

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

async function helloFixture(): Promise<string> {
  const workspace = await mkdtemp(path.resolve(".verification/hello-cli-"));
  await writeFile(path.join(workspace, "request.md"), await readFile("examples/hello-workspace/request.md"));
  return workspace;
}

it("hello 案例显式演示批准后写入并读回，只声明文件内容符合要求", async () => {
  const workspace = await helloFixture();
  expect(await main(["run", "--case", "hello-workspace", "--workspace", workspace, "--model", "scripted", "--demo-approval", "allow"])).toBe(0);
  expect(await readFile(path.join(workspace, "hello.ts"), "utf8")).toBe([
    "export function greet(name: string): string {",
    '  const displayName = name.trim() || "朋友";',
    "  return `你好，${displayName}！`;",
    "}", "",
  ].join("\n"));
  expect(output).toContain("演示审批");
  expect(output).toContain("读回");
  expect(output).toContain("文件内容符合要求");
  expect(output).toContain("未执行");
});

it("hello 案例的写入拒绝分支不创建文件，不能报告 completed", async () => {
  const workspace = await helloFixture();
  expect(await main(["run", "--case", "hello-workspace", "--workspace", workspace, "--demo-approval", "deny"])).toBe(1);
  await expect(access(path.join(workspace, "hello.ts"))).rejects.toThrow();
  expect(output).toContain("APPROVAL_DENIED");
  expect(output).not.toContain("状态：completed");
});

it("附带需求改变后固定脚本拒绝写入，不能假定仍符合要求", async () => {
  const workspace = await helloFixture();
  const request = await readFile(path.join(workspace, "request.md"), "utf8");
  await writeFile(path.join(workspace, "request.md"), `${request}\n新增要求：问候语必须为英文。\n`);
  expect(await main(["run", "--case", "hello-workspace", "--workspace", workspace, "--demo-approval", "allow"])).toBe(1);
  await expect(access(path.join(workspace, "hello.ts"))).rejects.toThrow();
  expect(output).toContain("不匹配");
});

it("live 模式禁止复用演示审批，课程与案例选择互斥", async () => {
  const workspace = await helloFixture();
  expect(await main(["run", "--case", "hello-workspace", "--workspace", workspace, "--model", "live", "--demo-approval", "allow"])).toBe(2);
  expect(await main(["run", "--case", "hello-workspace", "--lesson", "lesson-03", "--workspace", workspace])).toBe(2);
  await expect(access(path.join(workspace, "hello.ts"))).rejects.toThrow();
});

it("非交互终端默认拒绝且不读取 stdin", async () => {
  const workspace = await helloFixture();
  const input = new PassThrough();
  const terminalOutput = new PassThrough();
  expect(await main(["run", "--lesson", "lesson-03", "--workspace", workspace], { input, output: terminalOutput })).toBe(1);
  expect(input.listenerCount("data")).toBe(0);
  await expect(access(path.join(workspace, "hello.ts"))).rejects.toThrow();
});

it("交互终端每次显示完整审批，两次 yes 后才写入", async () => {
  const workspace = await helloFixture();
  const input = Object.assign(new PassThrough(), { isTTY: true });
  const terminalOutput = new PassThrough();
  let prompts = 0;
  let displayed = "";
  terminalOutput.on("data", (chunk: Buffer) => {
    displayed += chunk.toString();
    if (chunk.toString().includes("输入 yes")) { prompts += 1; queueMicrotask(() => { input.write("yes\n"); }); }
  });
  expect(await main(["run", "--lesson", "lesson-03", "--workspace", workspace], { input, output: terminalOutput })).toBe(0);
  expect(prompts).toBe(2);
  expect(displayed).toContain("完整计划");
  expect(displayed).toContain("完整写入内容");
  expect(await readFile(path.join(workspace, "hello.ts"), "utf8")).toContain("export function greet");
});

it("交互终端输入结束也按拒绝处理，不一直等待或生成文件", async () => {
  const workspace = await helloFixture();
  const input = Object.assign(new PassThrough(), { isTTY: true });
  const terminalOutput = new PassThrough();
  terminalOutput.on("data", (chunk: Buffer) => {
    if (chunk.toString().includes("输入 yes")) queueMicrotask(() => { input.end(); });
  });
  expect(await main(["run", "--lesson", "lesson-03", "--workspace", workspace], { input, output: terminalOutput })).toBe(1);
  await expect(access(path.join(workspace, "hello.ts"))).rejects.toThrow();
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

it("当前 CLI 的私有录制可生成脱敏草稿，保留实际的工具调用和源码锚点", async () => {
  const workspace = await fixture();
  const privateDir = await mkdtemp(path.join(os.tmpdir(), "academy-cli-record-"));
  const rawPath = path.join(privateDir, "raw.json");
  const file = "packages/core/src/loop.ts";
  const text = await readFile(file, "utf8");
  expect(await main(["run", "--lesson", "lesson-01", "--model", "scripted", "--workspace", workspace, "--record", rawPath])).toBe(0);
  const bytes = await readFile(rawPath);
  expect(bytes.toString("utf8")).toContain("CLI 测试专用需求");
  const candidate = await exportRecordingCandidate(rawPath, {
    workspace, sensitiveValues: ["CLI 测试专用需求"],
    metadata: {
      id: "test-cli", title: "当前 CLI 测试", lessonId: "lesson-01", caseId: null, mode: "scripted",
      rawSha256: createHash("sha256").update(bytes).digest("hex"),
      source: { kind: "draft", files: [{ path: file, sha256: createHash("sha256").update(text).digest("hex") }] },
      anchors: collectSourceAnchors([{ path: file, text }]),
    },
  });
  expect(candidate.source.kind).toBe("draft");
  expect(candidate.capture).toMatchObject({ mode: "scripted", sanitized: true });
  expect(candidate.events.find(e => e.type === "tool.requested")).toMatchObject({
    anchorId: "tool-execute", payload: { call: { id: "read-request" } },
  });
  const result = candidate.events.find(event => event.type === "tool.finished");
  expect(result?.payload.callId).toBe("read-request");
  expect(result?.payload.content).toContain("[已脱敏]");
  expect(JSON.stringify(candidate)).not.toContain("CLI 测试专用需求");
  expect(await readFile(rawPath)).toEqual(bytes);
});

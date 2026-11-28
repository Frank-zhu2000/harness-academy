import { mkdir, mkdtemp, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createFileTools, resolveWorkspacePath } from "@harness/runtime";
import type { RunScope, ToolExecutor } from "@harness/core";

let root: string;
let outside: string;
let tools: ToolExecutor;
const scope: RunScope = { agentId: "main", parentAgentId: null, depth: 0, mode: "readonly", budget: { remaining: 40 } };
const signal = new AbortController().signal;

beforeAll(async () => {
  const fixture = await mkdtemp(path.resolve(".verification/workspace-"));
  root = path.join(fixture, "workspace");
  outside = path.join(fixture, "outside");
  await mkdir(root);
  await mkdir(outside);
  await mkdir(path.join(root, "nested"));
  await writeFile(path.join(root, "request.md"), "这是演示需求", "utf8");
  await writeFile(path.join(root, "long.md"), "你".repeat(7000), "utf8");
  await writeFile(path.join(root, "huge.md"), "x".repeat(256 * 1024 + 1));
  await writeFile(path.join(outside, "private.md"), "不应读到的测试文本");
  await symlink(outside, path.join(root, "escape"), process.platform === "win32" ? "junction" : "dir");
  await symlink(path.join(root, "nested"), path.join(root, "inside"), process.platform === "win32" ? "junction" : "dir");
});

describe("真实路径边界", () => {
  it("返回已验证的真实路径，允许工作区内的链接", async () => {
    expect(await resolveWorkspacePath(root, "request.md", "read")).toBe(await realpath(path.join(root, "request.md")));
    expect(await resolveWorkspacePath(root, "inside", "read")).toBe(await realpath(path.join(root, "nested")));
  });
  it.each(["../outside/private.md", "nested/../../outside/private.md", "C:\\private.txt", "/etc/passwd", "\\\\server\\share", "request.md:stream", "", "request.md\0", "nested/../request.md"])("拒绝非法输入 %s", async relative => {
    await expect(resolveWorkspacePath(root, relative, "read")).rejects.toThrow(/INVALID_PATH/);
  });
  it("拒绝目录链接越界，包括尚未存在的写入目标及多级父目录", async () => {
    await expect(resolveWorkspacePath(root, "escape/private.md", "read")).rejects.toThrow(/PATH_OUTSIDE_WORKSPACE/);
    await expect(resolveWorkspacePath(root, "escape/new/deep/file.md", "write")).rejects.toThrow(/PATH_OUTSIDE_WORKSPACE/);
  });
  it("写路径检查尚未存在的多级父目录，但不会创建它们", async () => {
    const target = await resolveWorkspacePath(root, "nested/new/deep/file.md", "write");
    expect(target).toBe(path.join(await realpath(root), "nested/new/deep/file.md"));
    await expect(readFile(target)).rejects.toMatchObject({ code: "ENOENT" });
  });
  it("不存在的读取目标返回固定错误，不暴露宿主绝对路径", async () => {
    await expect(resolveWorkspacePath(root, "missing.md", "read")).rejects.toThrow(/^FILE_NOT_FOUND$/);
  });
});

describe("第一课只有 read_file", () => {
  beforeAll(() => { tools = createFileTools(root); });
  it("定义与结果配对，真实读取文件", async () => {
    expect(tools.definitions().map(tool => tool.name)).toEqual(["read_file"]);
    expect(await tools.execute({ id: "c1", name: "read_file", arguments: { path: "request.md" } }, scope, signal)).toEqual({ callId: "c1", content: "这是演示需求", isError: false, denied: false });
  });
  it("拒绝未知工具和错误参数并保留调用关联", async () => {
    const unknown = await tools.execute({ id: "c2", name: "write_file", arguments: { path: "new.txt", content: "写入" } }, scope, signal);
    expect(unknown).toMatchObject({ callId: "c2", isError: true });
    expect(unknown.content).toContain("UNKNOWN_TOOL");
    const invalid = await tools.execute({ id: "c3", name: "read_file", arguments: { path: 3 } }, scope, signal);
    expect(invalid).toMatchObject({ callId: "c3", isError: true });
    expect(invalid.content).toContain("INVALID_ARGUMENTS");
    expect(await tools.execute({ id: "c4", name: "read_file", arguments: { path: "request.md", extra: "多余" } }, scope, signal)).toMatchObject({ isError: true });
  });
  it("拒绝越界、非普通文件及大于 256 KiB 的文件", async () => {
    for (const [filename, code] of [["escape/private.md", "PATH_OUTSIDE_WORKSPACE"], ["nested", "NOT_A_FILE"], ["huge.md", "FILE_TOO_LARGE"]]) {
      const result = await tools.execute({ id: "check", name: "read_file", arguments: { path: filename ?? "" } }, scope, signal);
      expect(result.isError).toBe(true);
      expect(result.content).toContain(code);
    }
  });
  it("将输出限制在 16 KiB，明确显示截断，不损坏末尾中文", async () => {
    const result = await tools.execute({ id: "long", name: "read_file", arguments: { path: "long.md" } }, scope, signal);
    expect(result.isError).toBe(false);
    expect(Buffer.byteLength(result.content)).toBeLessThanOrEqual(16 * 1024);
    expect(result.content).toContain("输出已截断");
    expect(result.content).not.toContain("�");
  });
  it("预先取消时不读取", async () => {
    const result = await tools.execute({ id: "cancel", name: "read_file", arguments: { path: "request.md" } }, scope, AbortSignal.abort());
    expect(result.isError).toBe(true);
    expect(result.content).toContain("CANCELLED");
  });
});

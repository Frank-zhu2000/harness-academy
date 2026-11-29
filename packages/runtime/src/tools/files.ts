import { mkdir, open, readdir } from "node:fs/promises";
import path from "node:path";
import { JsonObjectSchema } from "@harness/contracts";
import type { JsonValue } from "@harness/contracts";
import type { RunScope, ToolExecutor } from "@harness/core";
import { resolveWorkspacePath } from "../policy/workspace.js";
import { createRegistryExecutor, createToolRegistry, ToolInputError, type RuntimeTool } from "./registry.js";

const MAX_FILE_BYTES = 256 * 1024;

const readFileDefinition = {
  name: "read_file", description: "读取工作区内的 UTF-8 普通文件；上限 256 KiB，输出最多 16 KiB。",
  inputSchema: JsonObjectSchema.parse({ type: "object", properties: { path: { type: "string", description: "工作区内的相对文件路径" } }, required: ["path"], additionalProperties: false }),
};
const listDirDefinition = {
  name: "list_dir", description: "列出工作区内目录的直接条目；不递归、不运行程序。",
  inputSchema: JsonObjectSchema.parse({ type: "object", properties: { path: { type: "string", description: "工作区内的相对目录路径" } }, required: ["path"], additionalProperties: false }),
};
const writeFileDefinition = {
  name: "write_file", description: "经单次审批写入工作区内的 UTF-8 普通文件；内容上限 256 KiB，不执行文件。",
  inputSchema: JsonObjectSchema.parse({ type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"], additionalProperties: false }),
};

function parseWrite(input: unknown): Record<string, JsonValue> {
  const parsed = JsonObjectSchema.safeParse(input);
  if (!parsed.success || Object.keys(parsed.data).length !== 2 || typeof parsed.data.path !== "string" || !parsed.data.path || typeof parsed.data.content !== "string") {
    throw new ToolInputError("需要且仅需要字符串 path 与 content");
  }
  if (Buffer.byteLength(parsed.data.content, "utf8") > MAX_FILE_BYTES) throw new Error("FILE_TOO_LARGE");
  return parsed.data;
}

function parsePath(input: unknown): Record<string, JsonValue> {
  const parsed = JsonObjectSchema.safeParse(input);
  if (!parsed.success || Object.keys(parsed.data).length !== 1 || typeof parsed.data.path !== "string" || !parsed.data.path) {
    throw new ToolInputError("需要且仅需要非空字符串参数 path");
  }
  return parsed.data;
}

function pathValue(args: Record<string, JsonValue>): string {
  const value = args.path;
  if (typeof value !== "string") throw new ToolInputError("需要字符串参数 path");
  return value;
}

async function readFile(args: Record<string, JsonValue>, _scope: RunScope, signal: AbortSignal, workspace: string): Promise<string> {
  const filename = await resolveWorkspacePath(workspace, pathValue(args), "read");
  // @anchor read-file：验证文件类型与大小后再读取
  const file = await open(filename, "r");
  try {
    const info = await file.stat();
    if (!info.isFile()) throw new Error("NOT_A_FILE");
    if (info.size > MAX_FILE_BYTES) throw new Error("FILE_TOO_LARGE");
    if (signal.aborted) throw new Error("CANCELLED");
    const buffer = Buffer.alloc(MAX_FILE_BYTES + 1);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    if (signal.aborted) throw new Error("CANCELLED");
    if (bytesRead > MAX_FILE_BYTES) throw new Error("FILE_TOO_LARGE");
    return buffer.subarray(0, bytesRead).toString("utf8");
  } finally {
    await file.close();
  }
}

async function listDirectory(args: Record<string, JsonValue>, _scope: RunScope, signal: AbortSignal, workspace: string): Promise<string> {
  const filename = await resolveWorkspacePath(workspace, pathValue(args), "read");
  if (signal.aborted) throw new Error("CANCELLED");
  const entries = await readdir(filename, { withFileTypes: true });
  return entries.sort((left, right) => left.name.localeCompare(right.name)).map(entry =>
    `${entry.isDirectory() ? "dir" : entry.isFile() ? "file" : "other"}\t${entry.name}`).join("\n") || "（空目录）";
}

async function writeFile(args: Record<string, JsonValue>, _scope: RunScope, signal: AbortSignal, workspace: string): Promise<string> {
  const content = args.content;
  if (typeof content !== "string" || Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) throw new Error("FILE_TOO_LARGE");
  const filename = await resolveWorkspacePath(workspace, pathValue(args), "write");
  if (signal.aborted) throw new Error("CANCELLED");
  await mkdir(path.dirname(filename), { recursive: true });
  if (await resolveWorkspacePath(workspace, pathValue(args), "write") !== filename) throw new Error("PATH_OUTSIDE_WORKSPACE");
  if (signal.aborted) throw new Error("CANCELLED");
  // @anchor write-file：批准之后再次校验真实路径，再写入文本，不执行程序
  const file = await open(filename, "r+").catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return open(filename, "wx+");
    throw error;
  });
  try {
    if (!(await file.stat()).isFile()) throw new Error("NOT_A_FILE");
    if (signal.aborted) throw new Error("CANCELLED");
    await file.truncate(0);
    await file.writeFile(content, "utf8");
    return `已写入 ${pathValue(args)}（${Buffer.byteLength(content, "utf8")} 字节），未执行文件。`;
  } finally { await file.close(); }
}

export function createFileRuntimeTools(workspace: string, includeListDir = false, includeWrite = false): RuntimeTool[] {
  const tools: RuntimeTool[] = [{
    definition: readFileDefinition,
    effect: "read",
    parse: parsePath,
    run: (args, scope, signal) => readFile(args, scope, signal, workspace),
  }];
  if (includeListDir) tools.push({
    definition: listDirDefinition,
    effect: "read",
    parse: parsePath,
    run: (args, scope, signal) => listDirectory(args, scope, signal, workspace),
  });
  if (includeWrite) tools.push({ definition: writeFileDefinition, effect: "write", parse: parseWrite,
    run: (args, scope, signal) => writeFile(args, scope, signal, workspace) });
  return tools;
}

export function createFileTools(workspace: string, options: { includeListDir?: boolean } = {}): ToolExecutor {
  return createRegistryExecutor(createToolRegistry(createFileRuntimeTools(workspace, options.includeListDir ?? false)));
}

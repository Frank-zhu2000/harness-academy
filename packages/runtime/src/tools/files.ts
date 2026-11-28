import { open } from "node:fs/promises";
import { JsonObjectSchema } from "@harness/contracts";
import type { ToolExecutor } from "@harness/core";
import { resolveWorkspacePath, WorkspaceError } from "../policy/workspace.js";

const MAX_FILE_BYTES = 256 * 1024;
const MAX_OUTPUT_BYTES = 16 * 1024;
const TRUNCATION = "\n\n[输出已截断：仅展示文件开头，完整文件仍保留在工作区。]";
const definition = {
  name: "read_file", description: "读取工作区内的 UTF-8 普通文件；上限 256 KiB，输出最多 16 KiB。",
  inputSchema: JsonObjectSchema.parse({ type: "object", properties: { path: { type: "string", description: "工作区内的相对文件路径" } }, required: ["path"], additionalProperties: false }),
};

export function createFileTools(workspace: string): ToolExecutor {
  return {
    definitions: () => structuredClone([definition]),
    async execute(call, _scope, signal) {
      const result = (content: string, isError = true) => ({ callId: call.id, content, isError, denied: false });
      if (signal.aborted) return result("CANCELLED：工具调用已取消");
      if (call.name !== "read_file") return result("UNKNOWN_TOOL：本课未登记该工具");
      if (typeof call.arguments.path !== "string" || Object.keys(call.arguments).length !== 1) return result("INVALID_ARGUMENTS：需要且仅需要字符串参数 path");
      try {
        const filename = await resolveWorkspacePath(workspace, call.arguments.path, "read");
        // @anchor read-file：验证文件类型与大小后再读取
        const file = await open(filename, "r");
        try {
          const info = await file.stat();
          if (!info.isFile()) return result("NOT_A_FILE：只能读取普通文件");
          if (info.size > MAX_FILE_BYTES) return result("FILE_TOO_LARGE：文件超过 256 KiB 上限");
          signal.throwIfAborted();
          const buffer = Buffer.alloc(MAX_FILE_BYTES + 1);
          const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
          signal.throwIfAborted();
          if (bytesRead > MAX_FILE_BYTES) return result("FILE_TOO_LARGE：文件超过 256 KiB 上限");
          const bytes = buffer.subarray(0, bytesRead);
          if (bytes.length <= MAX_OUTPUT_BYTES) return result(bytes.toString("utf8"), false);
          const prefix = new TextDecoder().decode(bytes.subarray(0, MAX_OUTPUT_BYTES - Buffer.byteLength(TRUNCATION)), { stream: true });
          return result(prefix + TRUNCATION, false);
        } finally {
          await file.close();
        }
      } catch (error) {
        if (signal.aborted) return result("CANCELLED：工具调用已取消");
        if (error instanceof WorkspaceError) return result(`${error.code}：文件路径检查未通过`);
        return result("FILE_READ_ERROR：无法读取文件");
      }
    },
  };
}

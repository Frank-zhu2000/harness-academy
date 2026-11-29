import { open, stat } from "node:fs/promises";
import path from "node:path";
import { JsonObjectSchema } from "@harness/contracts";
import { MAX_TOOL_CONTENT_CHARACTERS } from "@harness/core";
import { resolveWorkspacePath } from "../policy/workspace.js";
import { MAX_TOOL_OUTPUT_BYTES, ToolInputError, type RuntimeTool } from "./registry.js";

export async function checkMarkdownLinks(workspace: string, files: readonly string[]): Promise<{ file: string; target: string; exists: boolean }[]> {
  const results: { file: string; target: string; exists: boolean }[] = [];
  if (files.length < 1 || files.length > 20) throw new ToolInputError("LINK_INPUT：每次检查 1—20 个文档");
  for (const source of files) {
    const filename = await resolveWorkspacePath(workspace, source, "read");
    const file = await open(filename, "r");
    let text: string;
    try {
      const info = await file.stat();
      if (!info.isFile() || info.size > 256 * 1024) throw new ToolInputError("LINK_INPUT：文档必须是 256 KiB 内的普通文件");
      const buffer = Buffer.alloc(256 * 1024 + 1);
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      if (bytesRead > 256 * 1024) throw new ToolInputError("LINK_INPUT：文档过大");
      text = buffer.subarray(0, bytesRead).toString("utf8");
    } finally { await file.close(); }
    const markdown = text.replace(/```[\s\S]*?```/gu, "").replace(/`[^`]*`/gu, "");
    // @anchor check-links：只解析本地相对文件链接，不访问网络
    for (const match of markdown.matchAll(/(?<!!)\[[^\]]*\]\((?:<([^>]+)>|([^\s)]+))(?:\s+[^)]*)?\)/gu)) {
      const target = match[1] ?? match[2];
      if (!target || target.startsWith("#") || target.startsWith("//") || /^[a-z][a-z0-9+.-]*:/iu.test(target)) continue;
      let decoded: string;
      try { decoded = decodeURIComponent(target.split("#")[0] ?? ""); }
      catch { throw new ToolInputError("LINK_INVALID：链接编码无效"); }
      if (!decoded) continue;
      if (/^[\\/]/u.test(decoded) || path.win32.isAbsolute(decoded)) throw new ToolInputError("LINK_INVALID：只允许工作区相对文件链接");
      const relative = path.posix.normalize(path.posix.join(path.posix.dirname(source.replaceAll("\\", "/")), decoded.replaceAll("\\", "/")));
      let exists = false;
      try { exists = (await stat(await resolveWorkspacePath(workspace, relative, "read"))).isFile(); }
      catch (error) { if (!(error instanceof Error && error.message === "FILE_NOT_FOUND")) throw error; }
      results.push({ file: source, target, exists });
      if (results.length > 1000) throw new ToolInputError("LINK_INPUT：链接条目过多");
    }
  }
  return results;
}

export function createLinkTool(workspace: string): RuntimeTool {
  return {
    definition: { name: "check_links", description: "检查工作区 Markdown 中的相对文件链接；不访问网络，不执行正文。", inputSchema: { type: "object", properties: { files: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 20 } }, required: ["files"], additionalProperties: false } },
    effect: "read",
    parse(input) {
      const parsed = JsonObjectSchema.safeParse(input);
      if (!parsed.success || Object.keys(parsed.data).length !== 1 || !Array.isArray(parsed.data.files) || parsed.data.files.some(file => typeof file !== "string")) throw new ToolInputError("LINK_INPUT：需要 files 字符串数组");
      return parsed.data;
    },
    async run(args, _scope, signal) {
      const files = args.files;
      if (!Array.isArray(files) || !files.every((file): file is string => typeof file === "string")) throw new ToolInputError("LINK_INPUT：需要 files 字符串数组");
      const results = await checkMarkdownLinks(workspace, files);
      if (signal.aborted) throw new Error("CANCELLED");
      const content = JSON.stringify(results);
      // 结构化结果必须完整通过工具与上下文两层限制，不能交给通用文本截断。
      if (Buffer.byteLength(content, "utf8") > MAX_TOOL_OUTPUT_BYTES || content.length > MAX_TOOL_CONTENT_CHARACTERS) {
        throw new ToolInputError("LINK_OUTPUT_LIMIT：链接检查结果超出完整返回上限，本次未返回完整结果。");
      }
      return content;
    },
  };
}

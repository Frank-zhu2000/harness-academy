import { z } from "zod";

export const IdSchema = z.string().min(1, "标识不能为空");
export const RouteIdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "路由标识只能包含小写字母、数字与连字符");

// 公开包统一使用仓库相对路径，不在解析时改写路径或解码。
export const RelativePathSchema = z.string().min(1).refine(path =>
  !/[\\:%?#]/u.test(path) && !Array.from(path).some(character => character.charCodeAt(0) < 32) &&
  path.split("/").every(part => part.length > 0 && part !== "." && part !== ".."),
"路径必须是无越界片段的相对路径");

export const SourceFileSchema = z.object({
  path: RelativePathSchema,
  sha256: z.string().regex(/^[a-f0-9]{64}$/, "文件 SHA-256 必须为 64 位小写十六进制"),
}).strict();

const SourceFilesSchema = z.array(SourceFileSchema).superRefine((files, ctx) => {
  const paths = new Set<string>();
  files.forEach((file, index) => {
    if (paths.has(file.path)) ctx.addIssue({ code: "custom", path: [index, "path"], message: "源码路径重复" });
    paths.add(file.path);
  });
});

export const PinnedSourceSchema = z.object({ kind: z.literal("pinned"), tag: IdSchema,
  commit: z.string().regex(/^[a-f0-9]{40}$/, "源码版本必须是完整的 40 位提交 SHA"), files: SourceFilesSchema }).strict();

export const SourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("draft"), files: SourceFilesSchema }).strict(), PinnedSourceSchema,
]);

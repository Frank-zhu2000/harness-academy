import { z } from "zod";
import { PinnedSourceSchema, RouteIdSchema, SourceFileSchema } from "./shared.js";
import { TraceShapeSchema } from "./trace.js";

export const CourseBundleSchema = z.object({
  lessonId: RouteIdSchema,
  source: PinnedSourceSchema,
  files: z.array(SourceFileSchema.extend({ text: z.string() }).strict()).min(1),
  anchors: TraceShapeSchema.shape.anchors,
  diff: z.string(),
}).strict().superRefine((bundle, ctx) => {
  const files = new Map(bundle.files.map(file => [file.path, file]));
  if (files.size !== bundle.files.length || bundle.source.files.length !== bundle.files.length
    || bundle.source.files.some(file => files.get(file.path)?.sha256 !== file.sha256)) {
    ctx.addIssue({ code: "custom", path: ["files"], message: "课程文件与来源哈希清单必须一一对应且不能重复" });
  }
  for (const [id, anchor] of Object.entries(bundle.anchors)) {
    const file = files.get(anchor.path);
    if (!file || anchor.endLine > file.text.split(/\r?\n/u).length) {
      ctx.addIssue({ code: "custom", path: ["anchors", id], message: "课程锚点必须位于已导出的文件行范围内" });
    }
  }
});

export type CourseBundle = z.infer<typeof CourseBundleSchema>;
export function parseCourseBundle(input: unknown): CourseBundle { return CourseBundleSchema.parse(input); }

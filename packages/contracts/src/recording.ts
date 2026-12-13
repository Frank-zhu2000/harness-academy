import { z } from "zod";
import { RunStatusSchema } from "./model.js";
import { TraceShapeSchema } from "./trace.js";

const trace = TraceShapeSchema.shape;
const target = {
  lessonId: z.string().regex(/^lesson-0[1-6]$/u),
  caseId: z.enum(["hello-workspace", "repo-review"]).nullable(),
};

// 只提取 CLI 录制中需要的字段。事件和快照沿用严格契约，不能删掉其中的非法字段后继续。
export const RawRecordingSchema = z.object({
  schemaVersion: z.literal("raw-1"),
  ...target,
  capture: trace.capture.omit({ sanitized: true }).strip(),
  recording: z.object({ events: trace.events, snapshots: trace.snapshots }),
  result: z.object({ status: RunStatusSchema, code: z.string().nullable(), content: z.string() }).strict(),
});

// 这份信息由录制宿主独立传入，不从私有文件推断标签、提交或展示名称。
export const RecordingMetadataSchema = z.object({
  ...target,
  id: trace.id, title: trace.title, mode: trace.capture.shape.mode,
  rawSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  source: trace.source.refine(source => source.files.length > 0),
  anchors: trace.anchors,
}).strict().refine(({ lessonId, caseId, source }) => {
  if (caseId === "hello-workspace" && lessonId !== "lesson-03") return false;
  if (caseId === "repo-review" && lessonId !== "lesson-06") return false;
  return source.kind === "draft" || source.tag === "course-v1-" + lessonId.slice(-2);
});

export type RecordingMetadata = z.infer<typeof RecordingMetadataSchema>;

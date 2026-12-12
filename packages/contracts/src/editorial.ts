import { z } from "zod";
import { IdSchema, RelativePathSchema, RouteIdSchema } from "./shared.js";

const BranchSchema = z.object({ summary: IdSchema, traceId: RouteIdSchema }).strict();

// 导读可以引用课内短演示，独立案例录制仍由正式案例清单验收。
const CaseIntroductionSchema = z.object({
  id: RouteIdSchema,
  title: IdSchema,
  description: IdSchema,
  lessonId: RouteIdSchema,
  recordingKind: z.enum(["lesson-short", "case-scripted"]),
  steps: z.array(IdSchema).min(1),
  examplePath: RelativePathSchema,
  artifacts: z.array(RelativePathSchema).min(1),
  workspaceNote: IdSchema.optional(),
  boundary: IdSchema,
  allow: BranchSchema,
  deny: BranchSchema,
}).strict().refine(entry => entry.allow.traceId !== entry.deny.traceId, {
  path: ["deny", "traceId"], message: "两个分支必须引用不同回放",
});

const GlossaryEntrySchema = z.object({
  id: RouteIdSchema, term: IdSchema, definition: IdSchema, lessonIds: z.array(RouteIdSchema).min(1),
}).strict().refine(entry => new Set(entry.lessonIds).size === entry.lessonIds.length, {
  path: ["lessonIds"], message: "术语关联课程不能重复",
});

const CaseIntroductionsSchema = z.array(CaseIntroductionSchema).min(1)
  .refine(entries => new Set(entries.map(entry => entry.id)).size === entries.length, "案例 ID 重复");
const GlossarySchema = z.array(GlossaryEntrySchema).min(1)
  .refine(entries => new Set(entries.map(entry => entry.id)).size === entries.length, "术语 ID 重复");

export function parseCaseIntroductions(input: unknown) {
  return CaseIntroductionsSchema.parse(input);
}

export function parseGlossary(input: unknown) {
  return GlossarySchema.parse(input);
}

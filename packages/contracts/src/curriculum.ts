import { z } from "zod";
import { IdSchema, RelativePathSchema, RouteIdSchema, SourceSchema } from "./shared.js";

export const LessonSchema = z.object({
  id: RouteIdSchema, slug: RouteIdSchema, title: IdSchema, description: IdSchema,
  order: z.number().int().positive(), prerequisites: z.array(RouteIdSchema), articlePath: RelativePathSchema,
  codeRef: SourceSchema, traceIds: z.array(RouteIdSchema), diffPath: RelativePathSchema,
  notesPath: RelativePathSchema.regex(/^content\/notes\/[a-z0-9-]+\.json$/u).optional(),
}).strict();

export const CaseEntrySchema = z.object({
  id: RouteIdSchema, title: IdSchema, description: IdSchema, lessonId: RouteIdSchema,
  liveTraceId: RouteIdSchema.nullable(), scriptedTraceId: RouteIdSchema,
}).strict();

export const CurriculumSchema = z.object({
  version: z.literal("1"), lessons: z.array(LessonSchema), cases: z.array(CaseEntrySchema),
}).strict().superRefine((curriculum, ctx) => {
  const issue = (message: string, path: (string | number)[]) => ctx.addIssue({ code: "custom", message, path });
  const ids = new Map(curriculum.lessons.map(lesson => [lesson.id, lesson]));
  const seenIds = new Set<string>();
  const slugs = new Set<string>();
  const orders = new Set<number>();
  curriculum.lessons.forEach((lesson, index) => {
    if (seenIds.has(lesson.id)) issue("课程 ID 重复", ["lessons", index, "id"]);
    if (slugs.has(lesson.slug)) issue("课程 slug 重复", ["lessons", index, "slug"]);
    if (orders.has(lesson.order)) issue("课程序号重复", ["lessons", index, "order"]);
    seenIds.add(lesson.id);
    slugs.add(lesson.slug);
    orders.add(lesson.order);
    const prerequisites = new Set<string>();
    lesson.prerequisites.forEach((id, prerequisiteIndex) => {
      const prerequisite = ids.get(id);
      if (!prerequisite || prerequisite.order >= lesson.order || prerequisites.has(id)) {
        issue("前置课程必须存在、位于本课之前且不能重复", ["lessons", index, "prerequisites", prerequisiteIndex]);
      }
      prerequisites.add(id);
    });
    if (new Set(lesson.traceIds).size !== lesson.traceIds.length) issue("课程轨迹引用重复", ["lessons", index, "traceIds"]);
  });
  const cases = new Set<string>();
  curriculum.cases.forEach((entry, index) => {
    if (cases.has(entry.id)) issue("案例 ID 重复", ["cases", index, "id"]);
    if (!ids.has(entry.lessonId)) issue("案例引用的课程不存在", ["cases", index, "lessonId"]);
    if (entry.liveTraceId === entry.scriptedTraceId) issue("真实录制与确定性演示必须使用不同轨迹", ["cases", index, "liveTraceId"]);
    cases.add(entry.id);
  });
});

export type Lesson = z.infer<typeof LessonSchema>;
export type CaseEntry = z.infer<typeof CaseEntrySchema>;
export type Curriculum = z.infer<typeof CurriculumSchema>;

export function parseCurriculum(input: unknown): Curriculum {
  return CurriculumSchema.parse(input);
}

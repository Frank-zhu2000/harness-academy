import { z } from "zod";
import type { CourseBundle } from "./course.js";
import type { PublicTrace } from "./trace.js";
import { RouteIdSchema } from "./shared.js";

const text = z.string().trim().min(1);
const position = z.number().int().positive();
const notesSchema = z.object({
  traceId: RouteIdSchema,
  highlights: z.array(position).min(1).max(5).optional(),
  steps: z.array(z.object({ eventId: text, title: text, note: text }).strict()).min(1),
  excerpts: z.array(z.object({
    anchorId: text, from: position, to: position,
    annotations: z.array(z.object({ line: position, note: text }).strict()).min(1),
  }).strict()),
  questions: z.array(z.object({
    id: RouteIdSchema, prompt: text, step: position,
    options: z.array(z.object({ text, feedback: text, correct: z.boolean() }).strict()).min(2),
  }).strict()),
}).strict();

export type LessonNotes = z.infer<typeof notesSchema>;

// 讲解只绑定登记的短演示。重录后必须核对事件，不能沿用碰巧相同的步号。
export function parseLessonNotes(input: unknown, trace: PublicTrace, course: CourseBundle): LessonNotes {
  const notes = notesSchema.parse(input);
  if (notes.highlights?.some((step, i, steps) => step > trace.events.length || step <= (steps[i - 1] ?? 0))) {
    throw new Error("图解步骤必须在回放范围内且依次递增");
  }
  if (notes.traceId !== trace.id || course.lessonId !== trace.lessonId || notes.steps.length !== trace.events.length ||
      notes.steps.some((step, index) => step.eventId !== trace.events[index]?.id)) {
    throw new Error("逐步讲解须按原顺序对应本课每个事件");
  }
  const anchors = new Set<string>();
  for (const { anchorId, from, to, annotations } of notes.excerpts) {
    const anchor = Object.hasOwn(course.anchors, anchorId) ? course.anchors[anchorId] : undefined;
    const file = course.files.find(item => item.path === anchor?.path);
    if (!anchor || !file || anchors.has(anchorId) || from > anchor.startLine || to < anchor.endLine ||
        to > file.text.trimEnd().split("\n").length || annotations.some(item => item.line < from || item.line > to) ||
        new Set(annotations.map(item => item.line)).size !== annotations.length) {
      throw new Error(`源码讲解范围或锚点无效：${anchorId}`);
    }
    anchors.add(anchorId);
  }
  const ids = new Set<string>();
  for (const { id, step, options } of notes.questions) {
    if (ids.has(id) || step > notes.steps.length || options.filter(option => option.correct).length !== 1 ||
        new Set(options.map(option => option.text)).size !== options.length) {
      throw new Error(`练习须有唯一标识、正确答案和有效回放步骤：${id}`);
    }
    ids.add(id);
  }
  return notes;
}

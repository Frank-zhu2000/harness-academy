import { z } from "zod";
import { ApprovalSchema, MessageSchema, RunModeSchema, RunStatusSchema, SnapshotSchema, ToolCallSchema, UsageSchema } from "./model.js";
import { IdSchema, RelativePathSchema, RouteIdSchema, SourceSchema } from "./shared.js";
import { validateTraceRelationships } from "./trace-validation.js";

const EnvelopeSchema = z.object({
  id: IdSchema, seq: z.number().int().positive(), agentId: IdSchema,
  parentAgentId: IdSchema.nullable(), atMs: z.number().int().nonnegative(), anchorId: IdSchema.nullable(),
}).strict();

export const HookDecisionSchema = z.object({ decision: z.enum(["allow", "deny"]), reason: z.string().max(1000) }).strict();

export const TraceEventSchema = z.discriminatedUnion("type", [
  EnvelopeSchema.extend({ type: z.literal("run.started"), payload: z.object({ input: z.string(), mode: RunModeSchema }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("model.requested"), payload: z.object({ requestId: IdSchema, snapshotId: IdSchema, purpose: z.enum(["task", "summary"]) }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("model.responded"), payload: z.object({ requestId: IdSchema, message: MessageSchema, usage: UsageSchema, finish: z.enum(["complete", "tools", "refusal", "limit"]) }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("tool.requested"), payload: z.object({ call: ToolCallSchema }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("approval.requested"), payload: z.object({ approval: ApprovalSchema }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("approval.resolved"), payload: z.object({ approvalId: IdSchema, digest: IdSchema, decision: z.enum(["allow", "deny"]), reason: z.string() }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("tool.finished"), payload: z.object({ callId: IdSchema, content: z.string(), isError: z.boolean(), denied: z.boolean() }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("plan.updated"), payload: z.object({ planId: IdSchema, items: z.array(z.string()), status: z.enum(["draft", "approved", "rejected"]) }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("context.changed"), payload: z.object({ strategy: z.enum(["truncate", "clear", "summarize"]), beforeSnapshotId: IdSchema, afterSnapshotId: IdSchema }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("skill.loaded"), payload: z.object({ name: IdSchema, messageId: IdSchema }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("hook.resolved"), payload: z.object({ hookId: IdSchema, callId: IdSchema, decision: z.enum(["allow", "deny"]), reason: z.string() }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("agent.started"), payload: z.object({ childId: IdSchema, task: z.string() }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("agent.finished"), payload: z.object({ childId: IdSchema, status: RunStatusSchema, content: z.string() }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("memory.updated"), payload: z.object({ proposalId: IdSchema, status: z.enum(["proposed", "accepted", "rejected"]), text: z.string() }).strict() }),
  EnvelopeSchema.extend({ type: z.literal("run.finished"), payload: z.object({ status: RunStatusSchema, content: z.string(), code: z.string().nullable() }).strict() }),
]);

export type TraceEvent = z.infer<typeof TraceEventSchema>;

const AnchorSchema = z.object({ path: RelativePathSchema, startLine: z.number().int().positive(), endLine: z.number().int().positive() })
  .strict().refine(anchor => anchor.endLine >= anchor.startLine, "源码锚点的结束行不能早于开始行");

export const TraceShapeSchema = z.object({
  schemaVersion: z.literal("1"), id: RouteIdSchema, lessonId: RouteIdSchema, title: IdSchema,
  capture: z.object({ mode: z.enum(["scripted", "live"]), recordedAt: z.iso.datetime({ offset: true }),
    modelLabel: IdSchema, sanitized: z.literal(true) }).strict(),
  source: SourceSchema, snapshots: z.array(SnapshotSchema),
  anchors: z.record(IdSchema, AnchorSchema), events: z.array(TraceEventSchema).min(2),
}).strict();

export const PublicTraceSchema = TraceShapeSchema.superRefine(validateTraceRelationships);
export type PublicTrace = z.infer<typeof PublicTraceSchema>;

export function parseTrace(input: unknown): PublicTrace {
  return PublicTraceSchema.parse(input);
}

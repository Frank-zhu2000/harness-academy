import { HookDecisionSchema } from "@harness/contracts";
import type { ToolCall } from "@harness/contracts";
import { withCancellation } from "@harness/core";
import type { RunScope, ToolResult } from "@harness/core";

type ReadonlyJsonValue = null | boolean | number | string | readonly ReadonlyJsonValue[] | ReadonlyJsonObject;
interface ReadonlyJsonObject { readonly [key: string]: ReadonlyJsonValue }
type HookCall = Readonly<Omit<ToolCall, "arguments"> & { arguments: ReadonlyJsonObject }>;
type HookScope = Readonly<Omit<RunScope, "budget"> & { budget: Readonly<RunScope["budget"]> }>;
type HookDecision = ReturnType<typeof HookDecisionSchema.parse>;
export type BeforeToolHook = (call: HookCall, scope: HookScope) => Promise<HookDecision>;
export type AfterToolHook = (call: HookCall, result: Readonly<ToolResult>) => Promise<void>;
interface HookOptions { signal?: AbortSignal; onResolved?: (id: string, decision: HookDecision) => void }

function freeze(value: unknown): void {
  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(item => { freeze(item); });
    Object.freeze(value);
  }
}

async function invoke(operation: () => Promise<unknown>, signal: AbortSignal | undefined): Promise<{ kind: "result"; value: unknown } | { kind: "error" | "timeout" }> {
  const controller = new AbortController();
  const cancel = () => { controller.abort(); };
  if (signal?.aborted) return { kind: "error" };
  signal?.addEventListener("abort", cancel, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 1000);
  try {
    const value = await withCancellation(() => {
      if (controller.signal.aborted) throw new Error("CANCELLED");
      return operation();
    }, controller.signal);
    return { kind: "result", value };
  } catch { return { kind: timedOut ? "timeout" : "error" }; }
  finally { clearTimeout(timer); signal?.removeEventListener("abort", cancel); }
}

export async function runBeforeHooks(hooks: readonly BeforeToolHook[], call: ToolCall, scope: RunScope, options: HookOptions = {}): Promise<HookDecision> {
  const frozenCall = structuredClone(call);
  const frozenScope = structuredClone(scope);
  freeze(frozenCall); freeze(frozenScope);
  for (const [index, hook] of hooks.entries()) {
    if (options.signal?.aborted) return { decision: "deny", reason: "CANCELLED：钩子等待已取消" };
    // @anchor before-hook：执行前只读检查，拒绝立即停止；不能改写批准参数
    const outcome = await invoke(() => hook(frozenCall, frozenScope), options.signal);
    if (options.signal?.aborted) return { decision: "deny", reason: "CANCELLED：钩子等待已取消" };
    const parsed = outcome.kind === "result" ? HookDecisionSchema.safeParse(outcome.value) : null;
    const decision: HookDecision = parsed?.success ? parsed.data : { decision: "deny", reason: outcome.kind === "timeout" ? "HOOK_TIMEOUT：执行前钩子超时" : "HOOK_ERROR：执行前钩子异常" };
    options.onResolved?.(`before-${index + 1}`, decision);
    if (decision.decision === "deny") return decision;
  }
  return { decision: "allow", reason: "全部执行前钩子通过" };
}

export async function runAfterHooks(hooks: readonly AfterToolHook[], call: ToolCall, result: ToolResult, options: HookOptions = {}): Promise<void> {
  const frozenCall = structuredClone(call);
  const frozenResult = structuredClone(result);
  freeze(frozenCall); freeze(frozenResult);
  for (const [index, hook] of hooks.entries()) {
    if (options.signal?.aborted) return;
    // @anchor after-hook：只观察实际结果，异常仅告警，不重放工具
    const outcome = await invoke(() => hook(frozenCall, frozenResult), options.signal);
    if (options.signal?.aborted) return;
    options.onResolved?.(`after-${index + 1}`, { decision: "allow", reason: outcome.kind === "result"
      ? "已观察实际工具结果" : `AFTER_HOOK_WARNING：执行后钩子${outcome.kind === "timeout" ? "超时" : "异常"}；原工具结果保留，不自动重试` });
  }
}

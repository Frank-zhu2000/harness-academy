import { selectSnapshot } from "@harness/core/replay";
import type { PublicTrace, TraceEvent } from "@harness/contracts";

export function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error("公开记录缺少" + what);
  return value;
}

// 步骤属于固定课程版本。构建时核对事件种类，避免换版后误指相邻步骤。
export function eventAt<K extends TraceEvent["type"]>(trace: PublicTrace, step: number, kind: K) {
  const event = trace.events.find((e): e is Extract<TraceEvent, { type: K }> => e.seq === step && e.type === kind);
  return required(event, trace.id + " 第 " + step + " 步 " + kind);
}

function verify(valid: boolean, label: string) {
  if (!valid) throw new Error("回放证据不符：" + label);
}

export function snapshot(t: PublicTrace, step: number) {
  const request = eventAt(t, step, "model.requested").payload;
  const view = selectSnapshot(t, request.requestId);
  verify(view.id === request.snapshotId, "请求与快照");
  return view;
}

export function decision(t: PublicTrace, step: number, kind: "plan" | "tool", expected: "allow" | "deny") {
  const ask = eventAt(t, step - 1, "approval.requested").payload.approval;
  const answer = eventAt(t, step, "approval.resolved").payload;
  verify(
    ask.kind === kind &&
      ask.id === answer.approvalId &&
      ask.digest === answer.digest &&
      answer.decision === expected,
    "审批对象与决定",
  );
  return { callId: ask.callId, decision: answer.decision };
}

export function approvedWrite(t: PublicTrace, step: number, approved: boolean) {
  const call = eventAt(t, step - 3, "tool.requested").payload.call;
  const approval = decision(t, step - 1, "tool", approved ? "allow" : "deny");
  const result = eventAt(t, step, "tool.finished").payload;
  verify(
    call.name === "write_file" &&
      call.id === approval.callId &&
      call.id === result.callId &&
      result.denied === !approved &&
      result.isError === !approved &&
      (approved || result.content.includes("APPROVAL_DENIED")),
    "写入调用与返回",
  );
  return result;
}

export type Target = { file: string; target: string; exists: boolean };

export function targets(content: string): Target[] {
  const value: unknown = JSON.parse(content);
  if (!Array.isArray(value)) throw new Error("没有链接核验清单");
  return value.map((item: unknown) => {
    if (
      item &&
      typeof item === "object" &&
      "file" in item &&
      "target" in item &&
      "exists" in item &&
      typeof item.file === "string" &&
      typeof item.target === "string" &&
      typeof item.exists === "boolean"
    ) {
      return { file: item.file, target: item.target, exists: item.exists };
    }
    throw new Error("无法识别链接核验结果");
  });
}

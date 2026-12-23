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

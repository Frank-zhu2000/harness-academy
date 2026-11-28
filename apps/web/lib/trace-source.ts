import { parseTrace } from "@harness/contracts";
import type { PublicTrace } from "@harness/contracts";
import { assetPath } from "./paths.js";

export interface TraceSource { load(traceId: string, signal: AbortSignal): Promise<PublicTrace> }

export function createStaticTraceSource(basePath: string): TraceSource {
  return {
    async load(traceId, signal) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(traceId)) throw new Error("轨迹标识无效，请从课程入口重新打开。");
      const response = await fetch(assetPath(`/academy/traces/${traceId}.json`, basePath), { signal });
      if (!response.ok) throw new Error("轨迹文件暂时无法读取，请返回课程后重试。");
      const data: unknown = await response.json();
      try {
        const trace = parseTrace(data);
        if (trace.id !== traceId) throw new Error("轨迹标识不匹配");
        return trace;
      } catch {
        throw new Error("轨迹数据未通过校验，已停止播放。请返回课程选择其他演示。");
      }
    },
  };
}

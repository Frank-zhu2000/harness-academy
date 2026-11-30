"use client";

import Link from "next/link";
import { createStaticTraceSource } from "../../lib/trace-source.js";
import { useStaticResource } from "../../lib/use-static-resource.js";
import { TracePlayer } from "./TracePlayer.js";

const source = createStaticTraceSource(process.env.NEXT_PUBLIC_BASE_PATH ?? "");

export function TraceLoader({ traceId, lessonPath, notes }: { traceId: string; lessonPath: string; notes: Readonly<Record<string, string>> }) {
  const { state, retry } = useStaticResource(traceId, source.load, "轨迹无法读取，请重试。");
  if (state.kind === "loading") return <p className="player-loading" role="status">正在读取运行记录…</p>;
  if (state.kind === "error") return <div className="player-error" role="alert"><h2>暂时无法播放</h2><p>{state.message}</p><button type="button" onClick={retry}>重试加载</button><Link href={lessonPath}>返回课程 →</Link></div>;
  return <TracePlayer key={state.data.id} trace={state.data} notes={notes} />;
}

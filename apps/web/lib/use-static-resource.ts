"use client";

import { useEffect, useState } from "react";

export type ResourceState<T> = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: T };

export function useStaticResource<T>(id: string, load: (id: string, signal: AbortSignal) => Promise<T>, fallback: string): { state: ResourceState<T>; retry: () => void } {
  const [version, setVersion] = useState(0);
  const [response, setResponse] = useState<{ id: string; version: number; state: ResourceState<T> }>({ id, version, state: { kind: "loading" } });
  useEffect(() => {
    const controller = new AbortController();
    setResponse({ id, version, state: { kind: "loading" } });
    load(id, controller.signal).then(data => {
      if (!controller.signal.aborted) setResponse({ id, version, state: { kind: "ready", data } });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setResponse({ id, version, state: { kind: "error", message: error instanceof Error ? error.message : fallback } });
    });
    return () => { controller.abort(); };
  }, [id, version, load, fallback]);
  // 新请求在 effect 开始前就遮住旧内容，避免切换案例时短暂显示上一个结果。
  const state: ResourceState<T> = response.id === id && response.version === version ? response.state : { kind: "loading" };
  return { state, retry: () => { setVersion(value => value + 1); } };
}

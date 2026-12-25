"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { replayUrl } from "../../lib/edition.js";

interface Visit {
  lesson: string;
  anchor: string;
  choice: number;
  traceId: string;
  opened: boolean;
}

const VisitContext = createContext<{
  visit: Visit | null;
  setVisit: (visit: Visit | null) => void;
} | null>(null);

// 只跨同一标签页的一次客户端导航往返。地址、剪贴板、浏览器存储都不携带选择。
export function PredictionVisit({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [visit, setVisit] = useState<Visit | null>(null);
  useEffect(() => {
    setVisit(current => {
      if (!current || pathname === current.lesson) return current;
      if (pathname === replayUrl(current.traceId)) return { ...current, opened: true };
      return null;
    });
  }, [pathname]);
  return <VisitContext.Provider value={{ visit, setVisit }}>{children}</VisitContext.Provider>;
}

// 播放器也可独立渲染。没有出发题目时，保留普通的课程返回链接。
export function usePredictionAnchor(lesson: string, traceId: string) {
  const visit = useContext(VisitContext)?.visit;
  return visit?.traceId === traceId && visit.lesson === lesson ? visit.anchor : null;
}

export function usePredictionVisit() {
  const context = useContext(VisitContext);
  if (!context) throw new Error("缺少预测题查证上下文");
  return context;
}

import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { projectTrace } from "@harness/core/replay";
import type { StudyGuide } from "../../lib/content.js";
import { CodeReading, CommandBlock, LoopDiagram, Prediction } from "./StudyControls.js";

// 从真实事件投影最近一次请求，工具结果出现时不能提前展示下一轮快照。
export function LessonDiagram({ guide }: { guide: StudyGuide }) {
  const { trace, notes } = guide;
  const highlights: number[] = [];
  const moments = trace.events.map((event, index) => {
    const firstLoop =
      event.type === "model.requested" ||
      (event.type === "model.responded" && event.payload.finish === "tools") ||
      event.type === "tool.requested" ||
      event.type === "tool.finished";
    if (notes.highlights ? notes.highlights.includes(index + 1) : firstLoop) highlights.push(index + 1);
    const state = projectTrace(trace, index);
    const step = notes.steps[index];
    if (!step || (highlights.includes(index + 1) && !state.snapshotId)) {
      throw new Error(trace.id + " 第 " + (index + 1) + " 步缺少请求快照或讲解");
    }
    return {
      step: index + 1,
      title: step.title,
      note: step.note,
      type: event.type,
      agent: event.agentId,
      snapshotId: state.snapshotId,
    };
  });
  return (
    <LoopDiagram
      key={trace.id}
      moments={moments}
      highlights={highlights}
      snapshots={trace.snapshots.filter(s => moments.some(m => m.snapshotId === s.id))}
      traceId={trace.id}
      label={notes.highlights ? "本课关键步骤" : "两次请求之间"}
    />
  );
}

// 只有这些组件能够拿到本课的源码和回放。文章不能拼接任意文件路径。
export function studyComponents(
  { course, trace, notes }: StudyGuide,
  experiment: ReactNode,
  diagram: ReactNode,
  diagnoses: ReactNode,
  comparison: ReactNode,
  nextRequest?: { traceId: string; step: number },
) {
  function Comparison() {
    return comparison;
  }

  function Diagnosis() {
    return diagnoses;
  }

  function CodeExcerpt({ anchorId }: { anchorId: string }) {
    const excerpt = notes.excerpts.find(entry => entry.anchorId === anchorId);
    const anchor = course.anchors[anchorId];
    const file = course.files.find(item => item.path === anchor?.path);
    if (!excerpt || !file) throw new Error(`未登记源码讲解：${anchorId}`);
    return <CodeReading excerpt={excerpt} source={file.text} filename={file.path} version={course.source.tag} />;
  }

  function TraceLink({ traceId, step }: { traceId: string; step: string }) {
    const item = notes.steps[Number(step) - 1];
    if (traceId !== trace.id || !/^[1-9]\d*$/u.test(step) || !item)
      throw new Error(`回放步骤无效：${traceId}/${step}`);
    return (
      <li>
        <Link href={`/playground/${trace.id}/?step=${step}`}>
          <span>{step.padStart(2, "0")}</span>
          <strong>{item.title}</strong>
          <span>{item.note}</span>
        </Link>
      </li>
    );
  }

  function Exercise({ id }: { id: string }) {
    const question = notes.questions.find(entry => entry.id === id);
    if (!question) throw new Error(`未登记练习：${id}`);
    if (id === "memory" && !nextRequest) throw new Error("记忆预测题缺少新会话请求");
    return (
      <>
        <Prediction
          question={question}
          traceId={trace.id}
          nextRequest={id === "memory" ? nextRequest : undefined}
        />
        {question === notes.questions[0] ? experiment : diagram}
      </>
    );
  }

  function Callout({ title, children }: { title: string; children: ReactNode }) {
    return (
      <aside className="note">
        <strong>{title}</strong>
        {children}
      </aside>
    );
  }

  function ArticleLink({ href, children, ...props }: ComponentPropsWithoutRef<"a">) {
    if (href?.startsWith("/diff/")) return <Link href={href}>查看本课 Diff</Link>;
    if (href?.startsWith("/") && !href.startsWith("//"))
      return (
        <Link href={href} title={props.title}>
          {children}
        </Link>
      );
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  }

  function Terminal({ children }: ComponentPropsWithoutRef<"pre">) {
    return <CommandBlock>{children}</CommandBlock>;
  }

  return { CodeExcerpt, TraceLink, Exercise, Diagnosis, Comparison, Callout, a: ArticleLink, pre: Terminal };
}

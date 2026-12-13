import Link from "next/link";
import { notFound } from "next/navigation";
import { loadCurriculum, loadLessonTrace, loadStudyGuide } from "../../../lib/content.js";
import { TraceLoader } from "../../../components/player/TraceLoader.js";

export const dynamicParams = false;
export async function generateMetadata({ params }: { params: Promise<{ traceId: string }> }) {
  const { traceId } = await params;
  const lesson = (await loadCurriculum()).lessons.find(entry => entry.traceIds.includes(traceId));
  return { title: `${lesson?.title ?? "课程"}运行回放` };
}
export async function generateStaticParams() {
  return (await loadCurriculum()).lessons.flatMap(lesson => lesson.traceIds.map(traceId => ({ traceId })));
}
export default async function PlaygroundPage({ params }: { params: Promise<{ traceId: string }> }) {
  const { traceId } = await params;
  const lesson = (await loadCurriculum()).lessons.find(entry => entry.traceIds.includes(traceId));
  if (!lesson) notFound();
  const guide = lesson.traceIds[0] === traceId ? await loadStudyGuide(lesson) : null;
  const notes = Object.fromEntries(guide?.notes.steps.map(step => [step.eventId, step.note]) ?? []);
  const lessonLabel = lesson.order === 1 ? "第一课" : `第${lesson.order}课`;
  const { capture, source } = guide?.trace ?? await loadLessonTrace(lesson, traceId);
  const time = new Date(capture.recordedAt).toISOString().slice(0, 19).replace("T", " ");
  return <div className="page-shell playground-page">
    <Link href={`/learn/${lesson.slug}/`} className="back-link">← 返回{lesson.order === 1 ? "第一课" : lesson.title}</Link>
    <div className="playground-heading">
      <div>
        <p className="eyebrow">{lessonLabel} / 运行记录检查台</p>
        <h1>{lesson.title}，展开来看。</h1>
        <p>沿着调用与结果，检查工具如何进入下一轮上下文。</p>
      </div>
      <div className="capture-caption">
        <span className="capture-label"><span className="status-dot" />
          {capture.mode === "live" ? "真实模型录制" : "确定性演示 · 真实内核执行"}
        </span>
        <span>{capture.modelLabel}</span>
        <time dateTime={capture.recordedAt}>{time} UTC</time>
        <span>{source.kind === "pinned" ? source.tag + " · " + source.commit.slice(0, 8) : "开发草稿 · 录制来源尚未固定"}</span>
      </div>
    </div>
    <TraceLoader key={traceId} traceId={traceId} lessonPath={`/learn/${lesson.slug}/`} notes={notes} />
  </div>;
}

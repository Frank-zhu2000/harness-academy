import Link from "next/link";
import { notFound } from "next/navigation";
import { loadCurriculum, loadLessonTrace, loadStudyGuide } from "../../../lib/content.js";
import { TraceLoader } from "../../../components/player/TraceLoader.js";
import { RecordingLinks } from "../../../components/player/RecordingLinks.js";
import "../../../styles/player.css";

type Props = { params: Promise<{ traceId: string }> };
export const dynamicParams = false;
export async function generateMetadata({ params }: Props) {
  const { traceId } = await params;
  const lesson = (await loadCurriculum()).lessons.find(entry => entry.traceIds.includes(traceId));
  return { title: (lesson?.title ?? "课程") + "运行回放" };
}
export async function generateStaticParams() {
  return (await loadCurriculum()).lessons.flatMap(lesson => lesson.traceIds.map(traceId => ({ traceId })));
}
export default async function PlaygroundPage({ params }: Props) {
  const { traceId } = await params;
  const { lessons, cases } = await loadCurriculum();
  const lesson = lessons.find(entry => entry.traceIds.includes(traceId));
  if (!lesson) notFound();
  const intro = cases.find(item => traceId.startsWith(item.id + "-"));
  const guide = lesson.traceIds[0] === traceId ? await loadStudyGuide(lesson) : null;
  const notes = Object.fromEntries(guide?.notes.steps.map(step => [step.eventId, step.note]) ?? []);
  const { capture, source } = guide?.trace ?? (await loadLessonTrace(lesson, traceId));
  const recordings = lessons.flatMap(l =>
    l.traceIds.map(id => {
      const entry = cases.find(item => id.startsWith(item.id + "-"));
      const kind = id.endsWith("-live")
        ? "真实录制"
        : id.endsWith("-denied")
          ? "拒绝"
          : id.endsWith("-next-session")
            ? "新会话"
            : "脚本允许";
      return { id, label: (entry?.title ?? l.title) + (id === l.traceIds[0] ? "" : " · " + kind) };
    }),
  );
  const lessonPath = "/learn/" + lesson.slug + "/";
  return (
    <div className="playground-page">
      <header className="measure playground-heading">
        <RecordingLinks
          traceId={traceId}
          recordings={recordings}
          lesson={{
            order: lesson.order,
            title: lesson.title,
            slug: lesson.slug,
            primary: lesson.traceIds[0] === traceId,
          }}
          caseId={intro?.id ?? ""}
        />
        <div className="playground-title">
          <h1>{lesson.title}，展开来看。</h1>
          <div className="capture-caption">
            <span className="capture-label">
              {capture.mode === "live" ? "真实模型录制" : "确定性演示 · 真实内核执行"}
            </span>
            <span>{capture.modelLabel}</span>
            <time dateTime={capture.recordedAt}>
              {new Date(capture.recordedAt).toISOString().slice(0, 19).replace("T", " ")} UTC
            </time>
            <span>
              {source.kind === "pinned"
                ? source.tag + " · " + source.commit.slice(0, 8)
                : "开发草稿 · 录制来源尚未固定"}
            </span>
          </div>
        </div>
      </header>
      <TraceLoader key={traceId} traceId={traceId} lessonPath={lessonPath} notes={notes} />
      <div className="measure changes-link">
        <Link href={lessonPath + "#changes"}>本课变化 →</Link>
      </div>
    </div>
  );
}

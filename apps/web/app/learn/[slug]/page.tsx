import Link from "next/link";
import { notFound } from "next/navigation";
import FirstLesson from "../../../../../content/lessons/01-minimal-loop.mdx";
import SecondLesson from "../../../../../content/lessons/02-tools-events.mdx";
import ThirdLesson from "../../../../../content/lessons/03-permissions-planning.mdx";
import FourthLesson from "../../../../../content/lessons/04-context-engineering.mdx";
import FifthLesson from "../../../../../content/lessons/05-skills-hooks.mdx";
import SixthLesson from "../../../../../content/lessons/06-subagents-memory.mdx";
import { loadCurriculum, loadLesson, loadStudyGuide } from "../../../lib/content.js";
import { LessonDiagram, studyComponents } from "../../../components/lesson/StudyArticle.js";
import { LessonContents } from "../../../components/lesson/LessonContents.js";
import "../../../styles/study.css";

const articleBySlug: Record<string, typeof FirstLesson> = { "minimal-loop": FirstLesson, "tools-events": SecondLesson, "permissions-planning": ThirdLesson, "context-engineering": FourthLesson, "skills-hooks": FifthLesson, "subagents-memory": SixthLesson };
const sections: Array<[string, string]> = [
  ["goals", "本课目标"], ["changes", "新增机制"], ["loop", "最小机制"], ["source", "固定版本源码"],
  ["context", "逐步回放"], ["practice", "本地复现"], ["limits", "失败与边界"], ["exercise", "动手练习"], ["answers", "答案要点"],
];

export const dynamicParams = false;
export async function generateStaticParams() {
  return (await loadCurriculum()).lessons.map(lesson => ({ slug: lesson.slug }));
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { lesson } = await loadLesson(slug);
  return { title: lesson.title };
}
export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const Article = articleBySlug[slug];
  if (!Article) notFound();
  const { lesson } = await loadLesson(slug);
  const traceId = lesson.traceIds[0];
  if (!traceId) notFound();
  const [curriculum, guide] = await Promise.all([loadCurriculum(), loadStudyGuide(lesson)]);
  const previous = curriculum.lessons.find(item => item.order === lesson.order - 1);
  const next = curriculum.lessons.find(item => item.order === lesson.order + 1);
  const mode = lesson.order === 3 ? "逐次审批" : lesson.order === 6 ? "只读调查与记忆确认" : "只读演示";
  return <div className="page-shell lesson-layout study">
    <aside className="lesson-sidebar">
      <Link className="back-link" href="/#curriculum">← 学习路径</Link>
      <strong>第 {lesson.order} 课 · {lesson.title}</strong>
      <LessonContents key={slug} sections={sections} />
      <div className="sidebar-note">预备知识<br />
        {previous ? <Link href={`/learn/${previous.slug}/`}>{previous.title}</Link> : "TypeScript 基础、Promise、JSON"}
      </div>
    </aside>
    <article className="lesson-article">
      <header className="study-header">
        <h1>{lesson.title}</h1>
        <p className="article-lead">{lesson.description}</p>
        <div className="study-links">
          <Link href={`/playground/${traceId}/`}>查看运行回放</Link>
          <Link href={`/diff/${lesson.id}/`}>查看本课 Diff</Link>
          <span>{lesson.codeRef.kind === "pinned" ? lesson.codeRef.tag : "开发预览"} · {mode}</span>
        </div>
      </header>
      {guide && <LessonDiagram guide={guide} />}
      <div className="prose">{guide ? <Article key={slug} components={studyComponents(guide)} /> : <Article />}</div>
      <nav className="study-next" aria-label="继续学习">
        {previous && <Link className="previous" href={`/learn/${previous.slug}/`}>← 上一课 · {previous.title}</Link>}
        {next ? <Link href={`/learn/${next.slug}/`}>下一课 · {next.title} →</Link> : <Link href="/#curriculum">返回学习路径 →</Link>}
      </nav>
    </article>
  </div>;
}

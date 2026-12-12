import Link from "next/link";
import { notFound } from "next/navigation";
import FirstLesson from "../../../../../content/lessons/01-minimal-loop.mdx";
import SecondLesson from "../../../../../content/lessons/02-tools-events.mdx";
import ThirdLesson from "../../../../../content/lessons/03-permissions-planning.mdx";
import FourthLesson from "../../../../../content/lessons/04-context-engineering.mdx";
import FifthLesson from "../../../../../content/lessons/05-skills-hooks.mdx";
import SixthLesson from "../../../../../content/lessons/06-subagents-memory.mdx";
import { loadCurriculum, loadLesson, loadStudyGuide } from "../../../lib/content.js";
import { FirstLoop, studyComponents } from "../../../components/lesson/StudyArticle.js";
import { LessonContents } from "../../../components/lesson/LessonContents.js";
import "../../../styles/study.css";

const articleBySlug: Record<string, typeof FirstLesson> = { "minimal-loop": FirstLesson, "tools-events": SecondLesson, "permissions-planning": ThirdLesson, "context-engineering": FourthLesson, "skills-hooks": FifthLesson, "subagents-memory": SixthLesson };
const sectionsBySlug: Record<string, Array<[string, string]>> = {
  "minimal-loop": [["goals", "本课目标"], ["changes", "新增机制"], ["loop", "最小机制"], ["source", "固定版本源码"],
    ["context", "逐步回放"], ["practice", "本地复现"], ["limits", "失败与边界"], ["exercise", "动手练习"], ["answers", "答案要点"]],
  "tools-events": [["goals", "你将学到"], ["registry", "注册表是唯一入口"], ["events", "调用、结果与稳定事件"], ["context", "检查一条真实记录"], ["practice", "本地复现"], ["exercise", "练习与自检"]],
  "permissions-planning": [["goals", "你将学到"], ["planning", "计划与写入分别确认"], ["approval", "受控执行器"], ["replay", "成功与拒绝回放"], ["practice", "本地复现"], ["limits", "失败与边界"], ["exercise", "练习与答案要点"]],
  "context-engineering": [["goals", "你将学到"], ["history", "历史与请求"], ["layers", "三层处理"], ["summary", "摘要请求"], ["replay", "检查真实记录"], ["practice", "本地复现"], ["exercise", "练习与答案要点"]],
  "skills-hooks": [["goals", "你将学到"], ["boundaries", "资料与宿主行为"], ["skills", "按需读取"], ["hooks", "冻结与拒绝"], ["replay", "检查真实记录"], ["practice", "本地复现"], ["exercise", "练习与答案要点"]],
  "subagents-memory": [["goals", "你将学到"], ["delegate", "只读委派"], ["memory", "确认记忆"], ["case", "完整修复案例"], ["replay", "检查父子与新会话"], ["practice", "本地复现"], ["exercise", "练习与答案要点"]],
};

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
  const sections = sectionsBySlug[slug] ?? [];
  const guide = await loadStudyGuide(lesson);
  if (guide) {
    const curriculum = await loadCurriculum();
    const next = curriculum.lessons.find(item => item.order === lesson.order + 1);
    return <div className="page-shell lesson-layout study">
      <aside className="lesson-sidebar">
        <Link className="back-link" href="/#curriculum">← 学习路径</Link>
        <strong>第 {lesson.order} 课 · {lesson.title}</strong>
        <LessonContents sections={sections} />
        <div className="sidebar-note">预备知识<br />TypeScript 基础、Promise、JSON</div>
      </aside>
      <article className="lesson-article">
        <header className="study-header">
          <h1>{lesson.title}</h1>
          <p className="article-lead">{lesson.description}</p>
          <div className="study-links">
            <Link href={`/playground/${traceId}/`}>查看运行回放</Link>
            <Link href={`/diff/${lesson.id}/`}>查看本课 Diff</Link>
            <span>{guide.course.source.tag} · 只读演示</span>
          </div>
        </header>
        {lesson.id === "lesson-01" && <FirstLoop guide={guide} />}
        <div className="prose"><Article components={studyComponents(guide)} /></div>
        {next && <nav className="study-next" aria-label="继续学习">
          <Link href={`/learn/${next.slug}/`}>下一课 · {next.title} →</Link>
        </nav>}
      </article>
    </div>;
  }
  return <div className="page-shell lesson-layout"><aside className="lesson-sidebar"><Link className="back-link" href="/">← 学习路径</Link><p className="eyebrow">第{lesson.order}课 / {String(lesson.order).padStart(2, "0")}</p><strong>{lesson.title}</strong><nav aria-label="本课目录">{sections.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav><div className="sidebar-note">需要基础<br />TypeScript · Promise<br />JSON · 函数调用</div></aside>
    <article className="lesson-article"><p className="eyebrow">{String(lesson.order).padStart(2, "0")} / {lesson.slug}</p><h1>{lesson.title}</h1><p className="article-lead">{lesson.description}</p><div className="article-meta"><span>阅读与实践约 20 分钟</span><span>第{lesson.order}课 · {lesson.order === 6 ? "只读子任务 · 确认记忆" : lesson.order === 5 ? "只读扩展演示" : lesson.order === 4 ? "只读上下文演示" : lesson.order >= 3 ? "受控写入" : "只读工具"}</span><span>开发预览</span></div>
    <Link href={`/playground/${traceId}/`} className="replay-callout"><span><strong>把一次运行展开来看</strong><small>从模型请求，到工具结果，再回到下一轮。</small></span><span>查看运行回放 ↗</span></Link>
    <p><Link className="text-link" href={`/diff/${lesson.id}/`}>查看本课 Diff →</Link></p>
    <div className="prose"><Article /></div>
    {lesson.traceIds.includes("lesson-03-denied") ? <Link className="button secondary" href="/playground/lesson-03-denied/">检查写入被拒绝的回放</Link> : null}
    {lesson.order === 6 ? <nav aria-label="本课更多回放"><p><Link className="text-link" href="/playground/lesson-06-next-session/">检查新会话的已确认记忆</Link></p><p><Link className="text-link" href="/playground/repo-review-scripted/">检查 repo-review 完整回放</Link></p><p><Link className="text-link" href="/playground/repo-review-denied/">检查 repo-review 拒绝回放</Link></p></nav> : null}
    <div className="lesson-end"><span className="eyebrow">本课能力边界</span><p>{lesson.order === 1 ? "你已经接上读取工具与终止条件。下一课将把工具注册和参数校验集中管理，再继续加入权限与计划。" : lesson.order === 2 ? "你已经把工具接入统一注册与事件记录。下一课将把写入副作用交给权限与计划。" : lesson.order === 3 ? "你已经把计划和具体写入分开审批。下一课会管理逐渐增长的上下文，并保留每次请求的独立快照。" : lesson.order === 4 ? "你已经分开管理完整历史与请求工作集。下一课接入按需技能和宿主钩子，资料与扩展都不能扩大权限。" : lesson.order === 5 ? "你已经分清按需技能与宿主钩子。下一课加入只读子任务和确认后的记忆，继续遵守预算与权限边界。" : "你已经完成六课内核。可继续对照固定版本代码与课程 Diff；完整案例页面与发布验收将按计划补齐。"}</p><Link className="button secondary" href={`/playground/${traceId}/`}>检查本课运行记录 →</Link></div>
    </article></div>;
}

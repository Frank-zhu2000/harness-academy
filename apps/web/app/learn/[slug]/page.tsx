import Link from "next/link";
import { notFound } from "next/navigation";
import FirstLesson from "../../../../../content/lessons/01-minimal-loop.mdx";
import { loadCurriculum, loadLesson } from "../../../lib/content.js";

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
  if (slug !== "minimal-loop") notFound();
  const { lesson } = await loadLesson(slug);
  return <div className="page-shell lesson-layout"><aside className="lesson-sidebar"><Link className="back-link" href="/">← 学习路径</Link><p className="eyebrow">第一课 / 01</p><strong>最小循环</strong><nav aria-label="本课目录"><a href="#goals">你将学到</a><a href="#loop">循环如何工作</a><a href="#context">检查请求上下文</a><a href="#practice">本地复现</a><a href="#exercise">练习与自检</a></nav><div className="sidebar-note">需要基础<br />TypeScript · Promise<br />JSON · 函数调用</div></aside>
    <article className="lesson-article"><p className="eyebrow">01 / Minimal loop</p><h1>{lesson.title}</h1><p className="article-lead">{lesson.description}</p><div className="article-meta"><span>阅读与实践约 20 分钟</span><span>第一课 · 只读文件</span><span>开发预览</span></div>
    <Link href="/playground/lesson-01-scripted/" className="replay-callout"><span><strong>把一次运行展开来看</strong><small>从模型请求，到文件结果，再回到下一轮。</small></span><span>查看运行回放 ↗</span></Link>
    <div className="prose"><FirstLesson /></div>
    <div className="lesson-end"><span className="eyebrow">本课能力边界</span><p>你已经接上读取工具与终止条件。下一课将把工具注册和参数校验集中管理，再继续加入权限与计划。</p><Link className="button secondary" href="/playground/lesson-01-scripted/">检查本课运行记录 →</Link></div>
    </article></div>;
}

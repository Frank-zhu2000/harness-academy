import Link from "next/link";
import { notFound } from "next/navigation";
import { CourseDiff } from "../../../components/player/CourseDiff.js";
import { loadCurriculum } from "../../../lib/content.js";

export const dynamicParams = false;
export async function generateStaticParams() { return (await loadCurriculum()).lessons.map(lesson => ({ lessonId: lesson.id })); }
export async function generateMetadata({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  const lesson = (await loadCurriculum()).lessons.find(entry => entry.id === lessonId);
  return { title: `${lesson?.title ?? "课程"}代码变化` };
}
export default async function DiffPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  const curriculum = await loadCurriculum();
  const lesson = curriculum.lessons.find(entry => entry.id === lessonId);
  if (!lesson) notFound();
  const previous = curriculum.lessons.find(entry => entry.order === lesson.order - 1);
  return <div className="page-shell diff-page"><Link className="back-link" href={`/learn/${lesson.slug}/`}>← 返回{lesson.title}</Link><p className="eyebrow">第{lesson.order}课 / 章节 Diff</p><h1>{lesson.title}：代码变化</h1><p>比较 {previous ? `course-v1-${String(previous.order).padStart(2, "0")}` : "course-v1-base"} 与本课固定版本。源码与差异均从静态课程包读取。</p><CourseDiff lessonId={lessonId} /></div>;
}

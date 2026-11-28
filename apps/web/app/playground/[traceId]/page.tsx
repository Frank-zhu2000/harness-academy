import Link from "next/link";
import { notFound } from "next/navigation";
import { loadCurriculum } from "../../../lib/content.js";
import { TracePlayer } from "../../../components/player/TracePlayer.js";

export const dynamicParams = false;
export const metadata = { title: "第一课运行回放" };
export async function generateStaticParams() {
  return (await loadCurriculum()).lessons.flatMap(lesson => lesson.traceIds.map(traceId => ({ traceId })));
}
export default async function PlaygroundPage({ params }: { params: Promise<{ traceId: string }> }) {
  const { traceId } = await params;
  const lesson = (await loadCurriculum()).lessons.find(entry => entry.traceIds.includes(traceId));
  if (!lesson) notFound();
  return <div className="page-shell playground-page"><Link href={`/learn/${lesson.slug}/`} className="back-link">← 返回第一课</Link><div className="playground-heading"><div><p className="eyebrow">第一课 / 运行记录检查台</p><h1>一次读取，展开来看。</h1><p>沿着调用与结果，检查最小循环如何把需求送回模型。</p></div><div className="capture-caption"><span className="capture-label"><span className="status-dot" />确定性演示 · 真实内核执行</span><span className="draft-label">开发预览 · 代码版本尚未固定</span></div></div><TracePlayer key={traceId} traceId={traceId} /></div>;
}

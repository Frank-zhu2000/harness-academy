import Link from "next/link";
import { loadGlossary } from "../../lib/content.js";

export const metadata = { title: "术语表", description: "查询 Harness、工具调用、请求快照等课程术语。" };

export default async function GlossaryPage() {
  const glossary = await loadGlossary();

  return <div className="page-shell editorial-page">
    <header className="editorial-header">
      <Link href="/#curriculum" className="back-link">← 返回学习路径</Link>
      <p className="eyebrow">课程索引 / 术语</p>
      <h1>术语表</h1>
      <p className="editorial-lead">先用一句话弄清概念，再回到介绍这个机制的课程。</p>
    </header>
    <dl className="editorial-glossary">
      {glossary.map(entry => <div key={entry.id} id={entry.id}>
        <dt>{entry.term}</dt>
        <dd>
          <p>{entry.definition}</p>
          <ul className="editorial-course-links" aria-label={entry.term + "相关课程"}>
            {entry.lessons.map(lesson => <li key={lesson.id}>
              <Link href={"/learn/" + lesson.slug + "/"} className="editorial-link">{lesson.title}</Link>
            </li>)}
          </ul>
        </dd>
      </div>)}
    </dl>
  </div>;
}

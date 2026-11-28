import Link from "next/link";

export default function NotFound() {
  return <div className="page-shell empty-page"><p className="eyebrow">404 / 没有找到</p><h1>这一页还没有接上。</h1><p>请从学习路径打开已完成的课程和运行回放。</p><Link href="/" className="button primary">返回学习路径 →</Link></div>;
}

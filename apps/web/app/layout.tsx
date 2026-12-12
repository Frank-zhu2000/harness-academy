import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { assetPath } from "../lib/paths.js";
import "../styles/globals.css";
import "../styles/editorial.css";

export const metadata: Metadata = {
  icons: { icon: { url: assetPath("/academy.svg"), type: "image/svg+xml" } },
  title: { default: "Harness Academy · 把 Agent 的运行过程看清楚", template: "%s · Harness Academy" },
  description: "面向中文开发者的 Coding Agent 教程。从最小循环开始，检查工具、权限与上下文如何协作。",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="zh-CN"><body>
    <a href="#main" className="skip-link">跳到正文</a>
    <header className="site-header"><div className="header-inner">
      <Link href="/" className="brand" aria-label="Harness Academy 首页"><span className="brand-mark" aria-hidden="true">h<span>_</span></span><span>Harness <b>Academy</b></span></Link>
      <nav aria-label="主导航"><Link href="/#curriculum">学习路径</Link><Link href="/learn/minimal-loop/">第一课</Link><Link href="/playground/lesson-01-scripted/">运行回放 <span aria-hidden="true">↗</span></Link></nav>
      <span className="preview-label">课程建设中</span>
    </div></header>
    <main id="main">{children}</main>
    <footer className="site-footer">
      <span>Harness Academy</span><p>读源码，检查轨迹，亲手复现。</p>
      <nav className="editorial-footer-links" aria-label="补充阅读">
        <Link href="/#cases" className="editorial-link">查看案例</Link>
        <Link href="/glossary/" className="editorial-link">术语表</Link>
        <Link href="/about/" className="editorial-link">关于</Link>
      </nav>
      <span>中文开发者的 Agent 实验教材</span>
    </footer>
  </body></html>;
}

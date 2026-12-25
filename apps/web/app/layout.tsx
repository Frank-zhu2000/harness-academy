import Link from "next/link";
import { PredictionVisit } from "../components/lesson/PredictionVisit.js";
import { Masthead } from "../components/Masthead.js";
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
  return (
    <html lang="zh-CN">
      <body>
        <a href="#main" className="skip-link">
          跳到正文
        </a>
        <Masthead />
        <main id="main">
          <PredictionVisit>{children}</PredictionVisit>
        </main>
        <footer className="site-footer measure">
          <span>Harness Academy</span>
          <p>读源码，检查轨迹，亲手复现。</p>
          <nav className="editorial-footer-links" aria-label="补充阅读">
            <Link prefetch={false} href="/#cases" className="editorial-link">
              查看案例
            </Link>
            <Link prefetch={false} href="/glossary/" className="editorial-link">
              术语表
            </Link>
            <Link prefetch={false} href="/about/" className="editorial-link">
              关于
            </Link>
          </nav>
          <span>中文开发者的 Agent 实验教材</span>
        </footer>
      </body>
    </html>
  );
}

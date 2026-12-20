"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMark, Icon } from "./Marks.js";

export function Masthead() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const path = usePathname();
  useEffect(() => {
    setOpen(false);
  }, [path]);
  return (
    <header
      className="mast measure"
      onKeyDown={event => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Link
        prefetch={false}
        href="/"
        aria-label="Harness Academy 首页"
        className="wordmark"
        onClick={() => setOpen(false)}
      >
        <BrandMark />
        <span>Harness Academy</span>
      </Link>
      <span className="preview-label">六课已开放</span>
      <button
        ref={toggle}
        id="openNav"
        aria-label={open ? "收起导航" : "展开导航"}
        aria-expanded={open}
        aria-controls="site-nav"
        onClick={() => setOpen(!open)}
      >
        <Icon name={open ? "close" : "menu"} />
      </button>
      <nav id="site-nav" aria-label="主导航" onClick={() => setOpen(false)}>
        <Link prefetch={false} href="/#curriculum">
          学习路径
        </Link>
        <Link prefetch={false} href="/playground/lesson-01-scripted/">
          运行回放
        </Link>
        <Link prefetch={false} href="/#cases">
          案例
        </Link>
        <Link prefetch={false} href="/glossary/">
          术语表
        </Link>
        <Link prefetch={false} href="/about/">
          关于
        </Link>
        <a className="git" href="https://github.com/Frank-zhu2000/harness-academy" rel="noopener" target="_blank">
          GitHub <Icon name="diagonal" />
        </a>
      </nav>
    </header>
  );
}

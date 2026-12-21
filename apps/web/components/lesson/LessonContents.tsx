"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { rememberReading } from "../../lib/study-progress.js";
import { two } from "../../lib/edition.js";
import { Icon } from "../Marks.js";

export function LessonContents({ slug, sections }: { slug: string; sections: Array<[string, string]> }) {
  const [active, setActive] = useState(0);
  const [opened, setOpened] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const headings = sections.map(([id]) => document.getElementById(id));
    let last = "";
    const update = () => {
      let index = 0;
      headings.forEach((heading, i) => {
        if (heading && heading.getBoundingClientRect().top <= 105) index = i;
      });
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 3) index = headings.length - 1;
      setActive(index);
      const section = sections[index]?.[0];
      if (section && last !== section) {
        last = section;
        rememberReading(slug, section);
      }
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [slug, sections]);
  return (
    <div
      className="contents"
      onKeyDown={e => {
        if (e.key === "Escape") {
          setOpened(false);
          toggle.current?.focus();
        }
      }}
      onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpened(false);
      }}
    >
      <button
        ref={toggle}
        aria-expanded={opened}
        aria-controls="rail"
        id="toggle"
        onClick={() => {
          if (!opened) toggle.current?.scrollIntoView({ block: "start" });
          setOpened(!opened);
        }}
      >
        <Icon name="list" />
        <span>展开本课目录</span>
        <span id="current">
          {two(active + 1)} {sections[active]?.[1]}
        </span>
        <Icon name="chevron" />
      </button>
      <div className="rail-top">
        <strong>本课目录</strong>
        <span id="page-count">
          {two(active + 1)} / {two(sections.length)}
        </span>
      </div>
      <div className="strut">
        <div id="progress" style={{ width: ((active + 1) * 100) / sections.length + "%" }} />
      </div>
      <nav id="rail" aria-label="本课目录">
        {sections.map(([id, label], i) => (
          <Link
            key={id}
            href={"#" + id}
            aria-current={active === i ? "location" : undefined}
            onClick={() => setOpened(false)}
          >
            <span>{two(i + 1)}</span>
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

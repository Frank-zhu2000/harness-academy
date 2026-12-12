"use client";

import { useEffect, useRef, useState } from "react";

export function LessonContents({ sections }: { sections: Array<[string, string]> }) {
  const [active, setActive] = useState(sections[0]?.[0]);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const headings = sections.map(([id]) => document.getElementById(id)).reverse();
    const update = () => {
      const current = headings.find(heading => heading && heading.getBoundingClientRect().top <= 150);
      setActive(current?.id ?? sections[0]?.[0]);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [sections]);

  const contents = <nav aria-label="本课目录">
    {sections.map(([id, label], index) => <a key={id} href={`#${id}`} aria-current={id === active ? "location" : undefined}
      onClick={() => { if (menu.current) menu.current.open = false; }}>
      <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>{label}
    </a>)}
  </nav>;
  return <>
    {contents}
    <details className="mobile-contents" ref={menu}><summary>展开本课目录</summary>{contents}</details>
  </>;
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { replayUrl, two } from "../../lib/edition.js";
import { StudyProgress } from "../StudyProgress.js";
import type { RecordingSummary } from "../StudyProgress.js";
import { Plate, Icon } from "../Marks.js";

interface Chapter {
  title: string;
  traceId: string;
  total: number;
  note: string;
  id: string;
  slug: string;
  step: number;
  art: { lead: string; alt: string; left: string; right: string };
}

export function Library({ chapters, recordings }: { chapters: Chapter[]; recordings: RecordingSummary[] }) {
  const [active, setActive] = useState(0);
  return (
    <section id="curriculum" className="measure curriculum" aria-labelledby="lesson-list">
      <h2 id="lesson-list" tabIndex={-1}>
        六课，逐步接上运行机制。
      </h2>
      <StudyProgress lessons={chapters} recordings={recordings} />
      <ol className="index-list">
        {chapters.map((chapter, i) => (
          <li key={chapter.slug} className={active === i ? "current" : ""}>
            <div
              className="chapter-row"
              onPointerEnter={event => {
                if (event.pointerType === "mouse") setActive(i);
              }}
            >
              <span>{two(i + 1)}</span>
              <h3>
                <Link prefetch={false} href={"/learn/" + chapter.slug + "/"} onFocus={() => setActive(i)}>
                  {chapter.title}
                </Link>
              </h3>
              <button
                aria-label={"预览" + chapter.title + " · " + chapter.total + " 步"}
                aria-expanded={active === i}
                aria-controls={chapter.id}
                onClick={() => setActive(i)}
              >
                {chapter.total} 步 <Icon name="chevron" />
              </button>
            </div>
            <div className="folio" hidden={active !== i} id={chapter.id}>
              <div className="folio-head">
                <span>FIG. {two(i + 1)}</span>
                <Link prefetch={false} href={"/learn/" + chapter.slug + "/#changes"}>
                  本课变化 <Icon name="arrow" />
                </Link>
              </div>
              <Plate name={chapter.id} alt={chapter.art.alt} />
              <div className="folio-key">
                <span>{chapter.art.left}</span>
                <span>{chapter.art.right}</span>
              </div>
              <strong>{chapter.art.lead}</strong>
              <p>{chapter.note}</p>
              <div className="folio-links">
                <Link prefetch={false} className="primary" href={"/learn/" + chapter.slug + "/"}>
                  进入第 {two(i + 1)} 课 <Icon name="arrow" />
                </Link>
                <Link prefetch={false} href={replayUrl(chapter.traceId, chapter.step)}>
                  回放第 {two(chapter.step)} 步 <Icon name="diagonal" />
                </Link>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <Link prefetch={false} className="check-entry" href="/self-check/">
        <strong>课后自测</strong>三道判断，换个情境再试一次 <Icon name="arrow" />
      </Link>
      <Link prefetch={false} className="check-entry" href="/first-harness/">
        <strong>毕业项目</strong>亲手搭建第一个 Harness <Icon name="arrow" />
      </Link>
      <Link prefetch={false} className="check-entry" href="/challenges/">
        <strong>开发挑战</strong>修好查询、审批和记忆加载 <Icon name="arrow" />
      </Link>
      <Link prefetch={false} className="check-entry" href="/handoff/">
        <strong>独立构建挑战</strong>写一个值班交接助手 <Icon name="arrow" />
      </Link>
      <Link prefetch={false} className="check-entry" href="/fault-lab/">
        <strong>故障注入实验室</strong>预判六类故障，对照修复前后 <Icon name="arrow" />
      </Link>
    </section>
  );
}

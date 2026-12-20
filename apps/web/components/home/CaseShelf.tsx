"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Icon, Plate } from "../Marks.js";
import { replayUrl, two } from "../../lib/edition.js";
import type { CaseRecord } from "../../lib/case-evidence.js";

type Variant = Pick<CaseRecord, "mode" | "id" | "count" | "requests"> & {
  seq: number;
  title: string;
  text: string;
  raw: string;
};
interface Entry {
  title: string;
  id: string;
  variants: Variant[];
}
const modes = ["脚本允许", "脚本拒绝", "真实录制"];

function Example({ entry, index }: { entry: Entry; index: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = entry.variants[index];
  if (!selected) throw new Error("案例分支不存在");
  const path = "/cases/" + entry.id + "/";
  return (
    <article>
      <Plate name={selected.id} alt="" />
      <div className="case-meta">
        <span>
          {selected.count} 步 · {selected.requests} 次请求
        </span>
        <button onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
          结果原文 <Icon name="diagonal" />
        </button>
      </div>
      <h3>
        <Link prefetch={false} href={path + (index ? "?branch=" + selected.mode : "")}>
          {entry.title}
        </Link>
      </h3>
      <p>{selected.text}</p>
      <div className="case-links">
        <Link prefetch={false} href={replayUrl(selected.id, selected.seq)}>
          回放第 {two(selected.seq)} 步 <Icon name="diagonal" />
        </Link>
        <Link prefetch={false} href={path + (index ? "?branch=" + selected.mode : "")}>
          案例详情 <Icon name="arrow" />
        </Link>
      </div>
      <dialog ref={dialog} aria-label={entry.title + "结果原文"}>
        <div>
          <strong>{selected.title}</strong>
          <button onClick={() => dialog.current?.close()} aria-label="关闭">
            <Icon name="close" />
          </button>
        </div>
        <pre tabIndex={0}>{selected.raw}</pre>
        <Link prefetch={false} href={replayUrl(selected.id, selected.seq)}>
          查看完整记录 <Icon name="arrow" />
        </Link>
      </dialog>
    </article>
  );
}

export function CaseShelf({ cases }: { cases: Entry[] }) {
  const [index, setIndex] = useState(0);
  return (
    <section className="measure shelf" id="cases" aria-labelledby="case-intros">
      <div className="shelf-bar">
        <h2 id="case-intros">案例导读</h2>
        <div className="variants">
          {modes.map((mode, i) => (
            <button key={mode} aria-pressed={index === i} onClick={() => setIndex(i)}>
              {mode}
            </button>
          ))}
        </div>
      </div>
      <div className="examples">
        {cases.map(entry => (
          <Example key={entry.id} entry={entry} index={index} />
        ))}
      </div>
    </section>
  );
}

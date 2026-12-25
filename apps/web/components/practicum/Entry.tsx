import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../Marks.js";
import { two, replayUrl } from "../../lib/edition.js";
import { practicumTrace, recordTitle } from "../../lib/practicum.js";
import type { RecordRow } from "../../lib/practicum.js";

export function Replay({ step, label }: { step: number; label?: string }) {
  const text = label ?? "第 " + step + " 步";
  return (
    <Link
      className="replay"
      prefetch={false}
      href={replayUrl(practicumTrace, step)}
      target="_blank"
      rel="noopener"
      aria-label={text + "，第 " + step + " 步完整回放，新窗口"}
    >
      {text} <Icon name="diagonal" />
    </Link>
  );
}

function Original({ label, raw }: { label: string; raw: unknown }) {
  return (
    <details
      className="raw"
      onToggle={e => {
        const box = e.currentTarget;
        const list = box.closest("#log");
        if (!box.open || !list) return;
        const bounds = list.getBoundingClientRect();
        const content = box.getBoundingClientRect();
        const delta = content.bottom - Math.min(window.innerHeight, bounds.bottom) + 20;
        if (delta <= 0) return;
        // 只滚动超出可见范围的部分，保留快照标题与可操作的上一行。
        const tabs = document.querySelector("#work .switch");
        if (tabs?.clientHeight)
          window.scrollBy(0, Math.max(0, Math.min(delta, content.top - tabs.clientHeight - 10)));
        else list.scrollTop += Math.max(0, Math.min(delta, content.top - bounds.top - 12));
      }}
    >
      <summary>{label}</summary>
      <pre tabIndex={0} className={label === "请求快照" ? "raw-snapshot" : "raw-event"}>
        {JSON.stringify(raw, null, 2)}
      </pre>
    </details>
  );
}

function Excerpt({ text }: { text: string }) {
  const ref = useRef<HTMLPreElement>(null);
  const [scrollable, setScrollable] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setScrollable(el.scrollHeight > el.clientHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <pre ref={ref} tabIndex={scrollable ? 0 : undefined}>
      {text}
    </pre>
  );
}

interface Props {
  row: RecordRow;
  expanded: boolean;
  pinned: boolean;
  searching: boolean;
  guided: boolean;
  toggle: () => void;
  cite: () => void;
  jump: (n: number) => void;
}
export function Entry({ row, expanded, pinned, searching, guided, toggle, cite, jump }: Props) {
  const { event, actor, title, failed, kind, text, related, snapshot } = row;
  const n = event.seq;
  const reveal = guided || expanded;
  return (
    <div className={reveal && failed ? "entry failed" : "entry"} id={"entry-" + n} data-seq={n}>
      <div className="eventHead">
        <button
          className="open"
          id={"open-" + n}
          onClick={toggle}
          aria-expanded={expanded}
          aria-controls={"detail-" + n}
        >
          <span className="number">{two(n)}</span>
          <i />
          <span className="title">
            {recordTitle(row, guided)}
            {guided && searching && failed && <small>工具报错</small>}
          </span>
          <Icon name="chevron" />
        </button>
        <button
          className="cite"
          id={"cite-" + n}
          onClick={cite}
          aria-label={(pinned ? "已引用，撤销引用" : "引用") + "第 " + n + " 步"}
          aria-pressed={pinned}
        >
          <Icon name={pinned ? "done" : "add"} />
          <span>{pinned ? "已引用" : "引用"}</span>
        </button>
      </div>
      <div className="eventDetail" id={"detail-" + n} hidden={!expanded}>
        <div className={failed ? "excerpt error" : "excerpt"}>
          <div className="meta">
            {!guided && expanded ? title : actor}
            <code>{kind}</code>
          </div>
          {expanded && <Excerpt text={text} />}
        </div>
        <div className="eventLinks">
          {related !== undefined && (
            <button className="related" onClick={() => jump(related)}>
              {event.type === "tool.finished" ? "调用" : "申请"} {two(related)} <Icon name="arrow" />
            </button>
          )}
          <Replay step={n} label="查看回放" />
        </div>
        {expanded && (
          <div className="originals">
            <Original label="事件原文" raw={event} />
            {snapshot && <Original label="请求快照" raw={snapshot} />}
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import type { LessonNotes, PublicTrace } from "@harness/contracts";
import { replayUrl, two } from "../../lib/edition.js";
import { Icon, Plate } from "../Marks.js";

const routes = ["input", "context", "call", "call", "return", "both", "answer", "finish"];
const actors = [2, 0, 0, 1, 1, 2, 0, 0];
const names = ["模型", "工具", "上下文"];

// 不在首页空闲时下载课文。给键盘或鼠标短暂经过入口留出取消时间。
function FirstLessonLink() {
  const [prepare, setPrepare] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => window.clearTimeout(timer.current);
  function waitForIntent() {
    cancel();
    timer.current = window.setTimeout(() => setPrepare(true), 150);
  }
  useEffect(() => cancel, []);
  return (
    <Link
      prefetch={prepare ? null : false}
      href="/learn/minimal-loop/"
      className="primary"
      onPointerEnter={e => {
        if (e.pointerType === "mouse") waitForIntent();
      }}
      onPointerLeave={cancel}
      onFocus={e => {
        if (e.currentTarget.matches(":focus-visible")) waitForIntent();
      }}
      onBlur={cancel}
      onClick={cancel}
    >
      开始第一课 <Icon name="arrow" />
    </Link>
  );
}

export function Cover({
  trace,
  notes,
  children,
}: {
  trace: {
    id: string;
    events: Pick<PublicTrace["events"][number], "seq" | "type">[];
    snapshots: Pick<PublicTrace["snapshots"][number], "messages">[];
  };
  notes: LessonNotes["steps"];
  children: ReactNode;
}) {
  const hero = useRef<HTMLDivElement>(null);
  useEffect(() => {
    hero.current?.dispatchEvent(new Event("academy:ready", { bubbles: true }));
  }, []);
  const [cursor, select] = useState(4);
  const [running, run] = useState(false);
  const [pair, compare] = useState(0);
  const jump = (n: number) => {
    run(false);
    select(n);
    compare(n < 5 ? 0 : 1);
  };
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => {
      const n = cursor + 1;
      if (n === notes.length - 1) run(false);
      select(n);
      compare(n < 5 ? 0 : 1);
    }, 4000);
    const stop = () => {
      if (document.hidden) run(false);
    };
    const watcher = new IntersectionObserver(([target]) => {
      if (!target?.isIntersecting) run(false);
    });
    if (hero.current) watcher.observe(hero.current);
    document.addEventListener("visibilitychange", stop);
    return () => {
      watcher.disconnect();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [cursor, running, notes.length]);
  const event = trace.events[cursor],
    note = notes[cursor],
    snapshot = trace.snapshots[pair];
  if (!event || !note || !snapshot) throw new Error("首页演示缺少事件或快照");
  const snippets = [
    "读取 request.md，概括需求。",
    "system  +  user",
    'read_file({ path: "request.md" })',
    "read_file  →  request.md",
    trace.snapshots[1]?.messages[3]?.content.split("\n")[0],
    "system · user · assistant · tool",
    "已读取 request.md。",
    "completed",
  ];
  const last = cursor === notes.length - 1;
  return (
    <>
      <div className="hero">
        <div className="measure cover-head">
          <div>
            <p className="imprint">交互式工程手册 / CODING AGENT</p>
            <h1>
              拆开一次 <em>Agent</em> 运行过程。
            </h1>
          </div>
          <div className="cover-actions">
            <FirstLessonLink />
            <Link prefetch={false} href="/#curriculum" className="mobile-path">
              学习路径 <Icon name="chevron" />
            </Link>
          </div>
        </div>
        <section className="stage" aria-label="第一课脚本回放">
          <div className="measure cover-grid" ref={hero}>
            <div className="silk" data-event={routes[cursor]}>
              {["base0", "call", "context", "return", "dust"].map(layer => (
                <div key={layer} className={"thread " + layer}>
                  <Plate name={"silk-" + layer} eager />
                </div>
              ))}
              <div className="flow-key" aria-hidden="true">
                <span>提出调用 →</span>
                <span>← 结果回填</span>
              </div>
              {names.map((name, i) => (
                <button
                  key={name}
                  className={"pin pin-" + i}
                  aria-pressed={actors[cursor] === i}
                  onClick={() => jump(i === 0 ? 1 : i === 1 ? 4 : 5)}
                >
                  <i />
                  <span>{name}</span>
                </button>
              ))}
              <span className="inscription" aria-hidden="true">
                FIG. 01 / AGENT LOOP
              </span>
            </div>
            <div className="demo">
              <div className="demo-meta">
                <span>第一课 · 脚本回放</span>
                <code>
                  {two(event.seq)} / {two(notes.length)}
                </code>
              </div>
              <div aria-live="polite" aria-atomic="true">
                <h2>{note.title}</h2>
                <p>{note.note}</p>
              </div>
              <div className="slip">
                <code>{event.type}</code>
                <pre>{snippets[cursor]}</pre>
              </div>
              <div className="ticks">
                {notes.map((item, i) => (
                  <button
                    key={item.eventId}
                    aria-pressed={i === cursor}
                    onClick={() => jump(i)}
                    aria-label={"第 " + (i + 1) + " 步，" + item.title}
                  >
                    <i />
                  </button>
                ))}
              </div>
              <div className="deck">
                <button
                  aria-label={running ? "暂停" : last ? "重播" : "播放"}
                  onClick={() => {
                    if (last) jump(0);
                    run(!running);
                  }}
                >
                  <Icon name={running ? "pause" : last ? "reset" : "play"} />
                </button>
                <button disabled={!cursor} aria-label="上一步" onClick={() => jump(cursor - 1)}>
                  <Icon name="arrow" />
                </button>
                <button disabled={last} aria-label="下一步" onClick={() => jump(cursor + 1)}>
                  <Icon name="arrow" />
                </button>
                <Link prefetch={false} href={replayUrl(trace.id, cursor + 1)}>
                  完整回放 <Icon name="diagonal" />
                </Link>
              </div>
            </div>
          </div>
        </section>
        <div className="measure start-link">
          <Link prefetch={false} href={replayUrl(trace.id)}>
            先看一次运行 <Icon name="diagonal" />
          </Link>
        </div>
      </div>
      {children}
      <section className="comparison" aria-labelledby="compare-title">
        <div className="measure compare-grid">
          <div>
            <h2 id="compare-title">模型看到了什么？</h2>
            <div className="variants">
              {["工具返回", "再次请求"].map((name, i) => (
                <button key={name} aria-pressed={i === pair} onClick={() => jump(i + 4)}>
                  {name}
                </button>
              ))}
            </div>
            <p>{notes[4 + pair]?.note}</p>
            <Link prefetch={false} href={replayUrl(trace.id, pair + 5)}>
              检查第 {two(pair + 5)} 步 <Icon name="arrow" />
            </Link>
          </div>
          <div className="packet">
            <div>
              第 {pair + 1} 次请求 <span>{snapshot.messages.length} 条消息</span>
            </div>
            {snapshot.messages.map(m => (
              <details key={m.id} className={m.role}>
                <summary>
                  <code>{m.role}</code>
                  <span>{m.role === "tool" ? m.toolCallId : (m.toolCalls?.[0]?.id ?? m.id)}</span>
                </summary>
                <pre>
                  {m.content}
                  {m.toolCalls && "\n" + JSON.stringify(m.toolCalls, null, 2)}
                </pre>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon, Plate } from "./Marks.js";
import { replayUrl, two } from "../lib/edition.js";
import type { CaseRecord, Decision } from "../lib/case-evidence.js";

function Evidence({ point, id }: { point: Decision; id: string }) {
  const href = (step: number) => replayUrl(id, step) + "&caseStep=" + point.seq;
  return (
    <>
      <div className="proof-head">
        <h2 id="proof-title">{point.title}</h2>
        <Link prefetch={false} id="inspect" href={href(point.seq)}>
          回放第 {two(point.seq)} 步 <Icon name="arrow" />
        </Link>
      </div>
      <div id="paper">
        <p className="reading">{point.body}</p>
        {point.targets && (
          <div className="link-list">
            {point.targets.map(r => (
              <div className="link-result" key={r.file + r.target} data-found={r.exists}>
                <div className="route">
                  <code>{r.file}</code>
                  <Icon name="arrow" />
                  <code>{r.target}</code>
                </div>
                <strong>{r.exists ? "目标存在" : "目标缺失"}</strong>
              </div>
            ))}
          </div>
        )}
        {point.kind === "memory" ? (
          <blockquote>{point.text}</blockquote>
        ) : point.kind === "deny" ? (
          <pre className="error-text">{point.text}</pre>
        ) : (
          point.text && (
            <div className="file">
              <div className="file-name">
                <code>{point.detail}</code>
                <span>{point.kind === "plan" ? "审批原文" : point.kind === "stop" ? "运行状态" : "读回内容"}</span>
              </div>
              <pre className="file-text">{point.text}</pre>
            </div>
          )
        )}
        {point.links.map(l => (
          <div key={l.step} className="reference">
            <Link prefetch={false} href={href(l.step)}>
              {l.label}
              <span>回放 · {two(l.step)} ↗</span>
            </Link>
          </div>
        ))}
      </div>
      <details id="original">
        <summary>查看事件原文</summary>
        <pre tabIndex={0} role="group" aria-label="事件原文">
          {point.raw}
        </pre>
      </details>
    </>
  );
}

export function CaseStudy({
  records,
  title,
  order,
  slug,
}: {
  records: CaseRecord[];
  title: string;
  order: number;
  slug: string;
}) {
  const [variant, choose] = useState(0);
  const [pointId, focus] = useState(0);
  const detail = useRef<HTMLElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      choose(
        Math.max(
          0,
          records.findIndex(r => r.mode === params.get("branch")),
        ),
      );
      focus(Number(params.get("point")));
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [records]);

  const current = records[variant];
  const point = current?.points.find(p => p.seq === pointId) ?? current?.points.find(p => p.seq === current.focus);
  if (!current || !point) throw new Error("案例没有可检查的结果");
  const denied = current.mode === "denied",
    hello = order === 3;
  function switchTo(index: number, seq?: number) {
    const record = records[index];
    if (!record) return;
    const target = seq ?? record.focus;
    choose(index);
    focus(target);
    const url = new URL(window.location.href);
    url.searchParams.set("branch", record.mode);
    url.searchParams.set("point", String(target));
    url.hash = "";
    window.history.replaceState(window.history.state, "", url);
    if (seq && window.matchMedia("(max-width:780px)").matches) {
      detail.current?.focus({ preventScroll: true });
      detail.current?.scrollIntoView({ block: "start" });
    }
  }
  return (
    <div className="case-study" data-mode={current.mode}>
      <header className="spread">
        <div className="intro">
          <div className="crumb">
            <Link prefetch={false} href="/#cases">
              案例 {hello ? "01" : "02"}
            </Link>
            <i />
            <Link prefetch={false} href={"/learn/" + slug + "/"}>
              相关课程 · 第 {two(order)} 课
            </Link>
          </div>
          <h1>{title}</h1>
          <p>
            {hello
              ? "从读取需求到生成 hello.ts，计划和写入各要确认一次。拒绝第二次申请会怎样？"
              : "两个只读子任务各找到一条坏链。主任务如何取得写入许可，又怎样核实修复结果？"}
          </p>
        </div>
        <figure className="illustration">
          <Plate
            name={current.id}
            eager
            alt={
              hello
                ? denied
                  ? "墨线中断，文件未写入"
                  : "笔尖写下墨线，文件已写入"
                : denied
                  ? "双环分开，修订中止"
                  : "双环相扣，文档已连通"
            }
          />
        </figure>
      </header>
      <section id="record" aria-label="案例分支与关键决定">
        <div className="modes">
          <div
            className="options"
            ref={tabs}
            role="group"
            aria-label="切换录制"
            onKeyDown={e => {
              const map: Record<string, number> = {
                ArrowRight: (variant + 1) % 3,
                ArrowLeft: (variant + 2) % 3,
                Home: 0,
                End: 2,
              };
              const index = map[e.key];
              if (index === undefined) return;
              e.preventDefault();
              switchTo(index);
              tabs.current?.querySelectorAll("button")[index]?.focus();
            }}
          >
            {["脚本允许", "脚本拒绝", "真实录制"].map((label, i) => (
              <button key={label} aria-pressed={variant === i} onClick={() => switchTo(i)}>
                {label}
              </button>
            ))}
          </div>
          <div className="info" role="status">
            <span id="status">{denied ? "写入被拒绝" : hello ? "已读回文件" : "链接核验通过"}</span>
            <span id="metrics">
              {current.count} 步 · {current.approvals} 次确认
            </span>
          </div>
        </div>
        <div className="evidence-layout">
          <section className="key">
            <h2>关键决定</h2>
            <ol id="points">
              {current.points.map(p => (
                <li key={p.seq}>
                  <button
                    aria-pressed={point.seq === p.seq}
                    aria-controls="detail"
                    onClick={() => switchTo(variant, p.seq)}
                  >
                    <span className="number">{two(p.seq)}</span>
                    <span className="label">
                      <strong>{p.label}</strong>
                      <span>{p.detail}</span>
                    </span>
                    <span className="caret" aria-hidden="true">
                      <Icon name="arrow" />
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
          <section id="detail" ref={detail} tabIndex={-1} aria-labelledby="proof-title">
            <Evidence key={current.id + point.seq} point={point} id={current.id} />
          </section>
        </div>
        <div className="ribbon">
          <details>
            <summary>录制信息</summary>
            <p>
              {current.capture.modelLabel} ·{" "}
              {new Date(current.capture.recordedAt).toISOString().slice(0, 19).replace("T", " ")} UTC
            </p>
            <code>{current.source}</code>
          </details>
          <Link prefetch={false} className="link" href={replayUrl(current.id, 1)}>
            从头回放 <Icon name="arrow" />
          </Link>
        </div>
      </section>
    </div>
  );
}

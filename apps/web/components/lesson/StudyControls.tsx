"use client";

import Link from "next/link";
import { useState } from "react";
import type { LessonNotes } from "@harness/contracts";

type Excerpt = LessonNotes["excerpts"][number];
type Question = LessonNotes["questions"][number];

export function CodeReading({ excerpt, source, filename, version }: {
  excerpt: Excerpt; source: string; filename: string; version: string;
}) {
  const [full, setFull] = useState(false);
  const lines = source.trimEnd().split(/\r?\n/u);
  const start = full ? 1 : excerpt.from;
  const end = full ? lines.length : excerpt.to;
  const highlights = new Set(excerpt.annotations.map(item => item.line));
  return <figure className="reading" data-testid={`excerpt-${excerpt.anchorId}`}>
    <figcaption><code>{filename}</code><span>{version}</span></figcaption>
    <pre role="region" tabIndex={0} aria-label={`${filename} 第 ${start} 到 ${end} 行`}><code>{lines.slice(start - 1, end).map((line, index) => {
      const number = start + index;
      return <span key={number} className="reading-line" data-line-number={number} data-marked={highlights.has(number)}>
        <span aria-hidden="true">{number}</span>{line}{"\n"}
      </span>;
    })}</code></pre>
    <div className="reading-tools">
      <button type="button" aria-pressed={full} onClick={() => setFull(value => !value)}>{full ? "只看选段" : "查看文件全文"}</button>
      <details><summary>逐行讲解</summary>
        <dl>{excerpt.annotations.map(({ line, note }) =>
          <div key={line}><dt>第 {line} 行</dt><dd>{note}</dd></div>)}</dl>
      </details>
    </div>
  </figure>;
}

export function Prediction({ question, traceId }: { question: Question; traceId: string }) {
  const [choice, setChoice] = useState<number | null>(null);
  const answer = choice === null ? undefined : question.options[choice];
  return <fieldset className="prediction" data-testid={`exercise-${question.id}`}>
    <legend>{question.prompt}</legend>
    {question.options.map((option, index) => <button type="button" key={option.text} aria-pressed={choice === index}
      onClick={() => setChoice(index)}>
      <span>{String.fromCharCode(65 + index)}</span>{option.text}
    </button>)}
    <div role="status" data-correct={answer?.correct}>
      {answer && <><strong>{answer.correct ? "答对了" : "再想一想"}</strong> {answer.feedback}
        <Link href={`/playground/${traceId}/?step=${question.step}`}>去第 {question.step} 步核对</Link></>}
    </div>
  </fieldset>;
}

export interface Moment {
  step: number;
  title: string;
  note: string;
  messages: number;
  tool: boolean;
}

export function LoopDiagram({ moments, traceId, label }: { moments: Moment[]; traceId: string; label: string }) {
  const [index, setIndex] = useState(0);
  const selected = moments[index];
  if (!selected) return null;
  return <div className="loop-study" role="group" aria-label={label}>
    <div className="loop-track">
      {moments.map(({ step, title, tool }, position) =>
        <button key={step} type="button" aria-pressed={position === index} data-tool={tool} onClick={() => setIndex(position)}>
          <span>{String(step).padStart(2, "0")}</span>
          <strong>{title}</strong>
        </button>)}
    </div>
    <div className="loop-observation" aria-live="polite">
      <p>{selected.note}</p>
      <div><span>请求快照 · {selected.messages} 条消息</span>
        <Link href={`/playground/${traceId}/?step=${selected.step}`}>打开第 {selected.step} 步</Link>
      </div>
    </div>
  </div>;
}

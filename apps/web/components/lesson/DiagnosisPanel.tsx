"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Diagnosis } from "../../lib/diagnoses.js";
import { replayUrl, two } from "../../lib/edition.js";
import { Icon } from "../Marks.js";

export function DiagnosisPanel({ item, number }: { item: Diagnosis; number: number }) {
  const [selected, select] = useState<number | null>(null);
  const first = useRef<HTMLButtonElement>(null);
  const answer = selected === null ? undefined : item.choices[selected];
  const title = "diagnosis-" + item.id;
  const source = item.source;

  return (
    <div id={title} className="diagnosis" role="region" aria-labelledby={title + "-heading"}>
      <div className="diagnosis-label">
        <span>
          诊断练习 <b>{two(number)}</b>
        </span>
        <span>先判断，再查证</span>
      </div>
      <h3 id={title + "-heading"}>{item.title}</h3>
      <p>{item.observation}</p>
      <div className="choices" role="group" aria-label="选择最符合记录的解释">
        {item.choices.map((choice, index) => (
          <button
            type="button"
            key={choice.text}
            ref={index === 0 ? first : undefined}
            aria-pressed={selected === index}
            onClick={() => select(index)}
          >
            <span>{String.fromCharCode(65 + index)}</span>
            {choice.text}
          </button>
        ))}
      </div>
      <div role="status" aria-atomic="true" data-pass={answer?.correct}>
        {answer && (
          <>
            <strong>{answer.correct ? "判断正确" : "再查一处"}</strong> {answer.feedback}
          </>
        )}
      </div>
      {answer && (
        <div className="diagnosis-result">
          <div className="diagnosis-header">
            <strong>沿记录核对</strong>
            <span>回放在新标签页打开</span>
          </div>
          <ol>
            {item.evidence.map(entry => (
              <li key={entry.traceId + "-" + entry.step}>
                <Link prefetch={false} href={replayUrl(entry.traceId, entry.step)} target="_blank" rel="noopener">
                  {entry.mode === "live" ? "真实" : "脚本"} · 第 {two(entry.step)} 步 <Icon name="diagonal" />
                  <span className="sr">{entry.label}，在新标签页查看回放</span>
                </Link>
                <div>
                  <strong>{entry.label}</strong>
                  <p>{entry.detail}</p>
                </div>
              </li>
            ))}
          </ol>
          <details className="diagnosis-source">
            <summary>
              核对源码 · {source.path.split("/").at(-1)} 第 {source.line} 行
            </summary>
            <div>
              <p>
                {source.tag} /{" "}
                <span className="source-path">
                  {source.path.slice(0, source.path.lastIndexOf("/") + 1)}
                  <wbr />
                  {source.path.split("/").at(-1)}
                </span>
              </p>
              <pre>
                <code>{source.code}</code>
              </pre>
              <p>{source.note}</p>
            </div>
          </details>
          <p className="diagnosis-next">{item.followUp}</p>
          <button
            type="button"
            className="retry-diagnosis"
            onClick={() => {
              select(null);
              first.current?.focus();
            }}
          >
            <Icon name="reset" /> 重新判断
          </button>
        </div>
      )}
    </div>
  );
}

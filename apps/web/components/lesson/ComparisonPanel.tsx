"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Comparison } from "../../lib/comparison.js";
import { replayUrl, two } from "../../lib/edition.js";
import { Icon } from "../Marks.js";

export function ComparisonPanel({ data }: { data: Comparison }) {
  const [choice, choose] = useState<number | null>(null);
  const answer = choice === null ? undefined : data.choices[choice];
  const first = useRef<HTMLButtonElement>(null);
  return (
    <section className="comparison" aria-labelledby="comparison-title">
      <div className="comparison-label">对照实验</div>
      <h3 id="comparison-title">{data.title}</h3>
      <p>{data.setup}</p>
      <div className="choices" role="group" aria-label="先预测，再核对结果">
        {data.choices.map((item, i) => (
          <button type="button" key={item.text} ref={i === 0 ? first : undefined}
            aria-pressed={choice === i} onClick={() => choose(i)}>
            <span>{String.fromCharCode(65 + i)}</span>{item.text}
          </button>
        ))}
      </div>
      <div role="status" aria-atomic="true" data-pass={answer?.correct}>
        {answer && <><strong>{answer.correct ? "判断正确" : "再想一步"}</strong> {answer.feedback}</>}
      </div>
      {answer && (
        <div className="comparison-notes">
          <strong>脚本实测 · {data.column}</strong>
          <dl>
            {data.rows.map(row => (
              <div key={row.label}><dt>{row.label}</dt><dd>{row.detail}</dd></div>
            ))}
          </dl>
          <p>{data.reading}</p>
          <p>{data.caption}</p>
          <div className="comparison-refs">
            {data.links.map(link => (
              <Link key={link.id + link.step} prefetch={false} href={replayUrl(link.id, link.step)}
                target="_blank" rel="noopener">
                <span>{two(link.step)}</span> {link.label} <Icon name="diagonal" />
                <span className="sr">在新标签页查看脚本回放</span>
              </Link>
            ))}
          </div>
          <button type="button" className="retry-diagnosis" onClick={() => {
            choose(null);
            first.current?.focus();
          }}>
            <Icon name="reset" /> 重新预测
          </button>
        </div>
      )}
    </section>
  );
}

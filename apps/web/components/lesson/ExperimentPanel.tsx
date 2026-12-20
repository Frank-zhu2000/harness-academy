"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Experiment } from "../../lib/experiments.js";
import { replayUrl, two } from "../../lib/edition.js";

export function ExperimentPanel({ experiment }: { experiment: Experiment }) {
  const [index, setIndex] = useState(0);
  const switches = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const restore = () => {
      const choice = Number(new URLSearchParams(window.location.search).get("pick"));
      setIndex(experiment.options[choice] ? choice : 0);
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [experiment]);
  const option = experiment.options[index];
  if (!option) return null;
  const longest = Math.max(...option.rows.map(row => row[2] ?? 0));
  const longText = option.raw.length > 300 || option.raw.split("\n").length > 8;
  return (
    <section id="lab" aria-label={experiment.title}>
      <h3>{experiment.title}</h3>
      <div
        role="group"
        className="switches"
        aria-label="切换观察对象"
        ref={switches}
        onKeyDown={e => {
          const size = experiment.options.length;
          const keys: Record<string, number> = {
            ArrowRight: (index + 1) % size,
            ArrowLeft: (index + size - 1) % size,
            End: size - 1,
            Home: 0,
          };
          const target = keys[e.key];
          if (target === undefined) return;
          e.preventDefault();
          setIndex(target);
          switches.current?.querySelectorAll("button")[target]?.focus();
        }}
      >
        {experiment.options.map((item, i) => (
          <button key={item.label} aria-pressed={index === i} onClick={() => setIndex(i)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className="evidence">
        <ol className={longest ? "evidence-rows scale" : "evidence-rows"}>
          {option.rows.map(([key, val, size], i) => (
            <li key={key} className={size && i === index ? "picked" : ""}>
              <span>{key}</span>
              <code>{val}</code>
              {size !== undefined && (
                <span aria-hidden="true" className="rail-size">
                  <i style={{ width: (size / longest) * 100 + "%" }} />
                  <b style={{ left: (24000 / longest) * 100 + "%" }} />
                </span>
              )}
            </li>
          ))}
        </ol>
        {longest > 0 && (
          <p className="unit">竖线标出 24,000 字符的上限。这里统计消息与工具定义的 JSON 文本长度。</p>
        )}
      </div>
      <div className="verdict">
        <div aria-live="polite" aria-atomic="true">
          <h4>{option.title}</h4>
          <p>{option.body}</p>
        </div>
        {longText ? (
          <details key={index} className="proof-more">
            <summary>展开完整文本</summary>
            <pre className="proof" tabIndex={0} role="group" aria-label="录制原文">
              {option.raw}
            </pre>
          </details>
        ) : (
          <pre className="proof">{option.raw}</pre>
        )}
      </div>
      <div className="crosslinks">
        {option.refs.map(ref => (
          <Link prefetch={false} key={ref.id + ref.step} href={replayUrl(ref.id, ref.step) + "&pick=" + index}>
            <span>{two(ref.step)}</span>
            {ref.label} ↗
          </Link>
        ))}
      </div>
    </section>
  );
}

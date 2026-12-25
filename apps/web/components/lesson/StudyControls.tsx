"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePredictionVisit } from "./PredictionVisit.js";
import { useState, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { LessonNotes, Snapshot } from "@harness/contracts";
import { Icon } from "../Marks.js";
import { rememberReplay } from "../../lib/study-progress.js";
import { replayUrl, two } from "../../lib/edition.js";

export function CommandBlock({ children }: { children: ReactNode }) {
  const body = useRef<HTMLPreElement>(null);
  const [feedback, show] = useState("");
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => show(""), 2500);
    return () => clearTimeout(timer);
  }, [feedback]);
  async function copy() {
    const block = body.current;
    if (!block) return;
    try {
      await navigator.clipboard.writeText(block.textContent ?? "");
      show("已复制");
    } catch {
      const range = document.createRange();
      range.selectNodeContents(block);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      show("已选中，请复制");
    }
  }
  return (
    <div className="sample">
      <div>
        <span>终端命令</span>
        <button
          onClick={() => {
            void copy();
          }}
        >
          <Icon name="copy" />
          复制
        </button>
      </div>
      <pre ref={body} tabIndex={0}>
        {children}
      </pre>
      <small role="status" aria-live="polite">
        {feedback}
      </small>
    </div>
  );
}

type Excerpt = LessonNotes["excerpts"][number];
type Question = LessonNotes["questions"][number];

function Tokens({ text }: { text: string }) {
  const tokens = text.split(
    /(\/\/.*|"[^"]*"|'[^']*'|\b(?:if|const|for|await|async|export|else|from|finally|try|throw|return|function|let|new|class|interface|catch|import|break|continue|type|while|of|in|true|false|null|void|undefined)\b)/g,
  );
  return (
    <span className="syntax">
      {tokens.map((token, i) =>
        i % 2 === 0 ? (
          token
        ) : (
          <span
            key={i}
            className={token.startsWith("//") ? "comment" : /^[a-z]/u.test(token) ? "word" : "literal"}
          >
            {token}
          </span>
        ),
      )}
    </span>
  );
}

export function CodeReading({
  excerpt,
  source,
  filename,
  version,
}: {
  excerpt: Excerpt;
  source: string;
  filename: string;
  version: string;
}) {
  const [full, setFull] = useState(false);
  const [selected, select] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const lines = source.trimEnd().split(/\r?\n/u);
  const start = full ? 1 : excerpt.from;
  const end = full ? lines.length : excerpt.to;
  const annotations = excerpt.annotations;
  const item = annotations[selected];
  useEffect(() => {
    const box = panel.current;
    const picked = box?.querySelector('[aria-pressed="true"]');
    if (!box || !picked) return;
    const row = picked.getBoundingClientRect(),
      rect = box.getBoundingClientRect();
    if (row.top < rect.top || row.bottom > rect.bottom || full)
      box.scrollTop += row.top - rect.top - (rect.height - row.height) / 2;
  }, [selected, full]);
  return (
    <figure className="reading listing" data-testid={"excerpt-" + excerpt.anchorId}>
      <figcaption>
        <span>
          <Icon name="code" />
          <span title={filename}>
            <i>{filename.slice(0, filename.lastIndexOf("/") + 1)}</i>
            {filename.split("/").at(-1)}
          </span>
        </span>
        <span className="file-version">{version}</span>
        <button aria-pressed={full} onClick={() => setFull(!full)}>
          {full ? "只看选段" : "查看文件全文"}
        </button>
      </figcaption>
      <div
        role="region"
        ref={panel}
        className="lines"
        tabIndex={0}
        aria-label={filename + " 第 " + start + " 到 " + end + " 行 · " + excerpt.anchorId}
      >
        {lines.slice(start - 1, end).map((text, i) => {
          const number = i + start,
            index = annotations.findIndex(a => a.line === number);
          const code = (
            <>
              <span className="line-no">{number}</span>
              <Tokens text={text} />
            </>
          );
          return index < 0 ? (
            <div key={number} data-line-number={number}>
              {code}
            </div>
          ) : (
            <button
              key={number}
              data-line-number={number}
              aria-pressed={selected === index}
              aria-description={"查看第 " + number + " 行讲解"}
              onClick={() => select(index)}
            >
              {code}
            </button>
          );
        })}
      </div>
      <div className="explain">
        <div className="explain-bar">
          <strong>第 {item?.line} 行</strong>
          <span className="counter">
            {two(selected + 1)} / {two(annotations.length)}
          </span>
          <button
            data-shift="-1"
            aria-label="上一条讲解"
            disabled={selected === 0}
            onClick={() => select(selected - 1)}
          >
            <Icon name="arrow" />
          </button>
          <button
            aria-label="下一条讲解"
            disabled={selected === annotations.length - 1}
            onClick={() => select(selected + 1)}
          >
            <Icon name="arrow" />
          </button>
        </div>
        <p role="status">{item?.note}</p>
        <details>
          <summary>逐行讲解</summary>
          <dl>
            {annotations.map(a => (
              <div key={a.line}>
                <dt>第 {a.line} 行</dt>
                <dd>{a.note}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
    </figure>
  );
}

export function Prediction({
  question,
  traceId,
  nextRequest,
}: {
  question: Question;
  traceId: string;
  nextRequest: { traceId: string; step: number } | undefined;
}) {
  const [choice, setChoice] = useState<number | null>(null);
  const anchor = "exercise-" + question.id;
  const lesson = usePathname();
  const { visit, setVisit } = usePredictionVisit();
  const panel = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (!visit?.opened || visit.lesson !== lesson || visit.anchor !== anchor) return;
    // 读者也能从播放器主动去看本课变化。尊重明确指定的其他锚点。
    if (window.location.hash !== "#" + anchor) {
      setVisit(null);
      return;
    }
    setChoice(visit.choice);
    // 浏览器后退还会恢复滚动位置并清空焦点。等它处理完锚点再聚焦。
    const frame = requestAnimationFrame(() => {
      setVisit(null);
      const box = panel.current;
      if (!box || window.location.hash !== "#" + anchor) return;
      box.scrollIntoView({ block: "start" });
      box.querySelectorAll("button")[visit.choice]?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [anchor, lesson, visit, setVisit]);
  const answer = choice === null ? undefined : question.options[choice];
  function check(id: string, step: number, label: string) {
    return (
      <Link
        data-seek={step}
        href={replayUrl(id, step)}
        onNavigate={() => {
          if (choice === null) return;
          // 读者可能从目录或上一题滚到这里。后退时恢复这道题，不新增历史项。
          window.history.replaceState(window.history.state, "", "#" + anchor);
          setVisit({ lesson, anchor, choice, traceId: id, opened: false });
        }}
      >
        {label} →
      </Link>
    );
  }
  return (
    <fieldset ref={panel} className="prediction quiz" data-testid={anchor} id={anchor}>
      <legend>{question.prompt}</legend>
      <div className="choices">
        {question.options.map((option, index) => (
          <button type="button" key={option.text} aria-pressed={choice === index} onClick={() => setChoice(index)}>
            <span>{String.fromCharCode(65 + index)}</span>
            {option.text}
          </button>
        ))}
      </div>
      <div role="status" data-pass={answer?.correct}>
        {answer && (
          <>
            <strong>{answer.correct ? "答对了" : "再想一想"}</strong> {answer.feedback}
            <span className="prediction-links">
              {nextRequest && check(nextRequest.traceId, nextRequest.step, "新会话加载 · 第 " + nextRequest.step + " 步")}
              {check(
                traceId,
                question.step,
                nextRequest ? "本次保存 · 第 " + question.step + " 步" : "去第 " + question.step + " 步核对",
              )}
            </span>
          </>
        )}
      </div>
    </fieldset>
  );
}

export interface Moment {
  step: number;
  title: string;
  note: string;
  type: string;
  agent: string;
  snapshotId: string | null;
}

export function LoopDiagram({
  moments,
  traceId,
  label,
  highlights,
  snapshots,
}: {
  moments: Moment[];
  traceId: string;
  label: string;
  highlights: number[];
  snapshots: Snapshot[];
}) {
  const [index, setIndex] = useState((highlights[0] ?? 1) - 1);
  const [playing, setPlaying] = useState(false);
  const selected = moments[index];
  const box = useRef<HTMLDivElement>(null);
  const [preferred, prefer] = useState("");
  const jump = (next: number) => {
    setPlaying(false);
    prefer("");
    setIndex(next);
    rememberReplay(traceId, next + 1);
  };
  useEffect(() => {
    const sync = () => {
      const url = new URL(window.location.href);
      const n = Number(url.searchParams.get("step"));
      if (moments[n - 1]) jump(n - 1);
    };
    const pause = () => {
      if (document.hidden) setPlaying(false);
    };
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) setPlaying(false);
    });
    if (box.current) watcher.observe(box.current);
    sync();
    window.addEventListener("popstate", sync);
    document.addEventListener("visibilitychange", pause);
    return () => {
      watcher.disconnect();
      window.removeEventListener("popstate", sync);
      document.removeEventListener("visibilitychange", pause);
    };
  }, [moments, traceId]);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      setIndex(index + 1);
      rememberReplay(traceId, index + 2);
      if (index + 2 >= moments.length) setPlaying(false);
    }, 5000);
    return () => clearTimeout(timer);
  }, [playing, index, moments.length, traceId]);
  if (!selected) return null;
  const past = moments.slice(0, index + 1).filter(m => m.agent === selected.agent && m.type === "model.requested");
  const snapshot = snapshots.find(s => s.id === (preferred || selected.snapshotId));
  const reset = selected.step === moments.length;
  return (
    <div id="player" ref={box} tabIndex={-1} role="region" aria-label="课内回放">
      <div className="playhead">
        <strong>脚本回放 · {moments.length} 步</strong>
        <Link href={replayUrl(traceId)}>
          从头回放 <Icon name="diagonal" />
        </Link>
      </div>
      <div className="loop-study" role="group" aria-label={label}>
        <div className="markers">
          {highlights.map(k => (
            <button key={k} aria-pressed={k === selected.step} onClick={() => jump(k - 1)}>
              <span>{two(k)}</span>
              {moments[k - 1]?.title}
            </button>
          ))}
        </div>
        <div className="loop-observation">
          <div className="explanation" aria-live="polite">
            <code>
              {selected.type} · {selected.agent}
            </code>
            <p>{selected.note}</p>
          </div>
          <div className="more">
            <span>
              {snapshot
                ? (preferred ? "已选请求 · " : "最近请求 · ") + snapshot.messages.length + " 条消息"
                : "尚无请求"}
            </span>
            <Link href={replayUrl(traceId, selected.step)}>
              完整回放 <Icon name="arrow" />
            </Link>
          </div>
        </div>
      </div>
      <div className="picker">
        <select id="step" aria-label="选择回放步骤" value={index} onChange={e => jump(Number(e.target.value))}>
          {moments.map((m, i) => (
            <option key={m.step} value={i}>
              {two(m.step)} {m.title}
            </option>
          ))}
        </select>
        <div className="step-controls">
          <button disabled={index === 0} aria-label="上一步" data-move="-1" onClick={() => jump(index - 1)}>
            <Icon name="arrow" />
          </button>
          <button
            data-play=""
            aria-label={playing ? "暂停" : reset ? "重播" : "播放"}
            onClick={() => {
              prefer("");
              if (reset) setIndex(0);
              if (!playing) rememberReplay(traceId, reset ? 1 : index + 1);
              setPlaying(!playing);
            }}
          >
            <Icon name={playing ? "pause" : reset ? "reset" : "play"} />
          </button>
          <button disabled={reset} aria-label="下一步" onClick={() => jump(index + 1)}>
            <Icon name="arrow" />
          </button>
        </div>
      </div>
      <details
        id="packet"
        onToggle={e => {
          if (e.currentTarget.open) setPlaying(false);
        }}
      >
        <summary>查看请求快照</summary>
        {snapshot ? (
          <div id="packet-body">
            <select
              aria-label="切换请求"
              value={snapshot.id}
              onChange={e => {
                setPlaying(false);
                prefer(e.target.value);
              }}
            >
              {past.map(m => (
                <option key={m.step} value={m.snapshotId ?? ""}>
                  第 {m.step} 步 · {m.snapshotId}
                </option>
              ))}
            </select>
            {snapshot.messages.map(m => (
              <details key={m.id} className="m-row">
                <summary>
                  <span>{m.role}</span>
                  <code>{m.toolCallId ?? m.id}</code>
                </summary>
                <pre tabIndex={0} className="m-body">
                  {m.content}
                  {m.toolCalls && "\n" + JSON.stringify(m.toolCalls, null, 2)}
                </pre>
              </details>
            ))}
          </div>
        ) : (
          <p>当前任务还没有发出请求。</p>
        )}
      </details>
    </div>
  );
}

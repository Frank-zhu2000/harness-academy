"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon, Plate } from "./Marks.js";
import { replayUrl, two } from "../lib/edition.js";
import type { Question, Topic } from "../lib/self-check.js";

function StudyLink({ lesson }: Pick<Question, "lesson">) {
  return (
    <Link href={"/learn/" + lesson.slug + "/#" + lesson.anchor} prefetch={false} target="_blank" rel="noopener">
      {lesson.label} <Icon name="diagonal" /><span className="sr">在新标签页打开</span>
    </Link>
  );
}

function Summary({ topics, marks, reset }: { topics: Topic[]; marks: boolean[]; reset: () => void }) {
  const count = topics.length;
  return (
    <div className="check-summary">
      <div className="check-scores">
        <span>首测 <b>{marks.slice(0, count).filter(Boolean).length} / {count}</b></span>
        <span>复测 <b>{marks.slice(count).filter(Boolean).length} / {count}</b></span>
      </div>
      <p>{marks.includes(false)
        ? "回到下面的小节，试着用自己的话说出理由。复习链接会在新标签页打开。"
        : "六题都答对了。试试在综合实战里自己找到记录，解释每个决定。"}</p>
      <ul>
        {topics.map(({ title, first, second }, i) => {
          const a = marks[i];
          const b = marks[i + count];
          return (
            <li key={title}>
              <div><strong>{title}</strong><span>首测{a ? "正确" : "答错"} · 复测{b ? "正确" : "答错"}</span></div>
              {(!a || !b) && (
                <div className="check-suggestion">
                  <span>建议复习</span>
                  {!a && <StudyLink lesson={first.lesson} />}
                  {!b && <StudyLink lesson={second.lesson} />}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="check-actions">
        <Link prefetch={false} href="/practicum/" className="check-action">进入综合实战 <Icon name="arrow" /></Link>
        <button type="button" onClick={reset}><Icon name="reset" /> 重新自测</button>
      </div>
    </div>
  );
}

function Review({ question }: { question: Question }) {
  return (
    <div className="check-review">
      <StudyLink lesson={question.lesson} />
      {question.evidence.map(e => (
        <Link key={e.id + e.step} prefetch={false} href={replayUrl(e.id, e.step)} target="_blank" rel="noopener">
          {e.label} · 第 {e.step} 步 <Icon name="diagonal" /><span className="sr">在新标签页打开回放</span>
        </Link>
      ))}
      <p>课文和回放在新标签页打开，回来可继续答题。</p>
    </div>
  );
}

export function SelfCheck({ topics }: { topics: Topic[] }) {
  // 各题只接受第一次确认。刷新页面会清空整轮选择。
  const [marks, setMarks] = useState<boolean[]>([]);
  const [choice, setChoice] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const focusNext = useRef(false);
  const step = marks.length;
  const count = topics.length;
  const topic = topics[step % count];
  const first = step < count;
  const question = step >= count * 2 ? undefined : first ? topic?.first : topic?.second;
  const answer = choice === null ? undefined : question?.options[choice];
  const index = (step % count) + 1;
  const next = index !== count ? "下一题" : first ? "开始复测" : "查看结果";
  const note = first ? "首测" : "复测";

  useEffect(() => {
    if (confirmed) feedback.current?.focus();
    else if (focusNext.current) {
      focusNext.current = false;
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: "nearest" });
    }
  }, [confirmed, step]);

  function advance(results: boolean[]) {
    focusNext.current = true;
    setChoice(null);
    setConfirmed(false);
    setMarks(results);
  }

  return (
    <div className="measure self-check">
      <header>
        <Link href="/#curriculum" prefetch={false}><Icon name="arrow" /> 六课目录</Link>
        <h1>课后自测</h1>
        <p>先做三道判断，再换个情境复测。确认前，试着说出你的依据。</p>
        <p className="check-privacy">刷新会清空答卷，不影响学习进度。</p>
        <Plate name="lesson-01" />
      </header>
      <section aria-labelledby="check-title">
        <div className="check-stage">
          <span>{question ? note + " · " + topic?.title : "自测回顾"}</span>
          <span aria-hidden="true" className="check-track">
            {Array.from({ length: count * 2 }, (_, i) => (
              <i key={i} className={i < step ? "done" : i === step ? "here" : ""} />
            ))}
          </span>
          <span>{question ? two(index) + " / " + two(count) : "已完成"}</span>
        </div>
        <h2 id="check-title" tabIndex={-1} ref={heading}>{question?.prompt ?? "本次结果"}</h2>
        {question ? (
          <div key={step}>
            <p id="check-scene">{question.scene}</p>
            <fieldset aria-describedby="check-scene" disabled={confirmed}>
              <legend className="sr">{note}第 {index} 题，选择一项</legend>
              {question.options.map((option, i) => (
                <label key={option.text}>
                  <input autoComplete="off" type="radio" name="check-answer" value={i} checked={i === choice} onChange={() => setChoice(i)} />
                  <span>{String.fromCharCode(65 + i)}</span>
                  <span>{option.text}</span>
                </label>
              ))}
            </fieldset>
            <div className="check-explanation" role="status" aria-atomic="true" ref={feedback} tabIndex={-1}>
              {confirmed && answer && (
                <>
                  <strong>{answer.correct ? "答对了" : "再想一想"}</strong> {answer.feedback}
                  {!answer.correct && <p>参考判断 · {question.options.find(o => o.correct)?.text}</p>}
                </>
              )}
            </div>
            {confirmed && <Review question={question} />}
            <div className="check-actions">
              {confirmed && answer ? (
                <button key="advance" type="button" className="check-action" onClick={() => advance([...marks, answer.correct])}>
                  {next} <Icon name="arrow" />
                </button>
              ) : (
                <button key="confirm" type="button" className="check-action" disabled={!answer} onClick={() => setConfirmed(true)}>
                  确认判断 <Icon name="arrow" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <Summary topics={topics} marks={marks} reset={() => advance([])} />
        )}
      </section>
    </div>
  );
}

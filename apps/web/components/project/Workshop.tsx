"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { projectSteps } from "../../lib/first-harness.js";
import type { ProjectStep } from "../../lib/first-harness.js";
import { two } from "../../lib/edition.js";
import type { Challenge } from "../../lib/challenges.js";
import { ChallengeCheck, SingleDownload } from "./ChallengeCheck.js";
import { challengeKey, clearChallengeProgress, clearProjectProgress, projectStepKey, setCompleted } from "../../lib/study-progress.js";
import { useProgress } from "../StudyProgress.js";
import { CommandBlock } from "../lesson/StudyControls.js";
import { Icon } from "../Marks.js";

function Task({ step }: { step: ProjectStep | Challenge }) {
  return (
    <>
      <div className="task-file">
        <span><Icon name="code" />harness.ts <b>/</b> {step.target}</span>
        <span>{step.checks} 项检查</span>
      </div>
      <h3>{step.question}</h3>
      <p className="task-goal">{step.goal}</p>
      <CommandBlock>{step.commands.join("\n")}</CommandBlock>
      <p className="task-expected">{step.expected}</p>
      {"options" in step && <SingleDownload step={step} />}
      <h4>动手修改</h4>
      <ul>{step.tasks.map(task => <li key={task}>{task}</li>)}</ul>
      <details className="task-clue">
        <summary>给我一点提示 <Icon name="add" /></summary>
        <p>{step.clue}</p>
        <details>
          <summary>查看关键逻辑 <Icon name="add" /></summary>
          <p>{step.logic}</p>
        </details>
      </details>
      {"options" in step ? <ChallengeCheck step={step} /> : (
        <Link className="task-lesson" prefetch={false} href={step.href}>
          回看{step.lesson} <Icon name="diagonal" />
        </Link>
      )}
    </>
  );
}

const narrow = "(max-width: 800px)";

// 手机将任务展开在对应按钮后面，桌面则与左侧目录顶端对齐。
function alignStep(prefix: string, id: number) {
  const anchor = window.matchMedia(narrow).matches ? prefix + id : "steps-title";
  document.getElementById(anchor)?.scrollIntoView({ block: "start" });
}

export function Workshop({ challenges }: { challenges?: readonly Challenge[] }) {
  const steps: readonly (ProjectStep | Challenge)[] = challenges ?? projectSteps;
  const prefix = challenges ? "challenge-" : "step-";
  const unit = challenges ? "题" : "步";
  const subject = challenges ? "挑战" : "项目";
  const keyFor = challenges ? challengeKey : projectStepKey;
  const clear = challenges ? clearChallengeProgress : clearProjectProgress;
  const [current, select] = useState(1);
  const [folded, fold] = useState(false);
  const [failed, setFailed] = useState(false);
  const [resetFailed, setResetFailed] = useState(false);
  const { completed, available } = useProgress();
  const reset = useRef<HTMLDialogElement>(null);
  const progress = useRef<HTMLHeadingElement>(null);
  const count = steps.filter(s => completed.includes(keyFor(s.id))).length;

  useEffect(() => {
    const media = window.matchMedia(narrow);
    let frame = 0;
    function fromLink() {
      cancelAnimationFrame(frame);
      if (!location.hash.startsWith("#" + prefix)) return;
      const id = steps.find(s => location.hash === "#" + prefix + s.id)?.id ?? 1;
      select(id);
      fold(false);
      setFailed(false);
      frame = requestAnimationFrame(() => alignStep(prefix, id));
    }
    function expand() { fold(false); }
    fromLink();
    window.addEventListener("hashchange", fromLink);
    media.addEventListener("change", expand);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", fromLink);
      media.removeEventListener("change", expand);
    };
  }, [prefix, steps]);

  function go(id: number, advance = false) {
    setFailed(false);
    if (current === id && !folded && window.matchMedia(narrow).matches) {
      fold(true);
      history.replaceState(history.state, "", "#workshop");
      return;
    }
    select(id);
    fold(false);
    history.replaceState(history.state, "", "#" + prefix + id);
    if (advance) document.getElementById(prefix + id)?.focus({ preventScroll: true });
    requestAnimationFrame(() => alignStep(prefix, id));
  }

  return (
    <section id="workshop" className="workshop" aria-labelledby="steps-title">
      <div className="workshop-head">
        <h2 id="steps-title" ref={progress} tabIndex={-1}>{challenges ? "选择挑战" : "开发步骤"}</h2>
        {available && <span role="status">自记 {count} / {steps.length}</span>}
      </div>
      {steps.map(step => {
        const { id, title } = step;
        const done = completed.includes(keyFor(id));
        const active = current === id && !folded;
        return (
          <div key={id} className="workshop-step">
            <button type="button" className="step-select" id={prefix + id} aria-expanded={active}
              aria-controls={"task-" + id} onClick={() => go(id)}>
              <span className="step-index">{two(id)}</span>{title}
              {done && <span className="step-done"><Icon name="done" /><span className="sr">已标记</span></span>}
              <Icon name="arrow" />
            </button>
            <article data-project-task="" hidden={!active} id={"task-" + id} aria-labelledby={prefix + id}>
              {active && (
                <>
                  <Task step={step} />
                  <div className="step-actions">
                    {available && (
                      <button type="button" className="step-mark" onClick={() => setFailed(!setCompleted(keyFor(id), !done))}>
                        <span className={done ? "checked" : ""}>{done && <Icon name="done" />}</span>
                        {done ? "撤销" : "标记"}本{unit}完成
                      </button>
                    )}
                    {id < steps.length ? (
                      <button type="button" className="primary" onClick={() => go(id + 1, true)}>下一{unit} <Icon name="arrow" /></button>
                    ) : <a href="#verification" className="primary">最终验收 <Icon name="arrow" /></a>}
                  </div>
                  {failed && <p role="alert">未能写入浏览器，请检查存储权限。</p>}
                </>
              )}
            </article>
          </div>
        );
      })}
      <div className="project-saving">
        {!available ? <p>此浏览器无法保存{subject}进度，仍可下载并完成所有任务。</p> : (
          <>
            <p>仅此浏览器保存手动标记。{challenges ? "六课与毕业项目另计。" : "六课进度单独计算。"}</p>
            {count === steps.length && <p role="status">{challenges ? "三题" : "六步"}已标记，请在本机运行 <code>node check.ts</code> 核对结果。</p>}
            {count > 0 && <button type="button" onClick={() => reset.current?.showModal()}>清空{subject}进度</button>}
          </>
        )}
      </div>
      <dialog ref={reset} aria-labelledby="clear-project" aria-describedby="clear-note" onClose={() => setResetFailed(false)}>
        <h3 id="clear-project">清空{subject}进度？</h3>
        <p id="clear-note">只清除这{challenges ? "三题" : "六步"}的手动标记。其他学习记录都会保留。</p>
        {resetFailed && <p role="alert">未能清空，原标记已保留。请检查浏览器存储权限后重试。</p>}
        <div>
          <button type="button" onClick={() => reset.current?.close()}>保留进度</button>
          <button type="button" className="primary" onClick={() => {
            if (!clear()) {
              setResetFailed(true);
              return;
            }
            setFailed(false);
            reset.current?.close();
            progress.current?.focus();
          }}>确认清空</button>
        </div>
      </dialog>
    </section>
  );
}

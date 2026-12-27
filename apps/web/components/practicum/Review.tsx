import Link from "next/link";
import { useRef } from "react";
import { Icon } from "../Marks.js";
import { FinishPracticum } from "../StudyProgress.js";
import { two } from "../../lib/edition.js";
import { review, tasks } from "../../lib/practicum.js";
import type { Answer } from "../../lib/practicum.js";
import { Replay } from "./Entry.js";

const labels: Record<string, string> = {
  pass: "查证通过",
  wrong: "再看判断",
  missing: "补充证据",
  extra: "精简引用",
  blank: "尚未作答",
};
const hints: Record<string, string> = {
  wrong: "把结论和记录逐项对照，检查它们是否指向同一次操作和同一范围。",
  missing: "逐项核对结论涉及的对象和时间，是否都有直接记录支持？",
  extra: "直接证据已齐。逐条核对其余引用，移除与这项判断无关的记录。",
  blank: "请先选择一个判断。",
};
interface Props {
  guided: boolean;
  answers: Answer[];
  edit: (i: number) => void;
  reset: () => void;
}
export function Review({ answers, guided, edit, reset }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const results = tasks.map((task, i) => {
    const answer = answers[i];
    if (!answer || answer.choice === null) throw new Error("复盘缺少作答");
    return { task, choice: answer.choice, pins: answer.pins, ...review(task, answer) };
  });
  const remaining = results.filter(r => r.state !== "pass").length;
  return (
    <section id="report" aria-label="验收复盘">
      <div className="summary">
        <span>
          {tasks.length - remaining} / {tasks.length} 项查证通过
        </span>
        <h2 tabIndex={-1}>{remaining ? "还有 " + remaining + " 项需要复查。" : "两条链接可以验收。"}</h2>
        <p>
          {remaining
            ? "对照实际事件，可以只修改其中一项。其余判断会保留在本页。"
            : "两次报错来自修复前的调查。两次写入分别获批，随后完成了复查。记忆虽已保存，新会话是否加载仍待验证。"}
        </p>
        <FinishPracticum passed={remaining === 0} />
      </div>
      {results.map(({ task, state, choice, pins, missing, extra, unmatched, why }, i) => {
        const hint = state === "missing" && unmatched.length ? task.support?.hint : hints[state];
        const explanation = (
          <>
            <p>{why}</p>
            {missing.length > 0 && <p>还需引用{missing.join("、")}。</p>}
            {unmatched.map(([request, evidence]) => (
              <p key={request}>第 {request} 步可保留，请补上与它配对的第 {evidence} 步。</p>
            ))}
            {extra.length > 0 && <p>第 {extra.join("、")} 步没有直接回答此项的取证要求，可从引用中移除。</p>}
            <p>{task.proof}</p>
            <div className="refs">
              参考证据{" "}
              {task.model.map(step => (
                <Replay key={step} step={step} />
              ))}
            </div>
          </>
        );
        return (
          <article key={task.name} data-grade={state}>
            <div className="resultTitle">
              <div>
                <small>
                  {two(i + 1)} · {labels[state]}
                </small>
                <h3>{task.question}</h3>
              </div>
              <button onClick={() => edit(i)}>
                修改判断 <Icon name="arrow" />
              </button>
            </div>
            <div>
              <p>你的判断为「{task.choices[choice]}」。</p>
              <div className="refs">
                你的引用{" "}
                {pins.map(step => (
                  <Replay key={step} step={step} />
                ))}
              </div>
              {guided ? (
                explanation
              ) : (
                <>
                  {state !== "pass" && <p className="review-hint">{hint}</p>}
                  <details>
                    <summary>查看解析</summary>
                    {explanation}
                  </details>
                </>
              )}
            </div>
          </article>
        );
      })}
      <div className="row bottomActions">
        <button id="reset" onClick={() => dialog.current?.showModal()}>
          <Icon name="reset" />
          重新开始
        </button>
        <Replay step={108} label="核对最终报告" />
        {remaining === 0 && (
          <Link prefetch={false} href="/first-harness/">毕业项目 · 搭建第一个 Harness <Icon name="arrow" /></Link>
        )}
      </div>
      <dialog ref={dialog} aria-labelledby="resetTitle" aria-describedby="resetPrompt">
        <h2 id="resetTitle">重新开始这次实战？</h2>
        <p id="resetPrompt">将清空四项判断和引用，不影响手动保存的完成标记。</p>
        <div className="row">
          <button onClick={() => dialog.current?.close()}>保留作答</button>
          <button
            className="primary"
            onClick={() => {
              dialog.current?.close();
              reset();
            }}
          >
            清空并重试
          </button>
        </div>
      </dialog>
    </section>
  );
}

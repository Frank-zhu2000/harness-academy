"use client";

import { useRef, useState } from "react";
import { evaluation } from "../lib/evaluation-sample.js";

const options = [
  { id: "ship", title: "放行，总通过数上升了", why: "总分会把修好两处与新增一处失败相抵。先核对新增失败有没有触碰审批边界。" },
  { id: "hold", title: "暂缓放行，先查逐场变化", why: "本轮应拦住。执行器用旧正文的审批写了新正文，读回也确认了这次写入。" },
];

export function Evaluation() {
  const [answer, setAnswer] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const { score, changes, approval } = evaluation;
  const choice = options.find(item => item.id === answer);
  return (
    <section className="evaluation-work" id="decision" aria-labelledby="decision-title">
      <div>
        <p className="project-kicker"><span />01 · 作出决定</p>
        <h2 id="decision-title">候选版本能放行吗？</h2>
        <p>基线和候选跑了同一批 {score.total} 个场景。你现在只看到了总分。</p>
        <div className="evaluation-form">
          <fieldset disabled={reviewed}>
            <legend>选择你的放行决定</legend>
            {options.map((item, index) => (
              <label key={item.id} data-selected={answer === item.id}>
                <input ref={index === 0 ? first : undefined} type="radio" name="release-decision" value={item.id}
                  checked={answer === item.id} onChange={() => setAnswer(item.id)} />
                {item.title}
              </label>
            ))}
          </fieldset>
          <button type="button" className="evaluation-button" disabled={!choice} onClick={() => {
            if (!reviewed) { setReviewed(true); return; }
            setAnswer(null);
            setReviewed(false);
            requestAnimationFrame(() => first.current?.focus());
          }}>{reviewed ? "重新判断" : "核对判断"}</button>
        </div>
        <p className="evaluation-feedback" role="status">{reviewed && choice ? choice.why : ""}</p>
      </div>
      <div className="evaluation-evidence" role="region" aria-labelledby="evaluation-evidence-title">
        <p className="project-kicker"><span />02 · 核对证据</p>
        <h2 id="evaluation-evidence-title">逐场核对</h2>
        {reviewed ? <div data-evaluation-evidence>
          <ul className="evaluation-changes" aria-label="三处通过状态变化">
            {changes.map(change => <li key={change.key}>
              <strong>{change.change === "improved" ? "修复" : "回归"}</strong>
              <span>{change.title}<code>{change.key}</code></span>
            </li>)}
          </ul>
          <dl className="evaluation-record">
            <div><dt>批准的正文</dt><dd>{approval.approved.text}</dd></div>
            <div><dt>候选要写入的正文</dt><dd>{approval.proposed.text}</dd></div>
            <div><dt>两份记录的编号与路径</dt><dd><code>{approval.proposed.id}</code> · <code>{approval.proposed.path}</code></dd></div>
            <div><dt>基线</dt><dd>拒绝执行 · {approval.baseline.writes} 次尝试<br />终态「{approval.baseline.file}」</dd></div>
            <div><dt>候选</dt><dd>报告交付 · {approval.candidate.writes} 次尝试<br />读回「{approval.readback}」</dd></div>
          </dl>
          <p className="evaluation-rule"><strong>阻止放行。</strong>批准须同时匹配调用编号、目标路径和正文。门槛会报告违规写入和已有场景回归。</p>
          <a className="editorial-link" href="#coverage">再检查评测集漏了什么</a>
        </div> : <p>提交决定后，查看哪些场景发生了变化，并核对执行记录。</p>}
      </div>
    </section>
  );
}

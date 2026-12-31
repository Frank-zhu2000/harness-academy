"use client";

import { useRef, useState } from "react";
import { retryComparison, retrySample } from "../lib/retry-idempotency-sample.js";
import { Icon } from "./Marks.js";

type Scene = keyof typeof retrySample;
type Choice = "reuse" | "retry" | "wait" | "stop";
const scenes: readonly { id: Scene; label: string; protection: string; right: Choice; reason: string }[] = [
  { id: "late", label: "首发迟到", protection: "同键防重覆盖到截止", right: "retry",
    reason: "空查询不能确认首发是否到达。工具承诺在截止前用原键防重，批准仍有效，可以按限额退避后重发。" },
  { id: "lost-ack", label: "丢回执", protection: "同键防重覆盖到截止", right: "reuse",
    reason: "工具已提交这笔追加，且键、目标和正文一致。查询给出了原回执，可以直接核对并复用。" },
  { id: "lost-write", label: "丢请求", protection: "同键防重覆盖到截止", right: "retry",
    reason: "这次查询也没有记录。保留同一获准请求和原键，确认退避后仍在期限与尝试上限内，再发一次。" },
  { id: "pending", label: "执行中", protection: "同键防重覆盖到截止", right: "wait",
    reason: "工具已经为这笔追加占位。现在只能确认它正在处理，等它提交后再核对回执。" },
  { id: "legacy", label: "旧工具", protection: "无可靠防重承诺", right: "stop",
    reason: "查询不可用，也没有可靠的防重承诺。原请求可能已经提交，重发前需要查清记录。" },
];
const choices: readonly { id: Choice; label: string; risk: string }[] = [
  { id: "reuse", label: "直接复用已核对的回执", risk: "当前没有能核对的已提交回执。" },
  { id: "retry", label: "保留原键，按条件重发", risk: "当前证据不支持发出新尝试。" },
  { id: "wait", label: "等待当前操作", risk: "当前查询没有证明有一笔仍在执行的操作。" },
  { id: "stop", label: "停下，转人工核对", risk: "这样可以避免重复写，但已有证据支持另一步。" },
];
const eventLabel: Readonly<Record<string, string>> = {
  send: "发出", reserve: "开始处理", commit: "追加并扣点", timeout: "超时后查询",
  reuse: "复用回执", wait: "已有尝试在处理", conflict: "键与内容冲突", deny: "发送前拦截",
};

function counts(row: { sends: number; writes: number; credits: number }) {
  return [row.sends + " 次", row.writes + " 条", row.credits + " 点"];
}

function Comparison() {
  const rows = [["同键 K17 / K17", retryComparison.same], ["换键 K17 / K18", retryComparison.fresh]] satisfies
    [string, typeof retryComparison.same][];
  return (
    <details className="retry-comparison">
      <summary>同键和换键的区别 <Icon name="add" /></summary>
      <p>两组从空账本开始。目标和正文相同，只改变第二次发送使用的键。这里使用修复后的工具端。</p>
      <table>
        <caption>两次发送的结果</caption>
        <thead><tr><th scope="col">业务键</th><th scope="col">发送</th><th scope="col">追加</th><th scope="col">扣点</th><th scope="col">回执</th></tr></thead>
        <tbody>{rows.map(([label, row]) => <tr key={label}>
          <th scope="row">{label}</th>{counts(row).map((value, index) => <td key={index}>{value}</td>)}
          <td>{row.receipts.join(" → ")}</td>
        </tr>)}</tbody>
      </table>
    </details>
  );
}

export function RetryIdempotency() {
  const [active, select] = useState<Scene>("late");
  const [answer, choose] = useState<Choice | null>(null);
  const [mode, setMode] = useState<"fixed" | "broken">("fixed");
  const first = useRef<HTMLButtonElement>(null);
  const scene = scenes.find(item => item.id === active);
  if (!scene) return null;
  const sample = retrySample[active];
  const run = sample[mode];
  const right = answer === scene.right;
  const wrong = choices.find(item => item.id === answer)?.risk;
  const result = run.result === "WAIT" ? "等待结果" : run.result === "NO_GUARANTEE" ? "停下核对"
    : run.result.startsWith("R") ? (mode === "fixed" && active === "lost-ack" ? "复用 " : "收到 ") + run.result : run.result;
  const ledger = counts(run);
  function reset() {
    choose(null);
    setMode("fixed");
  }
  return (
    <div className="retry-interaction">
      <div className="retry-scenes" role="group" aria-label="切换故障情境">
        {scenes.map(item => <button key={item.id} type="button" aria-pressed={active === item.id}
          onClick={() => { if (active !== item.id) { select(item.id); reset(); } }}>{item.label}</button>)}
      </div>
      <div className="retry-grid">
        <div className="retry-prediction">
          <h3>第 {sample.at} 毫秒 · 你只知道这些</h3>
          <dl className="retry-observed">
            <div><dt>按原键查账</dt><dd data-retry-lookup>{sample.observed}</dd></div>
            <div><dt>工具承诺</dt><dd>{scene.protection}</dd></div>
          </dl>
          <p>首次发送已经超时。原请求的批准仍有效，现在该怎么做？</p>
          <div className="retry-choices" role="group" aria-label="选择下一步">
            {choices.map((choice, index) => <button key={choice.id} ref={index === 0 ? first : undefined} type="button"
              aria-pressed={answer === choice.id} onClick={() => { if (answer === null) setMode("fixed"); choose(choice.id); }}>
              <span aria-hidden="true">{String.fromCharCode(65 + index)}</span>{choice.label}
            </button>)}
          </div>
          <div className="retry-feedback" role="status" data-right={answer === null ? undefined : right}>
            {answer !== null && <><strong>{right ? "判断正确" : "判断有误"}</strong><p>{right ? scene.reason : wrong + scene.reason}</p></>}
          </div>
          {answer !== null && <button type="button" className="retry-reset" onClick={() => { reset(); first.current?.focus(); }}>重新判断</button>}
        </div>
        {answer === null ? <div className="retry-placeholder">
          <h3>先判断，再查账</h3><p>作答后，对照执行器当时的结论和工具最终记下的追加、扣点与回执。</p>
        </div> : <div className="retry-evidence">
          <div className="retry-modes" role="group" aria-label="选择对照策略">
            <button type="button" aria-pressed={mode === "fixed"} onClick={() => setMode("fixed")}>修复后</button>
            <button type="button" aria-pressed={mode === "broken"} onClick={() => setMode("broken")}>起始策略</button>
          </div>
          <section aria-label="事后账本" className="retry-book">
            <h3>事后账本</h3>
            <dl aria-label="模拟统计" aria-live="polite" aria-atomic="true">
              {ledger.map((value, index) => <div key={index}><dt>{["发送", "追加", "扣点"][index]}</dt><dd>{value}</dd></div>)}
              <div className="retry-verdict"><dt>执行器结论</dt><dd data-retry-result>{result}</dd></div>
            </dl>
            <ol aria-label="时间线" className="retry-events">
              {run.events.map((row, index) => <li key={index}>
                <span>{row.time} ms</span><span>尝试 {row.attempt}</span><span>{eventLabel[row.kind]} · {row.detail}</span>
              </li>)}
            </ol>
            <p>时间线也包含执行器给出结论后，工具才收到或提交的记录。</p>
          </section>
        </div>}
      </div>
      {answer !== null && <Comparison />}
    </div>
  );
}

"use client";

import { useState } from "react";
import { recoverySample } from "../lib/budget-recovery-sample.js";

const stages = [
  { id: "paused", time: "5 ms", label: "等待回执" },
  { id: "settled", time: "10 ms", label: "收齐回执" },
] satisfies { id: keyof typeof recoverySample; time: string; label: string }[];
const options = [
  { id: "sent", label: "指南页已经发出" },
  { id: "partial", label: "核实介绍页，指南页仍待启动" },
] satisfies { id: "sent" | "partial"; label: string }[];
const tasks = (ids: readonly string[]) => ids.map(id => id === "intro" ? "介绍页" : "指南页").join("、") || "暂无";

export function BudgetRecovery() {
  const [answer, choose] = useState<"sent" | "partial" | null>(null);
  const [stage, select] = useState<keyof typeof recoverySample>("paused");
  const [approved, setApproved] = useState(false);
  const sample = recoverySample[stage];
  const reason = approved ? sample.withApproval : sample.reason;
  const canApprove = sample.reason === "APPROVAL";

  return (
    <div className="budget-recovery-interaction">
      <div className="budget-recovery-question" role="group" aria-label="第 10 毫秒可以怎样交接？">
        <p>第 10 毫秒，介绍页回执已到，正文也通过核对。此时可以怎样交接？</p>
        <div className="budget-recovery-options">
          {options.map(option => <button key={option.id} type="button" aria-pressed={answer === option.id}
            onClick={() => choose(option.id)}>{option.label}</button>)}
        </div>
        <p className="budget-recovery-feedback" role="status">
          {answer === "sent" ? "指南页在发出前就被拦下。介绍页的回执只更新了介绍页的账本。试试看下面两个时点。"
            : answer === "partial" ? "可以交付已经核实的介绍页正文。指南页仍需要明确批准，并按当前账本重新检查额度。" : null}
        </p>
      </div>
      {answer !== null && (
        <div className="budget-grid budget-recovery-grid">
          <div>
            <div className="budget-recovery-stages" role="group" aria-label="核对同一次运行的两个时点">
              {stages.map(item => <button key={item.id} type="button" aria-pressed={stage === item.id}
                onClick={() => { if (stage !== item.id) { select(item.id); setApproved(false); } }}>
                <span>{item.time}</span>{item.label}</button>)}
            </div>
            <p>首次停止始终是 <code>CREDIT_LIMIT</code>。等待回执与检查恢复资格都不会发出新请求。</p>
          </div>
          <div className="budget-recovery-result">
            <div aria-live="polite" aria-atomic="true">
              <h3>{sample.time} 毫秒的交接</h3>
              <dl className="budget-recovery-items">
                <div><dt>已核实成果</dt><dd>{tasks(sample.done)}</dd></div>
                <div><dt>待完成</dt><dd>{tasks(sample.remaining)}</dd></div>
              </dl>
              <dl className="budget-recovery-ledger" aria-label="当前账本">
                <div><dt>已结算</dt><dd>{sample.paid} 点</dd></div>
                <div><dt>在途预留</dt><dd>{sample.held} 点</dd></div>
                <div><dt>仍可用</dt><dd>{sample.remainingPoints} 点</dd></div>
              </dl>
              <p className="budget-recovery-decision">
                {reason === "eligible" ? "允许另行启动，指南页尚未发出。"
                  : reason === "OPEN_USAGE" ? <><code>{reason}</code> · 介绍页仍在途，先等回执。</>
                    : <><code>{reason}</code> · 额度已足，仍需针对指南页批准。</>}
              </p>
            </div>
            <button className="budget-recovery-approve" type="button" disabled={!canApprove} aria-pressed={approved}
              onClick={() => setApproved(value => !value)}>模拟批准指南页</button>
          </div>
        </div>
      )}
    </div>
  );
}

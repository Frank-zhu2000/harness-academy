"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { lab } from "../lib/resource-budget-sample.js";
import { Icon } from "./Marks.js";

type Mode = keyof typeof lab;
type Entry = (typeof lab)[Mode]["allowed"][number];

function actor(row: Entry) {
  if (row.id === "intro") return "介绍页";
  if (row.id === "guide") return "指南页";
  return "主任务";
}

function action(row: Entry) {
  if (row.kind === "refused") return "未发出";
  if (row.kind === "receipt") return "结算 " + row.points + " 点";
  if (row.kind === "reserved") return "预留 " + row.points + " 点";
  return "核验链接";
}

function Explain({ row, prior, limit, stopped }: { row: Entry; prior: Entry | undefined; limit: number; stopped: boolean }) {
  const paid = prior?.paid ?? 0;
  const held = prior?.held ?? 0;
  const total = paid + held + row.points;
  if (row.kind === "tool") return <p>两份检查都已返回。模拟核验链接消耗一次工具机会，模型点数不变。</p>;
  if (row.kind === "receipt") {
    const released = held - row.held;
    return <>
      <p className="budget-sum">释放 {released} 点，结算 {row.points} 点</p>
      <p>{stopped ? "停止后，介绍页的回执仍要入账。指南页从未发出，没有第二份回执。" : released === row.points
        ? "指南页实际输出了 4 个 token，正好用完这笔预留。" : "实际只输出了 1 个 token，余下的 " + (released - row.points) + " 点重新可用。"}</p>
    </>;
  }
  return <>
    <p className="budget-sum">{paid} + {held} + {row.points} = {total}</p>
    <p>{row.kind === "refused" ? <>还差 {total - limit} 点。<code>CREDIT_LIMIT</code> 拦下这笔请求，没有扣款。已发出的请求仍会结算。</>
      : <>可以发出。{row.id === "plan" ? "输入 4，最多输出 2，先预留 10 点。" : "输入 6，最多输出 4，先预留 18 点。"}{row.id === "guide" && held === 0 ? "介绍页的预留已经释放。" : ""}</>}</p>
  </>;
}

function Book({ rows, index, limit }: { rows: Entry[]; index: number; limit: number }) {
  const row = rows[index];
  if (!row) throw new Error("找不到模拟动作");
  const free = limit - row.paid - row.held;
  return (
    <section className="budget-book" aria-label="逐笔账本" aria-live="polite" aria-atomic="true">
      <div className="budget-book-name"><h3>{actor(row)} · {action(row)}</h3><span>{row.ms} ms</span></div>
      <div className="budget-bar" aria-hidden="true">
        <i style={{ width: row.paid / limit * 100 + "%" }} /><i style={{ width: row.held / limit * 100 + "%" }} />
      </div>
      <dl>
        <div><dt>已结算</dt><dd>{row.paid} 点</dd></div>
        <div><dt>预留中</dt><dd>{row.held} 点</dd></div>
        <div><dt>仍可用</dt><dd>{free} 点</dd></div>
      </dl>
      <div className="budget-detail">
        <p>{row.kind === "receipt" ? "回执到达" : row.kind === "tool" ? "工具执行" : "申请前 · 已结算 + 在途 + 本次"}</p>
        <Explain row={row} prior={rows[index - 1]} limit={limit} stopped={rows.slice(0, index).some(entry => entry.kind === "refused")} />
      </div>
    </section>
  );
}

export function BudgetLab({ children }: { children: ReactNode }) {
  const [answer, respond] = useState<"both" | "one" | null>(null);
  const [mode, setMode] = useState<Mode>("parallel");
  const [limit, setLimit] = useState(36);
  const [selected, select] = useState<number | null>(null);
  const [exploring, explore] = useState(false);
  const sample = lab[mode];
  const stopped = limit < sample.threshold;
  const rows = stopped ? sample.blocked : sample.allowed;
  const index = selected ?? rows.findIndex(row => row.id === "guide");
  function reset() { switchTo("parallel"); setLimit(36); }
  function switchTo(next: Mode) { explore(true); setMode(next); select(null); }
  return (
    <>
      <header className="project-cover">
        <div>
          <p className="project-kicker"><span />工程进阶 · 资源预算与成本控制</p>
          <h1>预算 <em>36</em> 点，<br />两笔请求都能发吗？</h1>
          <p className="project-lead">主任务已花 7 点。现在要同时检查介绍页和指南页。每笔输入 6 个 token，最多输出 4 个。输入每个 1 点，输出每个 3 点，按上限预留。</p>
          <div id="prediction">
            <div className="budget-choices" role="group" aria-label="先判断两笔请求能否同时发出">
              <button type="button" onClick={() => respond("both")} aria-pressed={answer === "both"}>两笔都能发</button>
              <button type="button" onClick={() => respond("one")} aria-pressed={answer === "one"}>只能先发一笔</button>
            </div>
            <p role="status">{answer && <>{answer === "both" ? "少算了一笔在途预留。" : "判断正确。"}每笔要预留 18 点。两笔同时发出需要 {lab.parallel.threshold} 点，超出题设 7 点。</>}</p>
            {answer && <a href="#ledger" className="editorial-link" onClick={reset}>核对第 5 毫秒 <Icon name="arrow" /></a>}
          </div>
        </div>
        {children}
      </header>
      <noscript><p>切换排程和回答问题需要 JavaScript。下方保留了 36 点的并行账本、例外回执和练习下载。</p></noscript>
      <section className="budget-section" id="ledger" data-waiting={!exploring && !answer} aria-labelledby="budget-heading">
        <p className="project-kicker"><span />01 · 模拟排程</p>
        <h2 id="budget-heading">等一份回执，结果会变吗？</h2>
        <p>先在上方判断，或直接切换排程、调整上限。点选一笔动作查账。串行会等介绍页在第 9 毫秒结算后再发第二笔。</p>
        <div className="budget-controls">
          <div role="group" aria-label="排程方式" className="budget-modes">
            <button type="button" aria-pressed={mode === "parallel"} onClick={() => switchTo("parallel")}>并行</button>
            <button type="button" aria-pressed={mode === "serial"} onClick={() => switchTo("serial")}>串行</button>
          </div>
          <div className="budget-range">
            <label htmlFor="budget-slider">点数上限</label>
            <input id="budget-slider" type="range" min="30" max="46" step="1" value={limit} aria-valuetext={limit + " 点"}
              onChange={event => { explore(true); setLimit(event.currentTarget.valueAsNumber); select(null); }} />
            <strong aria-hidden="true">{limit} 点</strong>
          </div>
          <button type="button" className="budget-reset" onClick={reset}><Icon name="reset" />恢复题设</button>
        </div>
        <div className="budget-grid budget-ledger">
          <div>
            <p className="budget-verdict" role="status">{mode === "parallel" ? "并行" : "串行"}需 {sample.threshold} 点，{stopped ? "还差 " + (sample.threshold - limit) + " 点" : "两笔都可以发出"}。</p>
            <ol aria-label="选择一笔动作查账" className="budget-list">
              {rows.map((row, i) => (
                <li key={row.id + row.kind}>
                  <button type="button" onClick={() => select(i)} aria-pressed={i === index}>
                    <span>{row.ms} ms</span><span>{actor(row)}</span><span>{action(row)}</span><Icon name="arrow" />
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <Book rows={rows} index={index} limit={limit} />
        </div>
        <details className="budget-compare">
          <summary>两笔都完成时，实际花了多少？ <Icon name="add" /></summary>
          <p>主任务 7 点，介绍页 9 点，指南页 18 点，合计 34 点。并行时要先预留两笔，最高占用 43 点。改成串行，34 点就够。上限不足时，模拟器会停止启动新动作，稍后收到账单也不会自动重试。</p>
        </details>
      </section>
    </>
  );
}

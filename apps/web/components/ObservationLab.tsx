"use client";

import Link from "next/link";
import { useState } from "react";
import { replayUrl } from "../lib/edition.js";
import { lab } from "../lib/observability-sample.js";
import { Icon } from "./Marks.js";

const { timing, firstMs, delegate, parallel, write, approval, context } = lab;
const number = (value: number) => value.toLocaleString("en-US");
const duration = (span: { startMs: number; endMs: number }) => span.endMs - span.startMs;
const position = (ms: number) => ((ms - firstMs) * 100 / timing.elapsedMs) + "%";
const names = ["主任务", "介绍子任务", "指南子任务", "工具", "审批"];

function Step({ step, label }: { step: number; label: string }) {
  return <Link className="obs-step" prefetch={false} href={replayUrl(lab.source.id, step)}>
    第 {step} 步 · {label} <Icon name="diagonal" />
  </Link>;
}

function Compare({ title, left, right, active, select }: {
  title: string; left: string; right: string; active: boolean; select: (active: boolean) => void;
}) {
  return <div className="obs-switch" role="group" aria-label={title}>
    <button type="button" aria-pressed={!active} onClick={() => select(false)}>{left}</button>
    <button type="button" aria-pressed={active} onClick={() => select(true)}>{right}</button>
  </div>;
}

function Timeline({ merged }: { merged: boolean }) {
  return <figure className="obs-chart">
    <figcaption>文档修复 <span>{number(timing.elapsedMs)} 毫秒</span></figcaption>
    <div className="obs-tracks" aria-hidden="true">
      <div className="obs-track obs-axis"><span>经过时间</span><div>
        {[0, 10, 20, 30, 40].map(time => <span key={time} style={{ left: position(firstMs + time * 1000) }}>{time}s</span>)}
      </div></div>
      {lab.tracks.map((track, i) => <div className="obs-track" key={track.agent} data-row={track.agent}>
        <span>{names[i]}</span>
        <div>{track.spans.map(span => <i key={span.step} style={{ left: position(span.startMs), right: "calc(100% - " + position(span.endMs) + ")" }} />)}</div>
      </div>)}
      <div className="obs-track obs-total"><span>{merged ? "去重" : "累计"}</span><div>
        {lab.bands.map(row => <i key={row.startMs} style={{ left: position(row.startMs), right: "calc(100% - " + position(row.endMs) + ")",
          height: (merged ? 1 : row.depth) * 7 + "px" }} />)}
      </div></div>
    </div>
    <p>前三行是模型请求。{merged ? "下排每个时刻只计一次。" : "下排越高，同时计时的活动越多。"}</p>
    <p className="sr">两次子任务的请求落在委派工具的区间内，写入工具中还包含审批。下方可展开查证。</p>
  </figure>;
}

export function Timing() {
  const [merged, setMerged] = useState(false);
  const pending = duration(approval);
  return <section className="obs-section" id="timing" aria-labelledby="timing-title">
    <div className="obs-heading">
      <div><p className="project-kicker"><span />01 · 运行时间</p><h2 id="timing-title">哪些时间算了两次？</h2></div>
      <Compare title="计算方式" left="逐段累计" right="合并去重" active={merged} select={setMerged} />
    </div>
    <div className="obs-grid">
      <Timeline merged={merged} />
      <div className="obs-reading">
        <div role="status" aria-atomic="true">
          <p>{merged ? "实际覆盖" : "逐段相加"}</p>
          <strong>{number(merged ? timing.coveredMs : timing.sumMs)} <small>毫秒</small></strong>
          {merged ? <p>比累计少了 {number(timing.extraMs)} 毫秒。还剩 {timing.uncoveredMs} 毫秒没有记录覆盖，暂时无法归因。</p>
            : <p>把每次请求、工具和审批的用时相加，比整次运行还长。切换到「合并去重」，看看同一毫秒被算了几遍。</p>}
        </div>
        <div className="obs-clues">
          <details>
            <summary>并行委派 <Icon name="add" /></summary>
            <p>委派持续 {number(duration(delegate))} 毫秒。第 21、22 步同时发出请求。接下来的 {number(duration(parallel))} 毫秒里，委派和两次请求重叠，累计时算了三遍。</p>
            <div className="obs-links"><Step step={delegate.step} label="委派" /><Step step={21} label="项目介绍" /><Step step={22} label="入门指南" /></div>
          </details>
          <details>
            <summary>写入审批 <Icon name="add" /></summary>
            <p>写入从第 {write.step} 到 {write.finish} 步，共 {number(duration(write))} 毫秒。第 {approval.step} 到 {approval.finish} 步的审批占了 {number(pending)} 毫秒。其余 {number(duration(write) - pending)} 毫秒还缺少文件操作的独立计时。</p>
            <div className="obs-links"><Step step={write.step} label="写入请求" /><Step step={approval.step} label="请求审批" /><Step step={write.finish} label="写入回执" /></div>
          </details>
        </div>
      </div>
    </div>
    {merged && <p className="obs-explain">有 {number(timing.overlapMs)} 毫秒存在重叠。其中 {number(timing.byDepthMs[2] ?? 0)} 毫秒算了两遍，另有 {number(timing.byDepthMs[3] ?? 0)} 毫秒算了三遍。多算的时间一共是 {number(timing.extraMs)} 毫秒。</p>}
  </section>;
}

export function ToolPairs() {
  const [selected, select] = useState(0);
  const pair = lab.pairs[selected];
  if (!pair) throw new Error("缺少同参调用");
  const links = pair.title === "check_links";
  return <section className="obs-section obs-grid" id="tools" aria-labelledby="tools-title">
    <div>
      <p className="project-kicker"><span />02 · 工具调用</p>
      <h2 id="tools-title">同样的调用，能删一次吗？</h2>
      <p>只比较同一任务里工具名和完整参数都相同的调用。选一对，看看中间发生了什么。</p>
      <div role="group" aria-label="三对同参调用" className="obs-pairs">
        {lab.pairs.map((item, i) => <button type="button" key={item.before} aria-pressed={i === selected} onClick={() => select(i)}>
          <code>{item.title}</code><span>{item.before} → {item.after}</span><Icon name="arrow" />
        </button>)}
      </div>
    </div>
    <div className="obs-reading obs-pair-result">
      <div role="status" aria-atomic="true">
        <h3>{links ? "修复前后，两次查验" : "写入后，再读一次"}</h3>
        <p>第 {pair.writes.join("、")} 步{links ? <>修改了两份文档。两条本地链接的通过数从 {pair.beforeCount}/2 变为 {pair.afterCount}/2。删掉复查，就无法确认修复结果。两条都通过也不能证明整站没有断链。</> : <>修改了 <code>{pair.title}</code>。第 {pair.after} 步读的是新内容。删掉这次读取，就失去了写后核对的机会。</>}</p>
      </div>
      <div className="obs-links"><Step step={pair.before} label="第一次调用" /><Step step={pair.after} label="第二次调用" /></div>
      <div className="obs-links"><Step step={pair.resultBefore} label="修改前结果" /><Step step={pair.resultAfter} label="修改后结果" /></div>
    </div>
  </section>;
}

export function ContextComparison() {
  const [same, setSame] = useState(false);
  const earlier = same ? context.previous : context.interleaved;
  const current = context.current;
  return <section className="obs-section" id="context" aria-labelledby="context-title">
    <div className="obs-heading">
      <div><p className="project-kicker"><span />03 · 请求快照</p><h2 id="context-title">该和哪一次请求比？</h2></div>
      <Compare title="请求范围" left="按全局顺序" right="只看主任务" active={same} select={setSame} />
    </div>
    <div className="obs-grid">
      <div className="obs-tokens">
        {[earlier, current].map(r => <div key={r.step}>
          <div><Step step={r.step} label={r.agent === "main" ? "主任务" : "指南子任务"} /><b>{number(r.inputTokens)} token</b></div>
          <div className="obs-meter" aria-hidden="true"><i style={{ width: (100 * r.inputTokens / current.inputTokens) + "%" }} /></div>
          <p>{r.messageCount} 条消息 · 工具来源步号 {r.toolSteps.join("、")}</p>
        </div>)}
      </div>
      <div className="obs-reading" role="status" aria-atomic="true">
        <p>{same ? "同一任务，输入增长" : "跨任务相减，增量不可信"}</p>
        <strong>+{number(current.inputTokens - earlier.inputTokens)} <small>token</small></strong>
        {same ? <p>第 10 到 58 步之间，主任务收到两次读取和一次委派的结果。消息从 {earlier.messageCount} 条增至 {current.messageCount} 条，无法把全部增量算在一条工具消息上。</p>
          : <p>第 50 步属于指南子任务，第 58 步属于主任务。它们在请求列表里相邻，输入却来自不同任务。切换到「只看主任务」再比一次。</p>}
      </div>
    </div>
  </section>;
}

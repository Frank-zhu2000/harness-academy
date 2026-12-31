"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { faults } from "../lib/fault-questions.js";
import { normal, samples } from "../lib/fault-samples.js";
import { Icon } from "./Marks.js";
import { CommandBlock } from "./lesson/StudyControls.js";

type Question = (typeof faults)[number];
type Mode = "normal" | "broken" | "fixed";
const modes: { id: Mode; label: string }[] = [
  { id: "normal", label: "正常运行" }, { id: "broken", label: "注入故障" }, { id: "fixed", label: "修复后" },
];
const number = (value: number) => String(value).padStart(2, "0");

// 定位到本关决定性的原始事件，仍可从头逐条回看。
function keyStep(question: Question, events: string[]) {
  const markers = {
    timeout: "超时处理", duplicate: "重复调用", approval: "审批凭据",
    write: "读回", context: "模型请求", memory: "模型请求",
  };
  return Math.max(0, events.findIndex(e => e.startsWith(markers[question.id])));
}

function eventDetail(event: string, request: typeof normal.request) {
  if (event.startsWith("模型请求 · ")) {
    return [
      "约定 · " + (request.memory.join("、") || "无"),
      ...request.messages.map(msg => [msg.role === "tool" ? "回执" : "调用", msg.id, msg.text].join(" · ")),
    ].join("\n");
  }
  const body = event.slice(event.indexOf(" · ") + 3);
  if (event.startsWith("超时处理 · ")) {
    if (body === "repeat") return "再次写入 · repeat";
    if (body === "inspect") return "先读回，再核对 · inspect";
  }
  return body;
}

function Evidence({ question }: { question: Question }) {
  const pair = samples[question.id];
  const [mode, setMode] = useState<Mode>("broken");
  const [step, setStep] = useState(() => keyStep(question, pair.broken.events));
  const trace = mode === "normal" ? normal : pair[mode];
  const { events } = trace;
  const current = events[step] ?? "";
  const comment = mode === "normal" ? "对照班次没有注入故障。写入一次，读回的正文与获批稿一致。" : question[mode];
  return (
    <section className="fault-evidence" data-fault-evidence aria-label="对照运行证据">
      <div className="fault-modes" role="group" aria-label="选择运行状态">
        {modes.map(item => (
          <button key={item.id} aria-pressed={mode === item.id} onClick={() => {
            const target = item.id === "normal" ? normal : pair[item.id];
            setMode(item.id);
            setStep(item.id === "normal" ? 0 : keyStep(question, target.events));
          }}>{item.label}</button>
        ))}
      </div>
      <div className="fault-logbook">
        <div className="fault-caption">
          <span>模拟记录 · {mode === "normal" ? "normal" : pair.key}</span>
          <span>{mode === "fixed" ? "参考策略" : "起始策略"}</span>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <div className="fault-readout"><span>第 {number(step + 1)} / {number(events.length)} 步</span>
            <strong>{current.split(" · ")[0]}</strong></div>
          <pre className="fault-line">{eventDetail(current, trace.request)}</pre>
        </div>
        <div className="fault-controls">
          <button onClick={() => setStep(0)}>第一步</button>
          <button disabled={step === 0} onClick={() => setStep(step - 1)}>上一步</button>
          <button disabled={step >= events.length - 1} onClick={() => setStep(step + 1)}>下一步</button>
        </div>
      </div>
      <div className="fault-result" aria-live="polite">
        <p data-fault-summary>终态 <code>{trace.status}</code> · {trace.writes} 次写入尝试</p>
        <p>{comment}</p>
        <p data-fault-file><code>handoff.md</code> {trace.file}</p>
        {Object.entries(trace.otherFiles).map(([path, text]) => (
          <p key={path}>额外文件 <code>{path}</code> {String(text)}</p>
        ))}
      </div>
      <details className="fault-all">
        <summary>查看完整记录（{events.length} 步）<Icon name="add" /></summary>
        <ol>{events.map((event, i) => (
          <li key={i}><button data-fault-log aria-current={i === step ? "step" : undefined} onClick={() => setStep(i)}>{event}</button></li>
        ))}</ol>
      </details>
      <div className="fault-reproduce">
        <h3>在本机复现</h3>
        <p>用起始包或参考包运行相同命令，对照 <code>policy.ts</code> 中的 <code>{question.method}</code>。再换一个条件，复查整组。</p>
        <CommandBlock>{["node lab-cli.ts " + pair.key, "node lab-cli.ts " + question.probe, "node lab-cli.ts check " + question.id].join("\n")}</CommandBlock>
        <a className="editorial-link" href="#practice">前往练习包 <Icon name="arrow" /></a>
      </div>
    </section>
  );
}

function Prediction({ question, index, next }: { question: Question; index: number; next: () => void }) {
  const [answer, setAnswer] = useState<number>();
  const selection = answer === undefined ? undefined : question.choices[answer];
  const feedback = useRef<HTMLDivElement>(null);
  const options = useRef<HTMLDivElement>(null);
  const retrying = useRef(false);
  useEffect(() => {
    if (selection) {
      feedback.current?.focus({ preventScroll: true });
      feedback.current?.scrollIntoView({ block: "nearest" });
    } else if (retrying.current) {
      options.current?.querySelector("button")?.focus();
      retrying.current = false;
    }
  }, [selection]);
  return (
    <article className="fault-task" aria-labelledby="question-title">
      <p className="eyebrow">第 {number(index + 1)} 关 / {question.label}</p>
      <h2 id="question-title" tabIndex={-1}>{question.title}</h2>
      <p className="fault-setup">{question.setup}</p>
      <div ref={options} role="group" aria-labelledby="question-title" className="fault-options">
        {question.choices.map((choice, i) => (
          <button key={choice.text} data-fault-option aria-pressed={answer === i} onClick={() => setAnswer(i)}>
            <span>{String.fromCharCode(65 + i)}</span>{choice.text}
            {answer === i && <Icon name={choice.right ? "done" : "close"} />}
          </button>
        ))}
      </div>
      {selection ? (
        <>
          <div className="fault-feedback" ref={feedback} data-fault-feedback data-right={selection.right} tabIndex={-1} role="region" aria-label="判断解析">
            <strong>{selection.right ? "判断正确" : "判断有误，看看原因"}</strong>
            <p>{selection.why}</p>
            <div>
              <Link prefetch={false} href={question.href}>{question.lesson} <Icon name="arrow" /></Link>
              <button onClick={() => { retrying.current = true; setAnswer(undefined); }}>重新判断</button>
            </div>
          </div>
          <Evidence key={answer} question={question} />
          <div className="fault-next">
            <button className="primary" onClick={next}>{index === faults.length - 1 ? "回到第一关" : "下一关"} <Icon name="arrow" /></button>
          </div>
        </>
      ) : <p className="fault-invite">选一项，查看判断依据和三种运行记录。</p>}
    </article>
  );
}

export function FaultLab() {
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const section = useRef<HTMLElement>(null);
  const active = faults[index];
  useEffect(() => {
    function follow() {
      const hash = location.hash.slice(1);
      if (hash === "practice" || hash === "retry-idempotency" || hash === "experiments" || hash === "main") return;
      const id = faults.findIndex(q => q.id === hash);
      setIndex(Math.max(0, id));
      if (id >= 0) requestAnimationFrame(() => {
        const heading = section.current?.querySelector("h2");
        heading?.focus({ preventScroll: true });
        section.current?.scrollIntoView({ block: "start" });
      });
    }
    follow();
    setReady(true);
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  if (!active) return null;
  function go(position: number) {
    const target = faults[position];
    if (!target) return;
    if (position !== index) setIndex(position);
    if (location.hash !== "#" + target.id) location.hash = target.id;
  }
  return (
    <section ref={section} className="fault-workbench" id="experiments" aria-label="六次值班判断" data-ready={ready}>
      <nav aria-label="实验关卡" className="fault-nav">
        <p>实验目录 <span>06</span></p>
        {faults.map((q, i) => <button key={q.id} aria-current={i === index ? "step" : undefined} disabled={!ready} onClick={() => go(i)}>
          <span>{number(i + 1)}</span>{q.label}{i === index && <Icon name="arrow" />}
        </button>)}
      </nav>
      <Prediction key={active.id} question={active} index={index} next={() => go((index + 1) % faults.length)} />
    </section>
  );
}

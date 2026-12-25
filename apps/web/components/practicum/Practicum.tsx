"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createStaticTraceSource } from "../../lib/trace-source.js";
import { useStaticResource } from "../../lib/use-static-resource.js";
import { buildPracticum, featured, findRecords, practicumTrace, tasks } from "../../lib/practicum.js";
import type { Answer, RecordRow } from "../../lib/practicum.js";
import { required } from "../../lib/evidence.js";
import { two } from "../../lib/edition.js";
import { Icon } from "../Marks.js";
import { FinishPracticum } from "../StudyProgress.js";
import { Entry, Replay } from "./Entry.js";
import { Review } from "./Review.js";

const source = createStaticTraceSource(process.env.NEXT_PUBLIC_BASE_PATH ?? "");
async function load(id: string, signal: AbortSignal) {
  const trace = await source.load(id, signal);
  const records = buildPracticum(trace);
  return { records, capture: trace.capture, source: trace.source };
}

function Heading({ guided = false, toggle, jump }: {
  guided?: boolean;
  toggle?: () => void;
  jump?: (n: number) => void;
}) {
  return (
    <section className="banner" aria-labelledby="title">
      <div className="measure heading">
        <div className="copy">
          <h1 id="title">
            两次报错，<em>能否验收？</em>
          </h1>
          <p>
            {guided ? "两个子任务都遇到读取错误，主任务却说链接已修好。" : "文档修复过程中出现两次报错，最终报告却说链接已修好。"}
            <br />
            查阅这次运行，给出四项判断，并为每一项引用证据。
          </p>
          <div className="byline">
            <i />
            真实录制<span>108 个事件</span>
            <span>19 份请求快照</span>
            <button
              id="toggleGuide"
              aria-controls="guideLinks"
              aria-expanded={guided}
              onClick={toggle}
              disabled={!toggle}
            >
              {guided ? "收起引导" : "显示引导"}
            </button>
          </div>
        </div>
        <div
          className="weave"
          id="guideLinks"
          role={guided ? "group" : undefined}
          aria-label={guided ? "定位两次报错" : undefined}
        >
          {guided && (
            <>
              <button
                data-jump="37"
                disabled={!jump}
                onClick={() => jump?.(37)}
                aria-label="37 README.md，查看该子任务的报错"
              >
                <span>
                  <b>37</b> README.md
                </span>
              </button>
              <button
                data-jump="43"
                disabled={!jump}
                onClick={() => jump?.(43)}
                aria-label="43 docs/guide.md，查看该子任务的报错"
              >
                <span>
                  <b>43</b> docs/guide.md
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export function Practicum({ slug }: { slug: string }) {
  const { state, retry } = useStaticResource(practicumTrace, load, "无法加载实战记录");
  return (
    <div className="practicum">
      {state.kind === "ready" ? (
        <>
          <Workspace records={state.data.records} />
          <footer className="measure">
            <details>
              <summary>录制来源与范围</summary>
              <p>
                <Link prefetch={false} href={"/learn/" + slug + "/"}>
                  第六课
                </Link>{" "}
                ·{" "}
                <Link prefetch={false} href="/cases/repo-review/?branch=live">
                  文档修复案例
                </Link>{" "}
                · <Replay step={1} label="完整回放" />
              </p>
              {state.data.source.kind === "pinned" && (
                <p>
                  <code>{state.data.source.tag}</code> · <code>{state.data.source.commit.slice(0, 7)}</code> ·{" "}
                  <code>{practicumTrace}</code>
                </p>
              )}
              <p>
                {state.data.capture.recordedAt.slice(0, 10)} UTC，{state.data.capture.modelLabel}{" "}
                的已审阅脱敏录制。所有操作只查阅历史数据，回放在新标签页打开。
              </p>
            </details>
            <p>作答仅在本页有效，刷新后清空。</p>
          </footer>
        </>
      ) : (
        <>
          <Heading />
          <div className="loading measure">
            {state.kind === "error" ? (
              <>
                <p role="alert">实战暂不可用。{state.message}</p>
                <button onClick={retry}>重新加载</button>
              </>
            ) : (
              <p role="status">正在加载已审阅的运行记录…</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

type View = "records" | "sheet";
const fresh = (): Answer[] => tasks.map(() => ({ choice: null, pins: [] }));
const narrow = () => window.matchMedia("(max-width: 859px)").matches;
const top = () => Math.round(window.scrollY + (document.getElementById("work")?.getBoundingClientRect().top ?? 0));
function focus(selector: string) {
  document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
}

function Workspace({ records }: { records: RecordRow[] }) {
  const [answers, setAnswers] = useState(fresh);
  const [active, setActive] = useState(0);
  const [view, setView] = useState<View>("records");
  const [guided, setGuided] = useState(false);
  const [all, setAll] = useState(true);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<number[]>([]);
  const [report, setReport] = useState(false);
  const [edited, setEdited] = useState(false);
  const [message, say] = useState("");
  const offsets = useRef({ records: 0, sheet: 0 });
  const current = required(answers[active], "实战回答");
  const task = required(tasks[active], "实战问题");
  const filtered = findRecords(records, query, all, guided);
  const instruction = guided ? task.prompt : "先引用直接证据。查报错或授权时，可附上对应的调用或申请。";
  function setAnswer(answer: Answer) {
    setAnswers(answers.map((a, i) => (active === i ? answer : a)));
  }
  function cite(n: number, removing = false) {
    const pinned = current.pins.includes(n);
    const pins = pinned ? current.pins.filter(i => i !== n) : [...current.pins, n].sort((a, b) => a - b);
    flushSync(() => setAnswer({ ...current, pins }));
    if (removing) focus("#citations button[data-remove],#locate");
    say((pinned ? "已移除" : "已引用") + "第 " + n + " 步，当前共 " + pins.length + " 条。");
  }
  // 每一栏按实战区起点保存相对位置，首屏仍可见时偏移量可以是负值。
  function change(to: View) {
    if (view === to) return;
    offsets.current[view] = window.scrollY - top();
    flushSync(() => setView(to));
    window.scrollTo(0, top() + offsets.current[to]);
  }
  function filter(showAll: boolean) {
    setAll(showAll);
    setQuery("");
    setSearch(false);
    document.getElementById("log")?.scrollTo(0, 0);
  }
  function toggleGuide() {
    const show = !guided;
    setGuided(show);
    setView("records");
    setOpened(show ? [37] : []);
    filter(!show);
    offsets.current.records = 0;
    if (report) {
      say(show ? "已展开全部解析，保留你的作答。" : "已收起解析，可逐题查看。保留你的作答。");
    } else {
      say(show ? "已显示引导和精选记录，保留你的作答。" : "已恢复独立查证，保留你的作答。");
    }
  }
  function jump(n: number) {
    flushSync(() => {
      setReport(false);
      setView("records");
      if (!filtered.some(r => r.event.seq === n)) filter(true);
      if (!opened.includes(n)) setOpened([...opened, n]);
    });
    const element = document.getElementById("open-" + n);
    const log = document.getElementById("log");
    if (!element || !log) return;
    if (narrow()) window.scrollBy(0, element.getBoundingClientRect().top - 72);
    else {
      if (log.getBoundingClientRect().top < 0 || log.getBoundingClientRect().top > innerHeight * 0.5)
        window.scrollTo(0, top());
      log.scrollTop += element.getBoundingClientRect().top - log.getBoundingClientRect().top - 14;
    }
    element.focus({ preventScroll: true });
  }
  function part(i: number) {
    offsets.current.sheet = 0;
    flushSync(() => {
      setReport(false);
      setActive(i);
      setView("sheet");
    });
    if (narrow() || window.scrollY > top()) window.scrollTo(0, top());
    focus("#question");
    say("第 " + (i + 1) + " 项。" + tasks[i]?.question);
  }
  function submit() {
    const empty = answers.findIndex(a => a.choice === null || !a.pins.length);
    if (empty >= 0) {
      part(empty);
      say("请先完成第 " + (empty + 1) + " 项的判断和引用。");
      return;
    }
    flushSync(() => {
      setReport(true);
      setEdited(true);
    });
    window.scrollTo(0, top());
    focus("#report h2");
  }
  function reset() {
    offsets.current = { sheet: 0, records: 0 };
    flushSync(() => {
      setAnswers(fresh());
      setActive(0);
      setEdited(false);
      setReport(false);
      setOpened(guided ? [37] : []);
      filter(!guided);
      setView("records");
    });
    window.scrollTo(0, top());
    focus("#work");
    say("判断和引用已清空。");
  }
  function find(show: boolean) {
    flushSync(() => {
      setSearch(show);
      setQuery("");
    });
    focus(show ? "#search" : "#toggleSearch");
  }
  return (
    <>
      <Heading guided={guided} toggle={toggleGuide} jump={jump} />
      <div className="sr" role="status" aria-atomic="true">
        {message}
      </div>
      <div id="work" className="measure workspace" tabIndex={-1}>
        {report && <Review answers={answers} guided={guided} edit={part} reset={reset} />}
        <nav className="switch" aria-label="实战区" hidden={report}>
          <button
            data-view="records"
            aria-controls="records"
            aria-pressed={view === "records"}
            onClick={() => change("records")}
          >
            查记录
          </button>
          <button
            data-view="sheet"
            aria-controls="sheet"
            aria-pressed={view === "sheet"}
            onClick={() => change("sheet")}
          >
            我的判断 {current.pins.length > 0 && <span>· {current.pins.length}</span>}
          </button>
        </nav>
        <div id="panels" data-view={view} hidden={report}>
          <section id="records" aria-labelledby="recordHeading">
            <div id="mobileQ">
              <div>
                <span>
                  {two(active + 1)} / {two(tasks.length)}
                </span>{" "}
                {task.question}
              </div>
              <p>{instruction}</p>
            </div>
            <div className="row tools">
              <h2 id="recordHeading">运行记录</h2>
              <div className="filters" role="group" aria-label="筛选记录">
                {guided && (
                  <button aria-pressed={!all && !query.trim()} onClick={() => filter(false)}>
                    精选 <span>{featured.length}</span>
                  </button>
                )}
                <button aria-pressed={all && !query.trim()} onClick={() => filter(true)}>
                  全部 <span>{records.length}</span>
                </button>
              </div>
              <button
                className="iconbtn"
                id="toggleSearch"
                aria-label="搜索记录"
                aria-expanded={search}
                aria-controls="find"
                onClick={() => find(!search)}
              >
                <Icon name="search" />
              </button>
            </div>
            <div id="find" hidden={!search}>
              <input
                id="search"
                type="search"
                aria-label="搜索全部记录"
                placeholder="搜步骤、文件、工具或消息"
                autoComplete="off"
                spellCheck={false}
                value={query}
                onChange={e => {
                  setQuery(e.target.value);
                  document.getElementById("log")?.scrollTo(0, 0);
                }}
                onKeyDown={e => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    find(false);
                  }
                }}
              />
              <span role="status">{filtered.length} 条</span>
              <button id="clearSearch" onClick={() => find(false)}>
                收起
              </button>
            </div>
            <a className="bypass" href="#sheet" id="skip">
              跳到我的判断
            </a>
            <div id="log" tabIndex={0} role="region" aria-label="可滚动的事件记录">
              {filtered.length === 0 && <p className="empty">没有匹配的记录。试试文件名或步骤编号。</p>}
              {filtered.map(row => {
                const n = row.event.seq;
                const expanded = opened.includes(n);
                return (
                  <Entry
                    key={row.event.id}
                    row={row}
                    expanded={expanded}
                    guided={guided}
                    searching={!!query.trim()}
                    pinned={current.pins.includes(n)}
                    toggle={() => setOpened(expanded ? opened.filter(i => i !== n) : [...opened, n])}
                    cite={() => cite(n)}
                    jump={jump}
                  />
                );
              })}
            </div>
          </section>
          <section id="sheet" aria-label="我的判断" tabIndex={-1}>
            <div className="row sheetTitle">
              <h2>我的判断</h2>
              <span>
                第 {active + 1} 项，共 {tasks.length} 项
              </span>
            </div>
            <nav className="taskNav" aria-label="四项判断">
              {tasks.map((t, i) => (
                <button
                  key={t.name}
                  onClick={() => part(i)}
                  aria-current={active === i ? "step" : undefined}
                  className={answers[i]?.choice !== null && answers[i]?.pins.length ? "ready" : ""}
                >
                  <b>{two(i + 1)}</b>
                  {t.name}
                  <Icon name="done" />
                </button>
              ))}
            </nav>
            <h3 id="question" tabIndex={-1}>
              {task.question}
            </h3>
            <fieldset key={active} aria-labelledby="question">
              {task.choices.map((a, i) => (
                <label key={a}>
                  <input
                    type="radio"
                    name="verdict"
                    checked={current.choice === i}
                    onChange={() => setAnswer({ ...current, choice: i })}
                  />
                  <span>{a}</span>
                </label>
              ))}
            </fieldset>
            <div className="evidence">
              <h4>引用证据</h4>
              <p>{instruction}</p>
              <div id="citations">
                {current.pins.map(n => (
                  <span key={n} className="citation">
                    <button
                      onClick={() => jump(n)}
                      aria-label={"步骤 " + two(n) + "，返回" + (guided ? records[n - 1]?.title : "原始记录")}
                    >
                      步骤 {two(n)}
                    </button>
                    <button data-remove={n} onClick={() => cite(n, true)} aria-label={"移除第 " + n + " 步"}>
                      <Icon name="close" />
                    </button>
                  </span>
                ))}
                {!current.pins.length && (
                  <button
                    id="locate"
                    onClick={() => {
                      if (narrow()) change("records");
                      document.getElementById("log")?.focus();
                    }}
                  >
                    <Icon name="add" />
                    去记录中引用
                  </button>
                )}
              </div>
            </div>
            <div className="row actions">
              {active > 0 && (
                <button className="prev" onClick={() => part(active - 1)}>
                  <Icon name="arrow" />
                  上一项
                </button>
              )}
              {edited && active < tasks.length - 1 && <button onClick={submit}>返回复盘</button>}
              <button
                id="next"
                disabled={current.choice === null || !current.pins.length}
                className="primary"
                onClick={() => (active === tasks.length - 1 ? submit() : part(active + 1))}
              >
                {active === tasks.length - 1 ? "提交复盘" : "下一项"}
                <Icon name="arrow" />
              </button>
            </div>
          </section>
        </div>
        {!report && <FinishPracticum passed={false} />}
      </div>
    </>
  );
}

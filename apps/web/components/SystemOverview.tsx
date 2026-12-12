"use client";

import { useId, useState } from "react";

const actors = {
  user: "用户",
  model: "模型",
  host: "宿主",
  tool: "工具",
};

type Step = {
  title: string;
  actor: keyof typeof actors;
  text: string;
};

type Route = {
  label: string;
  summary: string;
  steps: readonly Step[];
};

const input: Step = {
  title: "任务输入", actor: "user", text: "用户交给宿主一项任务，例如读取一份需求。",
};
const model: Step = {
  title: "模型决定", actor: "model", text: "模型根据这轮请求决定直接回答，还是提出工具调用。",
};
const toolRequest: Step = {
  title: "发起工具请求", actor: "model", text: "模型提出工具名、参数和调用编号。提出请求不等于执行。",
};
const nextRequest: Step = {
  title: "准备下一轮", actor: "host", text: "如果任务还要继续，宿主将结果带入下一轮请求，再交给模型判断。",
};

type RouteId = "allowed" | "denied" | "direct";
const routeIds: readonly RouteId[] = ["allowed", "denied", "direct"];

const routes: Record<RouteId, Route> = {
  allowed: {
    label: "允许执行",
    summary: "宿主通过权限检查后才执行工具；结果回到模型。",
    steps: [
      input, model, toolRequest,
      { title: "检查权限", actor: "host", text: "宿主校验工具和参数，按运行模式检查权限。需要审批的操作须先确认本次调用。" },
      { title: "执行工具", actor: "tool", text: "宿主按核对过的参数调用已登记的工具，例如读取工作区内的需求文件。" },
      { title: "回填结果", actor: "host", text: "工具输出作为消息写回，由同一个调用编号与原请求配对。" },
      nextRequest,
    ],
  },
  denied: {
    label: "权限拒绝",
    summary: "宿主只回填拒绝结果，未获准的动作没有执行。",
    steps: [
      input, model, toolRequest,
      { title: "检查权限", actor: "host", text: "运行模式不允许这次操作，或用户没有批准这次调用。计划获批不等于写入获批。" },
      { title: "跳过执行", actor: "host", text: "宿主不执行本次工具调用，目标文件不会被它改写。" },
      { title: "回填结果", actor: "host", text: "宿主回填对应调用编号的拒绝结果，而不是工具实际执行的输出。" },
      nextRequest,
    ],
  },
  direct: {
    label: "模型直接回答",
    summary: "这次任务在给出回答后结束，不进入工具分支。",
    steps: [
      input, model,
      { title: "直接返回回答", actor: "host", text: "宿主把回答交给用户。这条路径没有工具调用，也没有工具结果或下一轮请求。" },
    ],
  },
};

export function SystemOverview() {
  const radioGroup = useId();
  const [routeId, setRouteId] = useState<RouteId>("allowed");
  const route = routes[routeId];

  return <section className="system-overview" aria-labelledby="system-overview-title">
    <header className="overview-heading">
      <p className="eyebrow">从任务到结果</p>
      <h2 id="system-overview-title">系统总览</h2>
      <p>模型提出下一步，宿主决定能不能执行。展开看看允许、拒绝和直接回答三条路径有什么不同。</p>
    </header>
    <details className="overview-disclosure">
      <summary>查看运行流程</summary>
      <div className="overview-body">
        <p className="overview-note">这是教学示意，切换路径不会调用模型或执行工具。</p>
        <fieldset className="overview-switcher">
          <legend>选择一种运行路径</legend>
          <div className="overview-options">
            {routeIds.map(id => <label key={id}>
              <input type="radio" name={radioGroup} checked={routeId === id} onChange={() => setRouteId(id)} />
              {routes[id].label}
            </label>)}
          </div>
        </fieldset>
        <p className="overview-status" data-path={routeId} role="status"><strong>{route.label}：</strong>{route.summary}</p>
        <ol className="overview-flow" data-path={routeId} aria-label="当前路径的步骤">
          {route.steps.map(step => <li key={step.title}>
            <span className={step.actor === "model" || step.actor === "tool" ? "source-badge " + step.actor : "source-badge"}>{actors[step.actor]}</span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
          </li>)}
        </ol>
        <dl className="overview-context">
          <div><dt>下一轮上下文</dt><dd>如果还要请求模型，宿主会整理当轮消息和可用工具。它可以追加结果、清理旧内容或用摘要替换旧消息，而不是把所有历史原样再发一次。</dd></div>
          <div><dt>历史请求快照</dt><dd>每次请求前，宿主保存当时交给模型的消息和工具定义。后续清理或摘要只影响新的请求，不会改写之前的快照。</dd></div>
        </dl>
      </div>
    </details>
  </section>;
}

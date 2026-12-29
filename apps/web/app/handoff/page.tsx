import Link from "next/link";
import { Icon } from "../../components/Marks.js";
import { CommandBlock } from "../../components/lesson/StudyControls.js";
import { assetPath } from "../../lib/paths.js";
import "../../styles/project.css";
import "../../styles/handoff.css";

export const metadata = {
  title: "独立构建挑战 · 值班交接助手",
  description: "用一个 TypeScript 入口组织工具循环、正文审批、写后核验与跨班记忆。下载离线起始包，用 20 个场景检验你的实现。",
};

const scenes = [
  {
    mode: "once", question: "只发一次请求，模型看到了什么？",
    clue: "找到两行读取记录，再数一遍真正发出的请求。把请求中的 receipts 和终端里能读到的内容分开看。",
    href: "/learn/minimal-loop/#result-code", lesson: "第一课 · 工具结果如何进入请求",
  },
  {
    mode: "deny", question: "计划获批，交接单就改了吗？",
    clue: "先看批准的是计划还是正文，再核对写入次数与工作区里的最后一份稿件。",
    href: "/learn/permissions-planning/#read-2", lesson: "第三课 · 核对审批内容",
  },
  {
    mode: "stale", question: "工具说写好了，为什么还有旧稿？",
    clue: "把批准的正文与写后读回的文本逐字对照。两者不一致时，你的程序还会申请保存约定吗？",
    href: "/learn/permissions-planning/#replay", lesson: "第三课 · 比较写入与读回",
  },
  {
    mode: "next", question: "下一班真的收到了约定吗？",
    clue: "对照会话 A 的保存记录与会话 B 的第一份请求。找出沿用的约定，再检查上一班的工具回执有没有混进来。",
    href: "/learn/subagents-memory/#memory", lesson: "第六课 · 在新会话加载记忆",
  },
];

// 两组笔触分别从服务记录和告警出发，在换班时刻汇成同一页交接单。
function threads(side: number) {
  return Array.from({ length: 23 }, (_, i) => {
    const t = i / 22;
    const h = side * (76 + 106 * t);
    const rise = side * (18 + 86 * t);
    const tail = -side * (24 + 65 * t);
    return "M36 " + side * 79 + " C154 " + h + " 204 " + rise + " 310 0 S464 " + tail + " 604 0";
  }).join("");
}

function ShiftChange() {
  return (
    <figure className="shift-flow" aria-label="17 点 30 分，服务记录和告警记录汇成一份交接单">
      <svg viewBox="0 0 650 328" aria-hidden="true">
        <g transform="translate(0 164)">
          <circle cx="310" r="138" stroke="#97a590" strokeDasharray="1 6" strokeWidth="1" />
          <path d="M310 -114V112" stroke="#ac8953" strokeDasharray="2 6" strokeWidth="1" />
          <path d={threads(-1)} stroke="#237562" strokeWidth="0.9" />
          <path d={threads(1)} stroke="#ab7536" strokeWidth="0.9" />
          {[[36, -79], [36, 79], [310, 0], [604, 0]].map(([x, y]) => (
            <g key={String(x) + "/" + String(y)} stroke="none">
              <circle cx={x} cy={y} r="8.2" fill="var(--paper)" stroke="var(--gold)" strokeWidth="1.5" />
              <circle cx={x} cy={y} r="3.5" fill={y === 79 ? "var(--gold)" : "var(--pine)"} />
            </g>
          ))}
        </g>
      </svg>
      <span aria-hidden="true">service.md</span><span aria-hidden="true">alerts.md</span>
      <span aria-hidden="true">17:30</span><span aria-hidden="true">handoff.md</span>
    </figure>
  );
}

export default function HandoffPage() {
  return (
    <div className="measure project handoff">
      <header className="project-cover">
        <div>
          <p className="project-kicker"><span />独立构建挑战</p>
          <h1>亲手写一个<br />值班交接助手。</h1>
          <p className="project-lead">搜索刚恢复，队列还要复查。换班前，让你的 Harness 把两份记录整理成一份经人确认、能当场核对的交接单。</p>
          <div className="project-links">
            <a className="primary" download href={assetPath("/downloads/Shift-Handoff-Starter.zip")}>下载起始包 <Icon name="diagonal" /></a>
            <a href="#brief">阅读任务书 <Icon name="arrow" /></a>
          </div>
        </div>
        <ShiftChange />
      </header>
      <div className="shift-desk" id="brief">
        <section aria-labelledby="brief-title">
          <h2 id="brief-title">你的任务书</h2>
          <p>解压后进入 <code>shift-handoff</code> 目录，用 Node.js 22.22.2 运行下面两条命令。无需安装依赖或配置密钥。</p>
          <CommandBlock>{"node demo.ts\nnode check.ts"}</CommandBlock>
          <p>首次出现「未实现」和 <strong>0 / 20</strong> 是预期结果。读完包里的 <code>README.md</code> 与 <code>types.ts</code>，在 <code>harness.ts</code> 里实现 <code>runShift</code>。循环怎么写、函数怎么拆，由你决定。</p>
          <p>脚本模型负责拟稿。你要决定什么时候回填工具结果，能把哪份稿件写入 <code>handoff.md</code>，哪些约定能留给下一班。</p>
        </section>
        <section id="evidence" aria-labelledby="evidence-title">
          <h2 id="evidence-title">用四个场景检验判断</h2>
          <p>先预测最后一条记录，再运行对应命令。卡住时展开提示。</p>
          {scenes.map(scene => (
            <details key={scene.mode}>
              <summary>
                <span>{scene.question}<code>node demo.ts {scene.mode}</code></span>
                <Icon name="add" />
              </summary>
              <p>{scene.clue}</p>
              <Link className="editorial-link" prefetch={false} href={scene.href}>{scene.lesson} <Icon name="arrow" /></Link>
            </details>
          ))}
        </section>
      </div>
      <section className="shift-finish" aria-labelledby="shift-done">
        <div>
          <h2 id="shift-done">准备好交班了吗？</h2>
          <p>再跑一次 <code>node check.ts</code>。看到 <strong>20 / 20</strong> 后，试着用一份请求、一条读回记录和下一班的输入解释你的实现。</p>
        </div>
        <details>
          <summary>对照参考解 <Icon name="add" /></summary>
          <p>解压到另一个目录，保留自己的实现。参考包里附有 <code>NOTES.md</code>，可以对照同一组命令的输出。</p>
          <a className="editorial-link" download href={assetPath("/downloads/Shift-Handoff-Reference.zip")}>下载参考解 <Icon name="diagonal" /></a>
        </details>
      </section>
      <Link className="editorial-link" href="/fault-lab/" prefetch={false}>
        进入故障注入实验室，试试写入超时 <Icon name="arrow" />
      </Link>
      <p className="project-notice">模型和审批均由本机脚本模拟。工作区与记忆只在本次进程内有效。网页不接收你的代码或终端成绩。</p>
    </div>
  );
}

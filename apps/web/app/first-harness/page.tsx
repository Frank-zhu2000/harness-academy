import { Icon } from "../../components/Marks.js";
import { Thread } from "../../components/project/Thread.js";
import { Workshop } from "../../components/project/Workshop.js";
import { assetPath } from "../../lib/paths.js";
import { projectSteps } from "../../lib/first-harness.js";
import "../../styles/project.css";

export const metadata = {
  title: "毕业项目 · 亲手搭建你的第一个 Harness",
  description: "在本机用一个 TypeScript 文件搭建问候助手。六步实现模型循环、工具、审批、上下文、技能与记忆。",
};

const total = projectSteps.reduce((sum, step) => sum + step.checks, 0);

export default function FirstHarnessPage() {
  return (
    <div className="project measure">
      <header className="project-cover">
        <div>
          <p className="project-kicker">毕业项目 <span /> 六步 · {total} 项检查</p>
          <h1>亲手搭建你的<br />第一个 <em>Harness</em></h1>
          <p className="project-lead">用一个 TypeScript 文件，让问候助手读懂需求、获准写入，再把用户偏好带到下一次会话。</p>
          <div className="project-links">
            <a className="primary" download href={assetPath("/downloads/First-Harness-Starter.zip")}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></svg>
              下载起始包
            </a>
            <a href="#workshop">查看六步任务 <Icon name="arrow" /></a>
          </div>
        </div>
        <Thread />
      </header>
      <div className="project-setup">
        <strong>开始之前</strong>
        <p>解压后，在含有 <code>harness.ts</code> 的目录打开终端。只需改这一个文件，用 <code>Node.js 22.22.2</code> 运行。</p>
        <span>无需安装依赖或配置密钥</span>
      </div>
      <Workshop />
      <section className="project-verify" id="verification" aria-labelledby="verify-title">
        <div>
          <p className="project-kicker">最终验收</p>
          <h2 id="verify-title">你的助手做到了吗？</h2>
          <p>运行 <code>node check.ts</code>。看到「通过 {total} / {total} 项」后，再运行 <code>node demo.ts 6 allow save</code>，用这次输出回答三个问题。</p>
        </div>
        <div>
          <ol>
            <li>哪一次模型请求首次带上了需求正文？</li>
            <li>如何对照写入审批、<code>draft</code> 回执与内存文件正文，核实写入的就是批准稿？</li>
            <li>哪一行能证明新会话加载了「空名字用朋友」？</li>
          </ol>
          <details>
            <summary>对照参考实现 <Icon name="add" /></summary>
            <p>请另解压到一个新目录，保留自己的代码。对照两份 <code>harness.ts</code>，再看 <code>instructor.md</code> 里的逐步追问。</p>
            <a download href={assetPath("/downloads/First-Harness-Reference.zip")}>下载参考解 <Icon name="diagonal" /></a>
          </details>
        </div>
      </section>
      <p className="project-notice">练习用脚本模拟模型和审批，文件只在内存里读写。新会话指同一进程内再次运行，退出后记忆清空。网页不读取本机代码或终端结果。</p>
    </div>
  );
}

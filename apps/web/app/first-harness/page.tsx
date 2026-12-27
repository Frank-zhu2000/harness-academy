import Link from "next/link";
import { CommandBlock } from "../../components/lesson/StudyControls.js";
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
          <Link prefetch={false} href="/challenges/">继续做三道开发挑战 <Icon name="arrow" /></Link>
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
      <p className="project-notice">六步练习用脚本模拟模型和审批，文件只在内存里读写。新会话指同一进程内再次运行，退出后记忆清空。网页不读取本机代码或终端结果。</p>
      <details id="model-adapter" className="project-adapter">
        <summary>选做 · 接入真实模型 <Icon name="add" /></summary>
        <div className="adapter-exercise">
          <div>
            <h2>换了模型，怎样确认它收到了需求？</h2>
            <p>先离线练习，无需密钥。把进阶包解压到新目录。已完成六步的话，可以用自己的 <code>harness.ts</code> 替换新目录中的同名文件，保留原项目。</p>
            <a className="primary" download href={assetPath("/downloads/First-Harness-Adapter.zip")}>
              下载进阶练习包 <Icon name="diagonal" />
            </a>
          </div>
          <div>
            <p>在新目录运行以下命令。工具已读到需求，为什么第二次请求还没发出？</p>
            <CommandBlock>{"node adapter/demo.ts\nnode adapter/check.ts"}</CommandBlock>
            <p>只改 <code>adapter/bridge.ts</code>，试着用调用编号把结果配回去。检查通过后，运行 <code>node adapter/demo.ts once</code>。只允许一次请求时，谁看到了正文？</p>
          </div>
        </div>
        <p className="adapter-note">真实调用仅在本机终端手动开启，每次运行最多发出两次请求，不自动重试，可能产生费用。网页不读取密钥或代码。详见包内的 <code>adapter/README.md</code>。</p>
      </details>
    </div>
  );
}

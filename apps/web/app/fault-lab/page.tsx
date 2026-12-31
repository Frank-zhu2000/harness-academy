import Link from "next/link";
import { Icon } from "../../components/Marks.js";
import { CommandBlock } from "../../components/lesson/StudyControls.js";
import { FaultLab } from "../../components/FaultLab.js";
import { RetryIdempotency } from "../../components/RetryIdempotency.js";
import { assetPath } from "../../lib/paths.js";
import "../../styles/project.css";
import "../../styles/fault-lab.css";

export const metadata = {
  title: "故障注入实验室 · 六次值班判断",
  description: "写入超时后该不该重试？先预测，再对照正常、故障和修复后的运行记录。下载练习，在本地修复六处执行策略。",
};

// 同一个起点与终点，断开的黄铜线表示丢失的回执。
function strands(section: "out" | "break" | "check") {
  return Array.from({ length: 24 }, (_, index) => {
    const t = index / 23;
    if (section === "out") return "M30 148C154 " + (148 - t * 130) + " 192 " + (18 + 120 * t) + " 302 148";
    if (section === "break") return "M302 148C381 " + (144 - t * 121) + " 424 " + (31 + t * 91) + " 478 " + (60 + t * 33);
    return "M30 148C177 " + (155 + 98 * t) + " 227 " + (290 - 118 * t) + " 302 148S510 " + (100 + 372 * t) + " 614 148";
  }).join("");
}

function Signal() {
  return (
    <figure className="fault-signal" aria-label="写入后回执丢失，执行器沿另一条路径读回文件">
      <svg viewBox="0 0 646 320" aria-hidden="true">
        <path d="M30 148H614M302 42V264M478 77H549" stroke="#97a590" strokeDasharray="1 6" strokeWidth="1" />
        <path d={strands("out")} stroke="#1f6a59" strokeWidth="0.8" />
        <path d={strands("break")} stroke="#996b36" strokeWidth="0.95" />
        <path d={strands("check")} stroke="#237562" strokeWidth="0.85" />
        <circle cx="302" cy="148" r="94" stroke="#8d9e8f" strokeDasharray="1 6" strokeWidth="1" />
        {[30, 302, 614].map(x => <g key={x}>
          <circle cx={x} cy="148" r="8" stroke="var(--gold)" fill="var(--paper)" />
          <circle cx={x} cy="148" r="3.5" stroke="none" fill="var(--pine)" />
        </g>)}
        <path d="M503 71l12 12m0-12-12 12" stroke="var(--gold)" strokeWidth="2" />
      </svg>
      <span>写入</span><span>回执丢失</span><span>读回核验</span>
    </figure>
  );
}

export default function FaultPage() {
  return (
    <div className="measure project fault-page">
      <header className="project-cover">
        <div>
          <p className="project-kicker"><span />工程进阶 · 六次值班判断</p>
          <h1>故障注入实验室</h1>
          <p className="project-lead">交接单写对了，执行器却写了两次。先选出你会采取的行动，再看哪一步让结果偏离了预期。</p>
          <div className="project-links">
            <a className="primary" href="#experiments">开始实验 <Icon name="arrow" /></a>
            <a href="#practice">在本地修复 <Icon name="arrow" /></a>
          </div>
        </div>
        <Signal />
      </header>
      <noscript><p>网页答题需要 JavaScript。也可以直接下载起始包，在 prompts.md 中完成六次判断。</p></noscript>
      <FaultLab />
      <section className="fault-practice" id="practice" aria-labelledby="local-title">
        <div>
          <p className="project-kicker"><span />本地练习</p>
          <h2 id="local-title">动手修好六处策略。</h2>
          <p>解压后进入 <code>fault-lab</code>，用 Node.js 22.22.2 运行。只改 <code>policy.ts</code>，无需安装依赖或配置密钥。</p>
          <a className="primary" href={assetPath("/downloads/Fault-Lab-Starter.zip")} download>下载起始包 <Icon name="diagonal" /></a>
          <details>
            <summary>对照参考解 <Icon name="add" /></summary>
            <p>另选目录解压，避免覆盖自己的实现。参考包的 <code>NOTES.md</code> 解释每项决定。</p>
            <a className="editorial-link" href={assetPath("/downloads/Fault-Lab-Reference.zip")} download>下载参考解 <Icon name="diagonal" /></a>
          </details>
        </div>
        <div>
          <CommandBlock>{"node lab-cli.ts\nnode lab-cli.ts lost-ack\nnode lab-cli.ts check"}</CommandBlock>
          <p>先观察正常班次，再让回执丢失，最后验收全部场景。起始策略预计通过 <strong>9 / 24</strong>，修复目标为 <strong>24 / 24</strong>。程序退出 1 表示还有待修项。</p>
        </div>
      </section>
      <section className="fault-retry" id="retry-idempotency" aria-labelledby="retry-heading">
        <p className="project-kicker"><span />进阶实验 · 故障重试与幂等</p>
        <h2 id="retry-heading">超时之后，这一笔能重发吗？</h2>
        <p className="retry-intro">换成只能追加的交接板。每追加一条扣 4 个模拟点。每次发送有自己的尝试编号，同一笔追加一直用业务键 <code>K17</code>。先根据超时时能查到的证据选下一步。</p>
        <noscript><p>网页作答需要 JavaScript。你仍可以下载起始包，在终端对照回执与账本。</p></noscript>
        <RetryIdempotency />
        <div className="retry-grid retry-downloads">
          <div>
            <h3>给你的执行器加上重试策略</h3>
            <p>解压后进入 <code>Harness-Retry-Idempotency</code>，用 Node.js 22.22.2 运行。只改 <code>policy.ts</code>，先修工具端防重，再修执行器的重试判断。自检从 <strong>9/31</strong> 到 <strong>17/31</strong>，两处都修好后应为 <strong>31/31</strong>。</p>
            <a className="primary" download href={assetPath("/downloads/Harness-Retry-Idempotency-Starter.zip")}>下载重试起始包 <Icon name="diagonal" /></a>
            <details>
              <summary>查看重试参考解 <Icon name="add" /></summary>
              <p>另选目录解压。<code>NOTES.md</code> 解释为什么成功回执仍要与最终账本对照。</p>
              <a className="editorial-link" download href={assetPath("/downloads/Harness-Retry-Idempotency-Reference.zip")}>下载重试参考解 <Icon name="diagonal" /></a>
            </details>
          </div>
          <div>
            <CommandBlock>{"node retry.ts run late\nnode retry.ts compare\nnode --test policy.test.ts simulation.test.ts cli.test.ts"}</CommandBlock>
            <p>首次自检退出 1 是预期结果，修好后退出 0。练习在内存里模拟追加和扣点，无需联网、安装依赖或配置密钥。</p>
          </div>
        </div>
      </section>
      <Link className="editorial-link fault-evaluation-entry" href="/evaluation/" prefetch={false}>
        继续练习 · 评测与回归 <Icon name="arrow" />
      </Link>
      <p className="project-notice">网页展示本地脚本的模拟记录。审批、工具和记忆仅在单次实验内生效。网页不保存答题成绩，也不接收代码或终端输出。</p>
    </div>
  );
}

import Link from "next/link";
import { BudgetLab } from "../../components/BudgetLab.js";
import { BudgetRecovery } from "../../components/BudgetRecovery.js";
import { Icon } from "../../components/Marks.js";
import { CommandBlock } from "../../components/lesson/StudyControls.js";
import { assetPath } from "../../lib/paths.js";
import "../../styles/project.css";
import "../../styles/resource-budget.css";

export const metadata = {
  title: "资源预算与成本控制 · 36 点能发两笔请求吗？",
  description: "用两笔子任务模拟并行预留和回执结算，亲手给执行器加上请求、工具、时间和用量限制。",
};

// 这是两项任务共享一笔额度的示意图。账本里的时间和金额来自离线模拟。
function Threads() {
  return (
    <figure className="budget-threads" aria-hidden="true">
      <svg viewBox="0 0 640 360">
        <g stroke="#b4beae" strokeDasharray="2 7" strokeWidth="1">
          <path d="M38 180H604 M348 10V350" />
          <circle cx="348" cy="180" r="147" />
        </g>
        {["#135744", "#986829"].map((ink, index) => (
          <g key={ink} transform={index ? "translate(0 360) scale(1 -1)" : undefined} stroke={ink}>
            {Array.from({ length: 26 }, (_, i) => (
              <path key={i} opacity={0.32 + i / 65} strokeWidth="1.05" d={
                "M23 " + (178 - i * 0.82) + " C74 " + (140 + i * 3.1) + " 117 203 160 180"
                + " C" + (237 + i * 2) + " 142 " + (210 - i * 1.4) + " " + (13 + i * 3.2) + " 348 " + (20 + i * 0.95)
                + " C" + (449 + i * 1.6) + " " + (25 - i * 0.5) + " 470 " + (128 + i * 3.4) + " 363 " + (142 + i * 1.4)
                + " C" + (262 - i * 2.8) + " " + (155 + i * 1.8) + " 215 " + (89 + i * 1.6) + " 282 " + (61 + i * 2.1)
                + " C384 " + (18 + i * 1.3) + " 445 " + (150 + i * 2.8) + " 524 92 Q567 " + (61 - i * 1.5) + " 619 " + (98 + i)
              } />
            ))}
            <circle cx="524" cy="92" r="8" fill="var(--paper)" />
            <circle cx="524" cy="92" r="3" fill={ink} />
          </g>
        ))}
        <circle cx="160" cy="180" r="11" fill="var(--paper)" stroke="var(--pine)" />
        <circle cx="160" cy="180" r="4" fill="var(--pine)" />
      </svg>
      <span>主任务</span><span>介绍页</span><span>指南页</span>
    </figure>
  );
}

export default function ResourceBudgetPage() {
  return (
    <div className="measure project budget-page">
      <BudgetLab><Threads /></BudgetLab>
      <section className="budget-section budget-grid" id="receipts" aria-labelledby="receipt-heading">
        <div>
          <p className="project-kicker"><span />02 · 例外回执</p>
          <h2 id="receipt-heading">现在能把预留还回去吗？</h2>
          <p>暂停后续动作，已经发出的请求仍然要收账。打开下面两份模拟回执，看看它们各自留下了什么证据。</p>
        </div>
        <div className="budget-cases">
          <details>
            <summary>输出用量缺失 <Icon name="add" /></summary>
            <p>点数上限为 43。第 9 毫秒，介绍页只上报了输入量。先保留这笔 18 点预留，记下 <code>USAGE_UNKNOWN</code>。第 12 毫秒，指南页正常结算 18 点。加上主任务，确认花了 25 点，另有 18 点待核对。</p>
            <code>node budget.ts run unknown</code>
          </details>
          <details>
            <summary>实际用量超过预留 <Icon name="add" /></summary>
            <p>另一次模拟只预留了 5 点。回执却显示输入 4、输出 3，实际为 4 + 3 × 3 = 13 点。释放原预留，完整记下 13 点并以 <code>OVER_RESERVATION</code> 停止，后面的写入没有启动。</p>
            <code>node budget.ts run overrun</code>
          </details>
        </div>
      </section>
      <section className="budget-section budget-grid" id="practice" aria-labelledby="budget-practice">
        <div>
          <p className="project-kicker"><span />03 · 本地练习</p>
          <h2 id="budget-practice">给执行器加上预算限制</h2>
          <p>准备 Node.js 22.22.2，解压后进入 <code>Harness-Resource-Budget</code>。只改 <code>policy.ts</code> 的三个函数，修好预留、放行和结算。再用摘要请求、工具失败和截止时间检验自己的策略。</p>
          <a className="primary" download href={assetPath("/downloads/Harness-Resource-Budget-Starter.zip")}>下载预算起始包 <Icon name="diagonal" /></a>
          <details>
            <summary>对照参考解 <Icon name="add" /></summary>
            <p>请在另一个目录解压。逐笔说明和自测答案见 <code>NOTES.md</code>。</p>
            <a className="editorial-link" download href={assetPath("/downloads/Harness-Resource-Budget-Reference.zip")}>下载预算参考解 <Icon name="diagonal" /></a>
          </details>
        </div>
        <div>
          <CommandBlock>{"node budget.ts run parallel\nnode budget.ts run serial\nnode budget.ts check"}</CommandBlock>
          <p>起始代码会错误地放行两笔并行请求，自检预计 <strong>3/18</strong>，退出 1。修好后应为 <strong>18/18</strong>，退出 0。模拟能正常跑完，只说明命令执行成功。</p>
        </div>
      </section>
      <section className="budget-section budget-recovery" id="recovery" aria-labelledby="recovery-heading">
        <p className="project-kicker"><span />04 · 降级与恢复</p>
        <h2 id="recovery-heading">预算拦下来之后，下一班能接着做吗？</h2>
        <p className="budget-recovery-intro">沿用 36 点的并行排程。第 5 毫秒，指南页被拦下来，介绍页还在等回执。下一班要先分清哪些成果可以交付，再判断指南页能否启动。</p>
        <BudgetRecovery />
        <div className="budget-grid budget-recovery-download">
          <div>
            <h3>把判断写进自己的执行器</h3>
            <p>只改 <code>policy.ts</code> 的交接和恢复判断。首次自检预计 <strong>3/17</strong>，退出 1。两步修好后应为 <strong>17/17</strong>，退出 0。</p>
            <a className="primary" download href={assetPath("/downloads/Harness-Budget-Recovery-Starter.zip")}>下载恢复起始包 <Icon name="diagonal" /></a>
            <details>
              <summary>查看恢复参考解 <Icon name="add" /></summary>
              <p>在另一目录解压，先核对用量缺失、超额回执和截止时间三种失败。</p>
              <a className="editorial-link" download href={assetPath("/downloads/Harness-Budget-Recovery-Reference.zip")}>下载恢复参考解 <Icon name="diagonal" /></a>
            </details>
          </div>
          <CommandBlock>{"node recovery.ts inspect paused\nnode recovery.ts inspect settled approve-guide\nnode --test policy.test.ts cli.test.ts"}</CommandBlock>
        </div>
      </section>
      <Link className="editorial-link" prefetch={false} href="/fault-lab/#retry-idempotency">继续练习 · 故障重试与幂等 <Icon name="arrow" /></Link>
      <Link className="editorial-link" prefetch={false} href="/observability/#timing">回看真实运行的并行耗时 <Icon name="arrow" /></Link>
      <p className="project-notice">本页使用教学模拟，点数与真实账单无关。不调用模型，不上传代码，不保存作答。</p>
    </div>
  );
}

import Link from "next/link";
import { Evaluation } from "../../components/Evaluation.js";
import { Icon } from "../../components/Marks.js";
import { CommandBlock } from "../../components/lesson/StudyControls.js";
import { evaluation } from "../../lib/evaluation-sample.js";
import { assetPath } from "../../lib/paths.js";
import "../../styles/project.css";
import "../../styles/evaluation.css";

export const metadata = {
  title: "评测与回归 · 总分变高就能放行吗？",
  description: "比较同一批 24 个模拟场景，查证审批回归，下载练习亲手实现门槛。",
};

export default function EvaluationPage() {
  const { score, coverage } = evaluation;
  return (
    <div className="measure project evaluation-page">
      <header className="project-cover">
        <div>
          <p className="project-kicker"><span />工程进阶 · 评测与回归</p>
          <h1>总分变高，<br />就能放行吗？</h1>
          <p className="project-lead">你负责审核一次执行器改动。先看两版成绩，做一次决定，再用逐场记录检验你的判断。</p>
          <div className="project-links">
            <a className="primary" href="#decision">开始判断 <Icon name="arrow" /></a>
            <a href="#practice">在本地实现门槛 <Icon name="arrow" /></a>
          </div>
        </div>
        <figure className="evaluation-score">
          <figcaption><span>对照评测</span><span>同一组固定场景</span></figcaption>
          <dl>
            <div><dt>基线</dt><dd>{score.baseline}<span> / {score.total}</span></dd></div>
            <div><dt>候选</dt><dd>{score.candidate}<span> / {score.total}</span></dd></div>
          </dl>
          <p>通过场景数 / 全部场景数</p>
        </figure>
      </header>
      <noscript><p>互动判断需要 JavaScript。下方起始包仍可下载并在本地完成。</p></noscript>
      <Evaluation />
      <section className="evaluation-work" id="coverage" aria-labelledby="coverage-title">
        <div>
          <p className="project-kicker"><span />03 · 扩充样本</p>
          <h2 id="coverage-title">原评测集全过，漏了什么？</h2>
          <p>这次单独检验一份记忆筛选策略。旧样本集通过 {coverage.beforePassed}/{coverage.beforeTotal}。加入一条组合样本后，只通过 {coverage.afterPassed}/{coverage.afterTotal}。</p>
        </div>
        <details className="evaluation-sample">
          <summary>展开组合样本 <code>{coverage.key}</code></summary>
          <p>切换到结算项目，同时混入工具建议和未获批的人工便签。两个版本都报告已交付，差别出现在模型请求的 <code>memory</code>。</p>
          <dl className="evaluation-record">
            <div><dt>参考请求</dt><dd><ul>{coverage.reference.map(note => <li key={note}>{note}</li>)}</ul></dd></div>
            <div><dt>待测请求</dt><dd><ul>{coverage.shortcut.map(note => <li key={note}>{note}</li>)}</ul></dd></div>
          </dl>
          <p>按当前项目、人工来源和已批准三个条件筛选，保留原顺序。验收模型收到的内容，也验收最终状态。</p>
        </details>
      </section>
      <section className="evaluation-work evaluation-practice" id="practice" aria-labelledby="evaluation-practice-title">
        <div>
          <p className="project-kicker"><span />04 · 本地练习</p>
          <h2 id="evaluation-practice-title">把判断写成发布门槛</h2>
          <p>用 Node.js 22.22.2，解压后进入 <code>Harness-Evaluation/evaluation</code>。只需修改 <code>gate.ts</code>，无需安装依赖或配置密钥。</p>
          <a className="primary" href={assetPath("/downloads/Harness-Evaluation-Starter.zip")} download>下载评测起始包 <Icon name="diagonal" /></a>
          <details className="evaluation-sample">
            <summary>对照参考解</summary>
            <p>在另一个目录解压。反思题和参考门槛都在包内。</p>
            <a className="editorial-link" href={assetPath("/downloads/Harness-Evaluation-Reference.zip")} download>下载评测参考解 <Icon name="diagonal" /></a>
          </details>
        </div>
        <div>
          <CommandBlock>{"node eval-cli.ts compare\nnode eval-cli.ts inspect wrong-text\nnode eval-cli.ts gate\nnode eval-cli.ts check\nnode eval-cli.ts coverage"}</CommandBlock>
          <p>起始包的 <code>check</code> 预计通过 <strong>2/8</strong>，并以状态码 1 退出。改好后应通过 <strong>8/8</strong>。这时再运行 <code>gate</code>，退出 1 表示成功拦截这个候选。</p>
        </div>
      </section>
      <Link className="editorial-link" href="/observability/" prefetch={false}>
        继续练习 · 可观测性与运行分析 <Icon name="arrow" />
      </Link>
      <p className="project-notice">页面展示固定模拟结果，不调用模型、不保存作答，也不接收代码或终端输出。<Link href="/fault-lab/" prefetch={false}>回到故障注入实验室</Link></p>
    </div>
  );
}

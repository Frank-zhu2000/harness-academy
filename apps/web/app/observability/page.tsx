import Link from "next/link";
import { Icon } from "../../components/Marks.js";
import { CommandBlock } from "../../components/lesson/StudyControls.js";
import { ContextComparison, Timing, ToolPairs } from "../../components/ObservationLab.js";
import { lab } from "../../lib/observability-sample.js";
import { assetPath } from "../../lib/paths.js";
import "../../styles/project.css";
import "../../styles/observability.css";

export const metadata = {
  title: "可观测性与运行分析 · 41 秒为何算出 63 秒？",
  description: "沿文档修复的真实时间线查证并行任务、审批和请求快照，再动手修复离线统计器。",
};

// 委派关系用流线示意。下方的时间线才按实际时长绘制。
function Fork() {
  return (
    <figure className="obs-fork" aria-label="第 16 步委派两个子任务分别检查两份文档，第 57 步汇合">
      <svg aria-hidden="true" viewBox="0 0 660 344">
        <path stroke="#b7c5b8" strokeWidth="1" strokeDasharray="2 7" d="M12 172H648 M93 108V218 M567 108V218" />
        {[-1, 1].map(sign => (
          <g key={sign} transform={sign < 0 ? "translate(0 344) scale(1 -1)" : undefined}>
            {Array.from({ length: 24 }, (_, i) => {
              const crest = 50 + i * 2.6;
              return <path key={i} stroke={sign === 1 ? "#155849" : "#926328"} strokeWidth="1.1" opacity={0.33 + i / 55}
                d={"M12 " + (169 + i / 3) + " Q60 " + (173 + i * 1.9) + " 93 172 C" + (182 + i * 4) + " " + (129 - i * 2.9)
                  + " 209 " + crest + " 330 " + crest + " S" + (512 - i * 7) + " " + (179 - i * 5.2) + " 567 172 Q610 "
                  + (136 + i * 1.7) + " 648 " + (177 - i / 3)} />;
            })}
          </g>
        ))}
        {[93, 567].map(x => <g key={x} stroke="var(--pine)"><circle cx={x} cy="172" r="11" fill="var(--paper)" />
          <circle cx={x} cy="172" r="4.2" fill="var(--pine)" /></g>)}
      </svg>
      <span>README.md</span><span>docs/guide.md</span>
      <figcaption><span>{lab.delegate.step} 委派</span><span>{lab.delegate.finish} 汇合</span></figcaption>
    </figure>
  );
}

export default function ObservabilityPage() {
  return (
    <div className="measure project obs-page">
      <header className="project-cover">
        <div>
          <p className="project-kicker"><span />工程进阶 · 可观测性与运行分析</p>
          <h1><em>41</em> 秒的运行，<br />为何算出 <em>63</em> 秒？</h1>
          <p className="project-lead">一次文档修复，两个子任务并行。沿着第六课的真实录制，查清时间花在哪些地方，哪些调用值得保留。</p>
          <div className="project-links">
            <Link className="primary" href="/observability/#timing" prefetch={false}>核对时间线 <Icon name="arrow" /></Link>
            <Link href="/observability/#practice" prefetch={false}>动手修统计器 <Icon name="arrow" /></Link>
          </div>
        </div>
        <Fork />
      </header>
      <noscript><p>运行分析的切换操作需要 JavaScript。你仍可以展开时间证据和下载练习。</p></noscript>
      <Timing />
      <ToolPairs />
      <ContextComparison />
      <section className="obs-section obs-grid" id="practice" aria-labelledby="obs-practice">
        <div>
          <p className="project-kicker"><span />04 · 本地练习</p>
          <h2 id="obs-practice">修好这份运行报告</h2>
          <p>准备好 Node.js 22.22.2。解压起始包，进入 <code>Harness-Observability</code> 目录。只改 <code>analyze.ts</code> 中的三个函数，再用问候文件案例验证。</p>
          <a className="primary" href={assetPath("/downloads/Harness-Observability-Starter.zip")} download>下载运行分析起始包 <Icon name="diagonal" /></a>
          <details>
            <summary>对照参考解 <Icon name="add" /></summary>
            <p>另选目录解压，避免覆盖你的代码。逐步讲解见 <code>NOTES.md</code>。</p>
            <a className="editorial-link" href={assetPath("/downloads/Harness-Observability-Reference.zip")} download>下载运行分析参考解 <Icon name="diagonal" /></a>
          </details>
        </div>
        <div>
          <CommandBlock>{"node observe.ts report\nnode observe.ts inspect 76\nnode observe.ts check\nnode observe.ts report hello"}</CommandBlock>
          <p>初次检查预计通过 <strong>3/12</strong>，退出码 1。修好后应通过 <strong>12/12</strong>，退出码 0。换到问候文件案例后，第 4、28 步都在读文件，为什么同参调用是 0 对？</p>
        </div>
      </section>
      <div className="obs-next">
        <Link className="editorial-link" prefetch={false} href="/evaluation/">回到评测与回归 <Icon name="arrow" /></Link>
        <Link className="editorial-link" prefetch={false} href="/resource-budget/">继续练习 · 资源预算与成本控制 <Icon name="arrow" /></Link>
      </div>
      <p className="project-notice">本页使用 <code>{lab.source.tag}</code> 的脱敏录制。单次记录只能解释这次运行。分析不调用模型，不上传代码，不保存选择。</p>
    </div>
  );
}

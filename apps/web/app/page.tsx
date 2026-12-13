import { SystemOverview } from "../components/SystemOverview.js";
import "../styles/overview.css";
import Link from "next/link";
import { loadCaseIntroductions, loadCurriculum } from "../lib/content.js";

export default async function Home() {
  const [curriculum, cases] = await Promise.all([loadCurriculum(), loadCaseIntroductions()]);
  return <div className="page-shell">
    <section className="hero">
      <div className="hero-copy"><p className="eyebrow"><span className="small-rule" /> 从一次请求，到一个可靠的循环</p>
        <h1>模型负责回答。<br />你来掌握<span>运行过程。</span></h1>
        <p className="hero-description">Coding Agent 不止是一段提示词。从最小循环开始，亲手接上工具、权限和上下文，再用每一步真实记录检查它如何工作。</p>
        <div className="hero-actions"><Link className="button primary" href="/learn/minimal-loop/">开始第一课 <span aria-hidden="true">→</span></Link><Link className="text-link" href="/playground/lesson-01-scripted/">先看一次运行 <span aria-hidden="true">↗</span></Link></div>
        <p className="hero-footnote"><span>中文原创教程</span><span>TypeScript</span><span>离线可复现</span></p>
      </div>
      <div className="loop-board" role="group" aria-label="循环示意：输入交给模型，模型请求工具，宿主执行工具，把结果交回模型；模型也可以结束任务。">
        <div className="board-heading"><span className="eyebrow">第一课 / 最小循环</span><span className="board-caption">流程示意</span></div>
        <div className="board-input"><span className="node-label">任务输入</span><code>读取 request.md</code></div>
        <div className="flow-connector" aria-hidden="true">↓</div>
        <div className="board-model"><span className="node-number">01</span><div><span className="node-label">模型决定下一步</span><strong>回答，或请求工具</strong></div><span className="source-badge model">模型</span></div>
        <div className="return-path"><span>工具结果回到下一轮请求</span><span aria-hidden="true">↑</span></div>
        <div className="flow-connector" aria-hidden="true">↓</div>
        <div className="board-tool"><span className="node-number">02</span><div><span className="node-label">宿主检查并执行</span><code>read_file</code></div><span className="source-badge tool">工具</span></div>
        <div className="board-end"><span className="status-dot" /> 回答完成 / 达到限制 / 取消</div>
        <p className="board-note">模型提出调用，循环决定是否执行。<br />每次请求都留下当时的上下文。</p>
      </div>
    </section>
    <section className="reading-principles" aria-label="学习方式"><div><span className="principle-index">读</span><p><strong>从问题进入源码</strong><span>每课只增加一个机制，理解它为何存在。</span></p></div><div><span className="principle-index">看</span><p><strong>沿真实记录检查</strong><span>模型、工具、宿主分开展示，来源清楚。</span></p></div><div><span className="principle-index">做</span><p><strong>无密钥也能复现</strong><span>固定模型响应，真实运行循环与文件工具。</span></p></div></section>
    <SystemOverview />
    <section className="curriculum-section" id="curriculum"><div className="section-heading"><div><p className="eyebrow">循序搭建你的 Harness</p><h2>六课，逐步接上运行机制。</h2></div><p>当前开放 {curriculum.lessons.length} 课。<br />后续课程随代码里程碑逐课验证。</p></div>
      <ol className="lesson-list">{curriculum.lessons.map(lesson => <li key={lesson.id} className="lesson-row available"><span className="lesson-number">{String(lesson.order).padStart(2, "0")}</span><div><span className="lesson-tag">{lesson.order === 1 ? "最小可运行版本" : lesson.order === 2 ? "工具边界与记录" : lesson.order === 3 ? "计划与写入分别确认" : lesson.order === 4 ? "历史与请求分开保存" : lesson.order === 5 ? "技能资料与宿主钩子" : "只读委派与确认记忆"}</span><h3><Link href={`/learn/${lesson.slug}/`}>{lesson.title}</Link></h3><p>{lesson.description}</p></div><Link href={`/learn/${lesson.slug}/`} className="lesson-open" aria-label={`开始学习 ${lesson.title}`}>开始学习 <span aria-hidden="true">↗</span></Link></li>)}
      </ol>
    </section>
    <section className="case-directory" id="cases" aria-labelledby="case-directory-title">
      <div className="section-heading"><div><p className="eyebrow">把机制放回任务里</p><h2 id="case-directory-title">案例导读</h2></div><p>对照脚本演示中的允许与拒绝，再看真实模型怎样完成任务。</p></div>
      <div className="editorial-grid">
        {cases.map(entry => <article className="editorial-card" key={entry.id}>
          <p className="eyebrow">案例 / <code>{entry.id}</code></p>
          <h3><Link href={"/cases/" + entry.id + "/"} className="editorial-link">{entry.title}</Link></h3>
          <p>{entry.description}</p>
        </article>)}
      </div>
    </section>
    <aside className="scope-note"><span className="eyebrow">这套教材的边界</span><p>浏览器只阅读和回放已有记录，不调用模型。前两课的本地实验只读文件，第三课起分别确认计划和具体写入。所有课程都不执行生成的程序。</p></aside>
  </div>;
}

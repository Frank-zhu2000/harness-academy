import Link from "next/link";
import { Icon } from "../../components/Marks.js";
import { Workshop } from "../../components/project/Workshop.js";
import { challenges } from "../../lib/challenges.js";
import { assetPath } from "../../lib/paths.js";
import "../../styles/project.css";
import "../../styles/challenges.css";

export const metadata = {
  title: "三道开发挑战 · 修好你的 Harness",
  description: "在同一份 TypeScript 文件里修复文件查询、写入审批和记忆加载，用三个故障演示和 23 项本机检查验证结果。",
};

// 三段流线在函数入口收束，分别对应三次可以独立验证的改动。
function band(sign: number, spread: number) {
  return Array.from({ length: 22 }, (_, i) => {
    const depth = Math.round(sign * (32 + spread * i / 21));
    return "M0 0C55 0 46 " + depth + " 107 " + depth + "S159 0 214 0";
  }).join("");
}

function Flow() {
  const upper = band(-1, 63);
  const lower = band(1, 28);
  return (
    <figure className="challenge-art" aria-label="在同一个 harness.ts 中依次修复 readAll、deliver 和 startSession">
      <svg viewBox="0 0 710 310" aria-hidden="true">
        <path d="M6 155H704" stroke="#998562" strokeDasharray="1 6" />
        {[0, 1, 2].map(i => (
          <g key={i} transform={"translate(" + (34 + i * 214) + " 155) scale(1 " + (i === 1 ? -1 : 1) + ")"}>
            <path d={upper} stroke="#206858" strokeWidth="0.9" />
            <path d={lower} stroke="#a46d2c" strokeWidth="0.8" />
          </g>
        ))}
        {[34, 248, 462, 676].map(x => (
          <g key={x} stroke="#805a29" strokeWidth="1.4">
            <circle cx={x} cy="155" r="9" fill="var(--paper)" />
            <circle cx={x} cy="155" r="3.8" fill="var(--gold)" stroke="none" />
          </g>
        ))}
      </svg>
      {challenges.map(item => <span aria-hidden="true" key={item.id}>{item.target}</span>)}
    </figure>
  );
}

// 静态页面先显示第一题。只暂存读者最后点选的按钮，交给同一题后立即撤掉监听。
const earlyAnswer = `(() => {
  const page = document.currentScript.parentElement;
  let pending;
  function remember(event) {
    const button = event.target.closest(".challenge-check button");
    if (!button || button.disabled) return;
    event.stopPropagation();
    pending = button;
  }
  page.addEventListener("click", remember, true);
  page.addEventListener("academy:question-ready", event => {
    page.removeEventListener("click", remember, true);
    if (pending && event.target.contains(pending)) pending.click();
  }, { once: true });
})();`;

export default function ChallengePage() {
  return (
    <div className="measure project challenges">
      <header className="project-cover">
        <div>
          <h1>一份 <em>Harness</em>，<br />三处故障。</h1>
          <p className="project-lead">空文件查不到，计划获批却没写入，保存的约定也没带到下次会话。只改 <code>harness.ts</code>，逐一查清原因。</p>
          <div className="project-links">
            <a className="primary" download href={assetPath("/downloads/My-Harness-Starter.zip")}>
              下载连做包 <Icon name="diagonal" />
            </a>
            <a href="#workshop">选择挑战 <Icon name="arrow" /></a>
          </div>
        </div>
        <Flow />
      </header>
      <div className="project-setup">
        <strong>开始前</strong>
        <p>解压后进入 <code>my-harness</code>，用 Node.js 22.22.2 运行。首次检查失败是预期现象。</p>
        <span>无需安装依赖或配置密钥</span>
      </div>
      <script>{earlyAnswer}</script>
      <Workshop challenges={challenges} />
      <section className="project-verify" id="verification" aria-labelledby="challenge-finish">
        <div>
          <h2 id="challenge-finish">把三处修改放在一起检查</h2>
          <p>在连做包根目录运行 <code>node check.ts</code>。检查会在第一道未通过的题目停下。三题全部通过时，终端会显示 <strong>23 / 23</strong>。</p>
          <p><Link prefetch={false} href="/handoff/">独立构建挑战 · 值班交接助手 <Icon name="arrow" /></Link></p>
          <Link prefetch={false} href="/first-harness/">回到毕业项目 <Icon name="arrow" /></Link>
        </div>
        <ol>
          <li>只发一次模型请求，能在哪里找到工具回执？</li>
          <li>一份文件仍是旧稿，如何用写入次数和读回正文解释原因？</li>
          <li>保存了约定，要检查下一次会话的哪份输入？</li>
        </ol>
      </section>
      <p className="project-notice">本机脚本模拟模型和审批。文件与记忆只在进程内有效，生成的问候语代码不会执行。网页不接收代码或检查结果，选择题可重试，切题后清空答案。</p>
    </div>
  );
}

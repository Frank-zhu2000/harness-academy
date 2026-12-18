import Link from "next/link";
import { assetPath } from "../../lib/paths.js";

export const metadata = {
  title: "关于",
  description: "了解 Harness Academy 的教学目标、演示来源、安全边界和内容许可。",
};

export default function AboutPage() {
  return (
    <div className="page-shell editorial-page">
      <header className="editorial-header">
        <Link href="/" className="back-link">
          ← 返回首页
        </Link>
        <p className="eyebrow">课程说明 / 公开范围</p>
        <h1>关于 Harness Academy</h1>
        <p className="editorial-lead">
          这是一套中文 Coding Agent
          实验教材。六课逐步接上工具、权限和上下文，让开发者读懂宿主在一次运行里实际做了什么。
        </p>
      </header>

      <section className="editorial-section" aria-labelledby="about-recordings">
        <h2 id="about-recordings">脚本演示与真实录制</h2>
        <div className="editorial-grid">
          <div className="editorial-card">
            <h3>确定性脚本演示</h3>
            <p>
              预设的模型响应驱动真实教学内核，工具和审批按演示配置运行。不需要 API
              密钥，也不把脚本回答当作真实模型的输出。
            </p>
          </div>
          <div className="editorial-card">
            <h3>真实模型录制</h3>
            <p>
              两个案例都保留了真实模型与教学内核的运行记录。计划、写入和记忆由用户逐项确认。回放标明模型、录制时间和源码版本。再次运行时，模型的回答与工具调用顺序可能变化。
            </p>
          </div>
        </div>
      </section>

      <section className="editorial-section editorial-reading" aria-labelledby="about-safety">
        <h2 id="about-safety">站点与本地实验的边界</h2>
        <p>
          网站只阅读和回放已有记录，不连接模型，也不执行文件操作或样例程序。本地实验应复制到隔离的演示目录；计划、具体写入和跨会话记忆各自确认。
        </p>
        <p>
          给出的工具输出和文档按文本呈现。链接检查只读取相对路径与文本，不执行目标代码。读回文件只证明内容已核对，不证明程序运行通过。
        </p>
      </section>

      <section className="editorial-section editorial-reading" aria-labelledby="about-sources">
        <h2 id="about-sources">参考来源与许可</h2>
        <ul className="editorial-steps">
          <li>
            <a href="https://nextjs.org/docs/app/guides/static-exports" className="editorial-link">
              Next.js 静态导出文档
            </a>
            ：站点构建与离线预览的技术依据。
          </li>
          <li>
            <a href="https://namiai.tech/agent/" className="editorial-link">
              Nami Agent 课程目录
            </a>
            与
            <a href="https://namiai.tech/matrix/agent/" className="editorial-link">
              交互图解
            </a>
            ：设计记录列出的教学编排参考。
          </li>
        </ul>
        <p>
          中文标题、拉丁字母和代码分别使用 Noto Serif SC、Newsreader 和 IBM Plex Mono 的本地子集。
          <a className="editorial-link" href={assetPath("/font-licenses.txt")}>
            查看字体版权与许可
          </a>
        </p>
        <p>
          本课程获准公开展示原创文章、图解、脱敏回放、教学源码、版本差异（Diff）和回放中的代码。权利人保留其他权利。引用的第三方资料按各自的许可使用。
        </p>
      </section>
    </div>
  );
}

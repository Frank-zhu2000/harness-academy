import { CaseStudy } from "../../../components/CaseStudy.js";
import { caseEvidence } from "../../../lib/case-evidence.js";
import "../../../styles/cases.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadCaseIntroductions } from "../../../lib/content.js";

type PageProps = { params: Promise<{ caseId: string }> };

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await loadCaseIntroductions()).map(entry => ({ caseId: entry.id }));
}

export async function generateMetadata({ params }: PageProps) {
  const { caseId } = await params;
  const entry = (await loadCaseIntroductions()).find(item => item.id === caseId);
  return entry ? { title: entry.title, description: entry.description } : {};
}

export default async function CasePage({ params }: PageProps) {
  const { caseId } = await params;
  const entry = (await loadCaseIntroductions()).find(item => item.id === caseId);
  if (!entry) notFound();
  const branches = [
    { id: "allow", label: "允许执行", linkLabel: "查看允许回放", ...entry.allow },
    { id: "deny", label: "拒绝执行", linkLabel: "查看拒绝回放", ...entry.deny },
  ];

  return (
    <div className="measure case-page">
      <CaseStudy
        key={entry.id}
        records={await caseEvidence(entry)}
        title={entry.title}
        order={entry.lesson.order}
        slug={entry.lesson.slug}
      />
      <div className="case-section">
        <p className="eyebrow">确定性案例回放</p>
        <section className="editorial-section" aria-labelledby="case-outcomes">
          <h2 id="case-outcomes">对照脚本演示的两条路径</h2>
          <div className="editorial-grid">
            {branches.map(branch => (
              <section
                className="editorial-card case-branch"
                data-outcome={branch.id}
                key={branch.id}
                aria-labelledby={"branch-" + branch.id}
              >
                <h3 id={"branch-" + branch.id}>{branch.label}</h3>
                <p>{branch.summary}</p>
                <Link href={"/playground/" + branch.traceId + "/"} className="editorial-link">
                  {branch.linkLabel} <span aria-hidden="true">↗</span>
                </Link>
              </section>
            ))}
          </div>
          {entry.live ? (
            <p className="case-live">
              <Link href={"/playground/" + entry.live.id + "/"} className="editorial-link">
                查看真实模型录制 <span aria-hidden="true">↗</span>
              </Link>
              <span>
                {entry.live.capture.modelLabel} ·{" "}
                <time dateTime={entry.live.capture.recordedAt}>
                  {new Date(entry.live.capture.recordedAt).toISOString().slice(0, 10)} UTC
                </time>
              </span>
            </p>
          ) : null}
        </section>

        <section className="editorial-section" aria-labelledby="case-steps">
          <h2 id="case-steps">从任务到结果</h2>
          <ol className="editorial-steps">
            {entry.steps.map(step => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>

        <section className="editorial-section editorial-reading" aria-labelledby="case-practice">
          <h2 id="case-practice">本地复现</h2>
          <p>
            按关联课程的步骤，把 <code>{entry.examplePath}</code>{" "}
            中需要的示例文件复制到新的演示目录，不直接修改原样本。
          </p>
          <p>
            获准分支要核对的文件：
            {entry.artifacts.map((file, index) => (
              <span key={file}>
                {index > 0 ? "、" : ""}
                <code>{file}</code>
              </span>
            ))}
            。
          </p>
          {entry.workspaceNote ? <p>{entry.workspaceNote}</p> : null}
          <Link href={"/learn/" + entry.lesson.slug + "/#practice"} className="editorial-link">
            查看本地复现步骤
          </Link>
        </section>

        {entry.id === "repo-review" && (
          <p className="case-live">
            <Link prefetch={false} href="/practicum/" className="editorial-link">
              进入综合实战 · 两次报错，能否验收？ <span aria-hidden="true">→</span>
            </Link>
          </p>
        )}
        <aside className="editorial-boundary" aria-labelledby="case-boundary">
          <h2 id="case-boundary">安全边界</h2>
          <p>{entry.boundary}</p>
        </aside>
      </div>
    </div>
  );
}

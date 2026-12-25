import Link from "next/link";
import { notFound } from "next/navigation";
import FirstLesson from "../../../../../content/lessons/01-minimal-loop.mdx";
import SecondLesson from "../../../../../content/lessons/02-tools-events.mdx";
import ThirdLesson from "../../../../../content/lessons/03-permissions-planning.mdx";
import FourthLesson from "../../../../../content/lessons/04-context-engineering.mdx";
import FifthLesson from "../../../../../content/lessons/05-skills-hooks.mdx";
import SixthLesson from "../../../../../content/lessons/06-subagents-memory.mdx";
import { loadCurriculum, loadLesson, loadLessonTrace, loadStudyGuide } from "../../../lib/content.js";
import { chapterLabels, lectureNames, lessonSections, replayUrl, two } from "../../../lib/edition.js";
import { buildComparison } from "../../../lib/comparison.js";
import { ComparisonPanel } from "../../../components/lesson/ComparisonPanel.js";
import { buildDiagnoses } from "../../../lib/diagnoses.js";
import { DiagnosisPanel } from "../../../components/lesson/DiagnosisPanel.js";
import { lessonExperiment } from "../../../lib/experiments.js";
import { LessonDiagram, studyComponents } from "../../../components/lesson/StudyArticle.js";
import { FinishLesson } from "../../../components/StudyProgress.js";
import { LessonContents } from "../../../components/lesson/LessonContents.js";
import { ExperimentPanel } from "../../../components/lesson/ExperimentPanel.js";
import { Icon, Plate } from "../../../components/Marks.js";
import "../../../styles/study.css";
import "../../../styles/diagnosis.css";

const articleBySlug: Record<string, typeof FirstLesson> = {
  "minimal-loop": FirstLesson,
  "tools-events": SecondLesson,
  "permissions-planning": ThirdLesson,
  "context-engineering": FourthLesson,
  "skills-hooks": FifthLesson,
  "subagents-memory": SixthLesson,
};

export const dynamicParams = false;
export async function generateStaticParams() {
  return (await loadCurriculum()).lessons.map(lesson => ({ slug: lesson.slug }));
}
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { lesson } = await loadLesson((await params).slug);
  return { title: lesson.title, description: lesson.description };
}

export default async function LessonPage({ params }: Props) {
  const { slug } = await params;
  const Article = articleBySlug[slug];
  if (!Article) notFound();
  const { lesson } = await loadLesson(slug);
  const { order, title, id } = lesson;
  const [curriculum, guide] = await Promise.all([loadCurriculum(), loadStudyGuide(lesson)]);
  if (!guide) throw new Error("缺少课程讲解 " + id);
  const { trace } = guide;
  const previous = curriculum.lessons.find(item => item.order === order - 1);
  const next = curriculum.lessons.find(item => item.order === order + 1);
  const studyCase = curriculum.cases.find(item => item.lessonId === id);
  const additional = await Promise.all(
    lesson.traceIds
      .filter(recording => recording !== trace.id)
      .map(recording => loadLessonTrace(lesson, recording)),
  );
  const recordings = new Map([trace, ...additional].map(t => [t.id, t]));
  const problems = buildDiagnoses(lesson, guide.course, guide.notes, recordings);
  const nextRequest = problems
    .find(item => item.id === "memory")
    ?.evidence.find(e => e.kind === "model.requested" && e.traceId !== trace.id);
  const diagnoses = problems.map((item, index) => (
    <DiagnosisPanel key={item.id} item={item} number={order + index} />
  ));
  const comparison = (order === 4 || order === 6)
    ? <ComparisonPanel key={id} data={buildComparison(lesson, guide.course, recordings)} />
    : null;
  const labels = chapterLabels(order);
  const example =
    order > 1 ? <ExperimentPanel key={id} experiment={await lessonExperiment(lesson, trace)} /> : null;
  const mode = order === 3 ? "逐次审批" : order === 6 ? "只读调查与记忆确认" : "脚本回放";
  const source = guide.course.source;
  return (
    <div className="reader" data-order={two(order)}>
      <div className="opening measure">
        <div className="intro">
          <Link className="breadcrumb" href="/#curriculum">
            <Icon name="arrow" />
            六课目录
          </Link>
          <span className="split" aria-hidden="true">
            /
          </span>
          <span className="folio">第 {two(order)} 课</span>
          <h1>
            {order === 1 ? (
              <>
                最小 <em>Agent Loop</em>
              </>
            ) : order === 5 ? (
              <>
                <em>Skills</em> 与 <em>Hooks</em>
              </>
            ) : (
              title
            )}
          </h1>
          <p>{labels.lead}</p>
          <div className="actions">
            <a className="primary" href={example ? "#lab" : "#player"}>
              <Icon name="play" />
              {labels.action}
            </a>
            <Link className="ink" href={replayUrl(trace.id)}>
              查看运行回放 <Icon name="arrow" />
            </Link>
          </div>
        </div>
        <figure className="drawing">
          <Plate name={id} alt={labels.alt} eager />
          <figcaption>
            <span>{labels.left}</span>
            <span>{labels.right}</span>
          </figcaption>
        </figure>
      </div>
      <div className="paper measure">
        <aside className="rail">
          <LessonContents key={id} slug={slug} sections={lessonSections} />
          <div className="meta">
            <span>
              {lectureNames[order - 1]} · {mode}
            </span>
            <code>{source.tag}</code>
            <a
              href={"https://github.com/Frank-zhu2000/harness-academy/tree/" + source.tag}
              target="_blank"
              rel="noopener"
            >
              {source.commit.slice(0, 7)} <Icon name="diagonal" />
            </a>
            <span>
              预备知识 ·{" "}
              {previous ? (
                <Link href={"/learn/" + previous.slug + "/"}>{previous.title}</Link>
              ) : (
                "TypeScript、Promise、JSON"
              )}
            </span>
          </div>
        </aside>
        <article>
          <div className="prose">
            <Article
              key={slug}
              components={studyComponents(
                guide, example, <LessonDiagram guide={guide} />, diagnoses, comparison, nextRequest,
              )}
            />
            {studyCase && (
              <p className="case-jump">
                <Link href={"/cases/" + studyCase.id + "/"}>
                  案例实践 · {studyCase.title} <Icon name="arrow" />
                </Link>
              </p>
            )}
            {id === "lesson-06" && (
              <>
                <p className="case-jump">
                  <Link prefetch={false} href="/self-check/">
                    课后自测 · 你能从记录里确定什么？ <Icon name="arrow" />
                  </Link>
                </p>
                <p className="case-jump">
                  <Link prefetch={false} href="/practicum/">
                    进入综合实战 · 两次报错，能否验收？ <Icon name="arrow" />
                  </Link>
                </p>
              </>
            )}
          </div>
          <FinishLesson key={slug} slug={slug} />
          <nav className="next" aria-label="继续学习">
            {previous ? (
              <Link className="return" href={"/learn/" + previous.slug + "/"}>
                <Icon name="arrow" /> 上一课<span>{previous.title}</span>
              </Link>
            ) : (
              <Link className="return" href="/#curriculum">
                <Icon name="arrow" /> 六课目录
              </Link>
            )}
            {next ? (
              <Link href={"/learn/" + next.slug + "/"}>
                <span>下一课</span>
                {next.title}
                <Icon name="arrow" />
              </Link>
            ) : (
              <Link href="/#curriculum">
                返回学习路径 <Icon name="arrow" />
              </Link>
            )}
          </nav>
        </article>
      </div>
    </div>
  );
}

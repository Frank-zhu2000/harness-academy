import { SystemOverview } from "../components/SystemOverview.js";
import { Cover } from "../components/home/Cover.js";
import { Library } from "../components/home/Library.js";
import { CaseShelf } from "../components/home/CaseShelf.js";
import { loadCaseIntroductions, loadCurriculum, loadStudyGuide } from "../lib/content.js";
import { chapterLabels } from "../lib/edition.js";
import { caseEvidence } from "../lib/case-evidence.js";
import { required } from "../lib/experiments.js";
import "../styles/overview.css";
import "../styles/home.css";

export default async function Home() {
  const [curriculum, entries] = await Promise.all([loadCurriculum(), loadCaseIntroductions()]);
  const studies = await Promise.all(curriculum.lessons.map(loadStudyGuide));
  const first = studies[0];
  if (!first) throw new Error("第一课缺少回放");
  const chapters = curriculum.lessons.map((l, i) => {
    const guide = studies[i];
    if (!guide) throw new Error("课程没有登记讲解 " + l.slug);
    const step = required([6, 8, 21, 17, 18, 29][i], "重点步骤");
    return {
      id: l.id,
      title: l.title,
      slug: l.slug,
      art: chapterLabels(l.order),
      step,
      traceId: guide.trace.id,
      total: guide.notes.steps.length,
      note: required(guide.notes.steps[step - 1], "章节观察").note,
    };
  });
  const cases = await Promise.all(
    entries.map(async entry => {
      const records = await caseEvidence(entry);
      return {
        id: entry.id,
        title: entry.title,
        variants: records.map(record => {
          const point = required(
            record.points.find(p => p.seq === record.focus),
            "案例结果",
          );
          return {
            id: record.id,
            mode: record.mode,
            count: record.count,
            requests: record.requests,
            seq: point.seq,
            title: point.title,
            text: point.body,
            raw: point.text || JSON.stringify(point.targets, null, 2),
          };
        }),
      };
    }),
  );
  return (
    <div className="cover">
      <Cover trace={first.trace} notes={first.notes.steps}>
        <div className="measure">
          <SystemOverview />
        </div>
        <Library chapters={chapters} />
      </Cover>
      <CaseShelf cases={cases} />
      <p className="measure scope-note">
        浏览器只阅读和回放已有记录，不调用模型。计划、写入与跨会话记忆分别确认。课程不会执行生成的程序。
      </p>
    </div>
  );
}

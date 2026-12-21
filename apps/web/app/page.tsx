import { SystemOverview } from "../components/SystemOverview.js";
import { Cover } from "../components/home/Cover.js";
import { Library } from "../components/home/Library.js";
import { CaseShelf } from "../components/home/CaseShelf.js";
import {
  loadCaseIntroductions,
  loadCurriculum,
  loadStudyGuide,
  loadLessonTrace,
  recordingOptions,
} from "../lib/content.js";
import { chapterLabels } from "../lib/edition.js";
import { caseEvidence } from "../lib/case-evidence.js";
import { required } from "../lib/experiments.js";
import "../styles/overview.css";
import "../styles/home.css";

// 时间线以服务端 HTML 先出现。只在首次载入时暂存最后一次回放操作，
// 监听范围仅限当前首页，React 接管后立即撤掉监听。脚本不插入任何录制数据。
const earlyControl = `(() => {
  const cover = document.currentScript.parentElement;
  let pending;
  function remember(event) {
    const button = event.target.closest(".stage button, .comparison button");
    if (!button || button.disabled) return;
    event.stopPropagation();
    pending = button;
  }
  cover.addEventListener("click", remember, true);
  cover.addEventListener("academy:ready", () => {
    cover.removeEventListener("click", remember, true);
    if (pending && pending.isConnected) pending.click();
  }, { once: true });
})();`;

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
  // 只把已核验的名称、编号和总步数交给首页，旧的本地记录不能生成站外链接。
  const counts = new Map(chapters.map(chapter => [chapter.traceId, chapter.total]));
  for (const entry of cases) {
    for (const variant of entry.variants) counts.set(variant.id, variant.count);
  }
  const recordings = await Promise.all(
    recordingOptions(curriculum).map(async option => {
      const lesson = required(
        curriculum.lessons.find(item => item.traceIds.includes(option.id)),
        "回放所属课程",
      );
      const count = counts.get(option.id) ?? (await loadLessonTrace(lesson, option.id)).events.length;
      return { ...option, count };
    }),
  );
  return (
    <div className="cover">
      <script>{earlyControl}</script>
      <Cover
        trace={{
          id: first.trace.id,
          events: first.trace.events.map(({ seq, type }) => ({ seq, type })),
          snapshots: first.trace.snapshots.map(({ messages }) => ({ messages })),
        }}
        notes={first.notes.steps}
      >
        <div className="measure">
          <SystemOverview />
        </div>
        <Library chapters={chapters} recordings={recordings} />
      </Cover>
      <CaseShelf cases={cases} />
      <p className="measure scope-note">
        浏览器只阅读和回放已有记录，不调用模型。计划、写入与跨会话记忆分别确认。课程不会执行生成的程序。
      </p>
    </div>
  );
}

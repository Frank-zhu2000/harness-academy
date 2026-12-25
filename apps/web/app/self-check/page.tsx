import { SelfCheck } from "../../components/SelfCheck.js";
import { loadCurriculum, loadLessonTrace } from "../../lib/content.js";
import { required } from "../../lib/evidence.js";
import { buildSelfCheck, reviewIds } from "../../lib/self-check.js";
import "../../styles/self-check.css";

export const metadata = {
  title: "课后自测 · 你能从记录里确定什么？",
  description: "用六个小情境判断工具结果、写入审批与跨会话记忆。每道题都能回到课文和对应的回放。",
};

export default async function SelfCheckPage() {
  const { lessons } = await loadCurriculum();
  const recordings = await Promise.all(reviewIds.map(id => {
    const lesson = required(lessons.find(l => l.traceIds.includes(id)), id);
    return loadLessonTrace(lesson, id);
  }));
  const topics = buildSelfCheck(new Map(recordings.map(t => [t.id, t])));
  return <SelfCheck topics={topics} />;
}

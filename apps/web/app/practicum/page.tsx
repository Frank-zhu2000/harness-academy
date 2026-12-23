import { Practicum } from "../../components/practicum/Practicum.js";
import { loadCurriculum, loadLessonTrace } from "../../lib/content.js";
import { required } from "../../lib/evidence.js";
import { buildPracticum, practicumTrace } from "../../lib/practicum.js";
import "../../styles/practicum.css";

export const metadata = {
  title: "综合实战 · 两次报错，能否验收？",
  description: "查阅文档修复案例的 108 个事件，核对工具报错、写入审批、链接复查和跨会话记忆。",
};

export default async function PracticumPage() {
  const { lessons, cases } = await loadCurriculum();
  const entry = required(
    cases.find(item => item.id === "repo-review" && item.liveTraceId === practicumTrace),
    "实战案例",
  );
  const lesson = required(
    lessons.find(item => item.id === entry.lessonId),
    "第六课",
  );
  const trace = await loadLessonTrace(lesson, practicumTrace);
  // 在导出阶段也核对题目与证据，不把录制序列化进 HTML。
  buildPracticum(trace);
  return <Practicum slug={lesson.slug} />;
}

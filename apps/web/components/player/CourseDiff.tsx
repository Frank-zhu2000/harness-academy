"use client";

import { createStaticCourseSource } from "../../lib/course-source.js";
import { useStaticResource } from "../../lib/use-static-resource.js";

const source = createStaticCourseSource(process.env.NEXT_PUBLIC_BASE_PATH ?? "");
function lineKind(line: string): string {
  if (line.startsWith("diff --git") || line.startsWith("+++") || line.startsWith("---")) return "file";
  if (line.startsWith("@@")) return "hunk";
  if (line.startsWith("+")) return "added";
  if (line.startsWith("-")) return "removed";
  return "unchanged";
}
export function CourseDiff({ lessonId }: { lessonId: string }) {
  const { state, retry } = useStaticResource(lessonId, source.load, "课程 Diff 无法读取，请重试。");
  if (state.kind === "loading") return <p role="status">正在读取课程 Diff…</p>;
  if (state.kind === "error") return <div role="alert"><p>{state.message}</p><button type="button" onClick={retry}>重试 Diff</button></div>;
  return <section className="diff-view"><p className="source-version">本课固定版本：{state.data.source.tag}<br /><code>{state.data.source.commit}</code></p><p>绿色 + 为新增，红色 − 为删除；以下为预生成的 Git 文本差异。</p><pre data-testid="diff-content" className="diff-content" role="region" aria-label="章节代码差异" tabIndex={0}><code>{state.data.diff.split("\n").map((line, index) => <span key={index} className={`diff-line ${lineKind(line)}`}>{line}{"\n"}</span>)}</code></pre></section>;
}

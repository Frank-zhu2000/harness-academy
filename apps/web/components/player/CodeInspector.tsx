import Link from "next/link";
import { useState } from "react";
import type { CourseBundle, PublicTrace } from "@harness/contracts";
import { createStaticCourseSource } from "../../lib/course-source.js";
import { useStaticResource } from "../../lib/use-static-resource.js";

const source = createStaticCourseSource(process.env.NEXT_PUBLIC_BASE_PATH ?? "");

export function CodeInspector({ trace, anchorId }: { trace: PublicTrace; anchorId: string | null }) {
  const { state, retry } = useStaticResource(trace.lessonId, source.load, "课程源码无法读取，请重试。");
  return <section className="code-panel" aria-label="源码检查器"><div className="panel-heading"><h2>固定版本源码</h2><Link href={`/diff/${trace.lessonId}/`}>查看本课 Diff</Link></div>
    <p className="context-intro" data-testid="trace-source-label">录制来源：{trace.source.kind === "draft" ? "开发草稿；以下固定源码用于课程对照，不代表该轨迹录制于这个版本。" : `${trace.source.tag} · ${trace.source.commit}`}</p>
    {state.kind === "loading" ? <p role="status">正在读取课程源码…</p> : state.kind === "error" ? <div role="alert"><p>{state.message}</p><button type="button" onClick={retry}>重试源码</button></div> : trace.source.kind === "pinned" && trace.source.commit !== state.data.source.commit ? <p role="alert">轨迹与课程源码的固定版本不一致，已停止展示。</p> : <>
      <p className="source-version" data-testid="source-version">{state.data.source.tag}<br /><code>{state.data.source.commit}</code></p>
      <SourceExcerpt key={anchorId ?? "no-anchor"} bundle={state.data} anchorId={anchorId} />
    </>}
  </section>;
}

function SourceExcerpt({ bundle, anchorId }: { bundle: CourseBundle; anchorId: string | null }) {
  const anchor = anchorId ? bundle.anchors[anchorId] : undefined;
  const [path, setPath] = useState(anchor?.path ?? bundle.files[0]?.path ?? "");
  const file = bundle.files.find(entry => entry.path === path);
  const [fullFile, setFullFile] = useState(false);
  if (anchorId && !anchor) return <p role="alert">固定课程中找不到源码锚点 {anchorId}，已停止定位；请选择其他步骤检查源码。</p>;
  if (!file) return <p role="alert">课程源码文件缺失，无法定位。</p>;
  const highlighted = anchor?.path === file.path ? anchor : undefined;
  const lines = file.text.split("\n");
  const start = !fullFile && highlighted ? Math.max(1, highlighted.startLine - 6) : 1;
  const end = !fullFile && highlighted ? Math.min(lines.length, highlighted.endLine + 8) : lines.length;
  return <><label className="source-picker">源码文件<select aria-label="源码文件" value={path} onChange={event => { setPath(event.currentTarget.value); setFullFile(false); }}>{bundle.files.map(entry => <option key={entry.path} value={entry.path}>{entry.path}</option>)}</select></label>
    <p className="source-location">{highlighted ? `锚点 ${anchorId} · 第 ${highlighted.startLine}–${highlighted.endLine} 行` : "当前步骤没有此文件的锚点，显示文件全文。"} <button type="button" onClick={() => setFullFile(value => !value)} disabled={!highlighted}>{fullFile ? "只看锚点附近" : "查看文件全文"}</button></p>
    <pre className="source-code" data-testid="source-code" role="region" aria-label="固定版本源码正文" tabIndex={0}><code>{lines.slice(start - 1, end).map((line, index) => {
      const number = start + index;
      return <span className="source-line" key={number} data-line-number={number} data-highlighted={Boolean(highlighted && number >= highlighted.startLine && number <= highlighted.endLine)}><span className="line-number" aria-hidden="true">{number}</span>{line}{"\n"}</span>;
    })}</code></pre>
  </>;
}

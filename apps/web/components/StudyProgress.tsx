"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { lessonSections, replayUrl, two } from "../lib/edition.js";
import {
  challengeKeys,
  clearProgress,
  parseProgress,
  projectStepKeys,
  readProgress,
  setCompleted,
  subscribeProgress,
} from "../lib/study-progress.js";
import { Icon } from "./Marks.js";

export function useProgress() {
  const raw = useSyncExternalStore(subscribeProgress, readProgress, () => null);
  return { ...parseProgress(raw), available: raw !== undefined };
}

const practicumId = "repo-review-practicum";

// 复用既有完成标记和清空操作，实战不计入课程总数，也不保存引用与答案。
export function FinishPracticum({ passed }: { passed: boolean }) {
  const { completed, available } = useProgress();
  const [failed, setFailed] = useState(false);
  const done = completed.includes(practicumId);
  if (!done && !passed) return null;
  return (
    <div className="mark">
      {available && (
        <button type="button" onClick={() => setFailed(!setCompleted(practicumId, !done))}>
          {done ? "撤销实战完成" : "标记实战完成"}
        </button>
      )}
      <span role="status">
        {!available || failed
          ? "此浏览器无法保存完成标记，仍可正常查证。"
          : done
            ? "综合实战已完成"
            : "只在此浏览器保留完成标记"}
      </span>
    </div>
  );
}

export function FinishLesson({ slug }: { slug: string }) {
  const { completed, available } = useProgress();
  const [failed, setFailed] = useState(false);
  const done = completed.includes(slug);
  return (
    <div className="finish-lesson">
      {available && (
        <button type="button" onClick={() => setFailed(!setCompleted(slug, !done))}>
          {done ? "撤销本课完成" : "标记本课完成"}
        </button>
      )}
      <span role="status">
        {!available || failed
          ? "此浏览器无法保存学习进度，仍可正常阅读和回放。"
          : done
            ? "本课已完成"
            : "进度仅保存在此浏览器"}
      </span>
    </div>
  );
}

export interface RecordingSummary {
  id: string;
  label: string;
  count: number;
}

export function StudyProgress({
  lessons,
  recordings,
}: {
  lessons: { slug: string; title: string }[];
  recordings: RecordingSummary[];
}) {
  const { reading, replay, completed } = useProgress();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  const lesson = lessons.find(item => item.slug === reading?.slug);
  const section = lessonSections.find(([id]) => id === reading?.section);
  const recording = recordings.find(item => item.id === replay?.traceId && replay.step <= item.count);
  const count = lessons.filter(item => completed.includes(item.slug)).length;
  const practised = completed.includes(practicumId);
  const steps = projectStepKeys.filter(key => completed.includes(key)).length;
  const challenges = challengeKeys.filter(key => completed.includes(key)).length;
  const clearDescriptions = [steps && "project-count", challenges && "challenge-count"].filter(Boolean).join(" ");
  if (!steps && !challenges && !practised && !count && !(lesson && section) && !recording) return null;

  function remove() {
    if (!clearProgress()) {
      setFailed(true);
      return;
    }
    document.getElementById("lesson-list")?.focus();
  }

  return (
    <section className="study-progress" aria-label="本机学习进度">
      <div className="study-links">
        {lesson && section && (
          <Link prefetch={false} href={"/learn/" + lesson.slug + "/#" + section[0]}>
            <span>继续阅读</span>
            {lesson.title} · {section[1]} <Icon name="arrow" />
          </Link>
        )}
        {recording && replay && (
          <Link prefetch={false} href={replayUrl(recording.id, replay.step)}>
            <span>继续回放</span>
            {recording.label} · 第 {two(replay.step)} 步 <Icon name="arrow" />
          </Link>
        )}
        {practised && (
          <Link prefetch={false} href="/practicum/">
            <span>综合实战已完成</span>两次报错，能否验收？ <Icon name="arrow" />
          </Link>
        )}
      </div>
      <div className="study-state">
        <strong>
          已完成 {count} / {lessons.length} 课
        </strong>
        {steps > 0 && (
          <span className="project-count" id="project-count">
            {confirming ? "也会清空毕业项目标记" : "毕业项目自记 " + steps + " / " + projectStepKeys.length + " 步"}
          </span>
        )}
        {challenges > 0 && (
          <span className="project-count" id="challenge-count">
            {confirming ? "也会清空开发挑战标记" : "开发挑战自记 " + challenges + " / " + challengeKeys.length + " 题"}
          </span>
        )}
        <div>
          {!confirming && <span>仅此浏览器</span>}
          <button
            type="button"
            onClick={() => {
              setConfirming(!confirming);
              setFailed(false);
            }}
          >
            {confirming ? "取消" : "清空进度"}
          </button>
          {confirming && (
            <button type="button" onClick={remove} aria-describedby={clearDescriptions || undefined}>
              确认清空
            </button>
          )}
        </div>
        {failed && <span role="alert">未能清空，请检查浏览器存储权限。</span>}
      </div>
    </section>
  );
}

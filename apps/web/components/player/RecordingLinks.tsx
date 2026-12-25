"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { assetPath } from "../../lib/paths.js";
import { replayUrl } from "../../lib/edition.js";
import { Icon } from "../Marks.js";
import { usePredictionAnchor } from "../lesson/PredictionVisit.js";

interface Recording {
  id: string;
  label: string;
}

export function RecordingLinks({
  recordings,
  traceId,
  lesson,
  caseId,
}: {
  recordings: Recording[];
  traceId: string;
  lesson: { title: string; order: number; slug: string; primary: boolean };
  caseId?: string;
}) {
  const base = "/learn/" + lesson.slug + "/";
  const exercise = usePredictionAnchor(base, traceId);

  const [from, setFrom] = useState({ lesson: base, suffix: "" });
  const [outcome, show] = useState("");
  useEffect(() => {
    if (!outcome) return;
    const timer = window.setTimeout(() => show(""), 2500);
    return () => window.clearTimeout(timer);
  }, [outcome]);
  useEffect(() => {
    function sync() {
      const params = new URLSearchParams(window.location.search);
      const pick = params.get("pick");
      const step = params.get("caseStep");
      const cursor = Number(params.get("step"));
      const reading =
        lesson.primary && Number.isSafeInteger(cursor) && cursor > 1 ? base + "?step=" + cursor + "#player" : base;
      setFrom({
        lesson: pick && /^[0-3]$/u.test(pick) ? base + "?pick=" + pick + "#lab" : reading,
        suffix: step && /^[1-9]\d{0,2}$/u.test(step) ? "&point=" + step : "",
      });
    }
    sync();
    window.addEventListener("popstate", sync);
    window.addEventListener("academy-step", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("academy-step", sync);
    };
  }, [base, lesson.primary]);
  const branch = traceId.endsWith("-live") ? "live" : traceId.endsWith("-denied") ? "denied" : "scripted";
  return (
    <div className="route-bar">
      <Link href={exercise ? base + "#" + exercise : from.lesson}>
        <Icon name="arrow" />
        {exercise ? "返回原题" : "返回" + (lesson.order === 1 ? "第一课" : lesson.title)}
      </Link>
      {caseId && <Link href={"/cases/" + caseId + "/?branch=" + branch + from.suffix + "#record"}>返回案例</Link>}
      <div>
        <label className="record-select">
          切换录制
          <select
            aria-label="切换录制"
            value={traceId}
            onChange={e => {
              const selected = recordings.find(r => r.id === e.target.value);
              if (selected) window.location.assign(assetPath(replayUrl(selected.id)));
            }}
          >
            {recordings.map(r => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(window.location.href).then(
              () => show("已复制"),
              () => show("请从地址栏复制"),
            );
            if (!navigator.clipboard) show("请从地址栏复制");
          }}
        >
          <Icon name="copy" />
          复制步骤链接
        </button>
      </div>
      {outcome && <span role="status">{outcome}</span>}
    </div>
  );
}

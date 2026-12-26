"use client";

import { useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import type { PublicTrace } from "@harness/contracts";
import {
  getPlayerLocationNotice,
  projectTrace,
  readPlayerLocation,
  writePlayerLocation,
} from "@harness/core/replay";
import type { PlayerLocation } from "@harness/core/replay";
import { rememberReplay } from "../../lib/study-progress.js";
import { Controls } from "./Controls.js";
import type { PlaybackSpeed } from "./Controls.js";
import { AgentTabs } from "./AgentTabs.js";
import { EventTimeline } from "./EventTimeline.js";
import { EventDetail } from "./EventDetail.js";
import { ContextInspector } from "./ContextInspector.js";
import { CodeInspector } from "./CodeInspector.js";

export function TracePlayer({ trace, notes }: { trace: PublicTrace; notes: Readonly<Record<string, string>> }) {
  return <Playback key={trace.id} trace={trace} notes={notes} />;
}
function Playback({ trace, notes }: { trace: PublicTrace; notes: Readonly<Record<string, string>> }) {
  // TraceLoader 只在浏览器读完录制后挂载播放器。首次绘制前就定位，避免先加载第 1 步的插图。
  const [location, setLocation] = useState<PlayerLocation>(() => readPlayerLocation(new URL(window.location.href), trace));
  const [notice, setNotice] = useState(() => getPlayerLocationNotice(new URL(window.location.href), trace));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [mobilePanel, setMobilePanel] = useState<"events" | "context" | "code">("events");
  const { step, agentId } = location;
  const state = projectTrace(trace, step, agentId);
  const current = trace.events[state.step];
  const atEnd = state.step === trace.events.length - 1;
  useEffect(() => {
    const restore = () => {
      const url = new URL(window.location.href);
      setLocation(readPlayerLocation(url, trace));
      setNotice(getPlayerLocationNotice(url, trace));
      setPlaying(false);
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [trace]);
  useEffect(() => {
    window.history.replaceState(
      window.history.state,
      "",
      writePlayerLocation(new URL(window.location.href), location),
    );
    rememberReplay(trace.id, location.step + 1);
    window.dispatchEvent(new Event("academy-step"));
  }, [location, trace.id]);
  useEffect(() => {
    if (!playing || atEnd) return;
    function onHide() {
      if (document.hidden) setPlaying(false);
    }
    document.addEventListener("visibilitychange", onHide);
    const timer = window.setTimeout(() => {
      const next = Math.min(step + 1, trace.events.length - 1);
      setLocation({ step: next, agentId });
      if (next === trace.events.length - 1) setPlaying(false);
    }, 1000 / speed);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [playing, atEnd, location, step, agentId, speed, trace.events.length]);
  const jump = (next: number) => {
    setPlaying(false);
    setLocation({ step: Math.max(0, Math.min(trace.events.length - 1, next)), agentId });
  };
  const toggle = () => {
    if (atEnd) setLocation({ step: 0, agentId });
    setPlaying(value => !value || atEnd);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      !event.currentTarget.contains(document.activeElement) ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    if (
      event.target instanceof Element &&
      event.target.closest("input, textarea, select, button, a, summary, [contenteditable]")
    )
      return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      jump(step + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      jump(step - 1);
    } else if (event.key === " ") {
      event.preventDefault();
      toggle();
    }
  };
  const [position, setPosition] = useState<"current" | "source">("current");
  return (
    <div
      className="player"
      data-testid="trace-player"
      role="region"
      tabIndex={0}
      aria-label="运行回放，聚焦后可用左右方向键跳步、空格播放或暂停"
      onKeyDown={onKeyDown}
    >
      <Controls
        current={current}
        step={step}
        count={trace.events.length}
        playing={playing}
        speed={speed}
        onJump={jump}
        onToggle={toggle}
        onSpeed={setSpeed}
        onReset={() => {
          setPlaying(false);
          setSpeed(1);
          setLocation({ step: 0, agentId: "" });
        }}
      />
      {notice && (
        <p role="status" className="player-notice">
          {notice}
        </p>
      )}
      <div className="measure viewer">
        <AgentTabs
          trace={trace}
          selected={agentId}
          onSelect={id => {
            setPlaying(false);
            setLocation({ step, agentId: id });
          }}
        />
        <div className="mobile-panel-tabs" role="group" aria-label="回放面板">
          <button type="button" aria-pressed={mobilePanel === "events"} onClick={() => setMobilePanel("events")}>
            事件与结果
          </button>
          <button type="button" aria-pressed={mobilePanel === "context"} onClick={() => setMobilePanel("context")}>
            请求上下文
          </button>
          <button type="button" aria-pressed={mobilePanel === "code"} onClick={() => setMobilePanel("code")}>
            源码定位
          </button>
        </div>
        <div className="playback-grid" data-mobile-panel={mobilePanel} data-side={position}>
          <EventTimeline trace={trace} step={step} agentId={agentId} onJump={jump} />
          <section className="events-panel">
            <EventDetail trace={trace} current={current} notes={notes} />
          </section>
          <div className="desktop-switch" role="group" aria-label="并排查看">
            <button aria-pressed={position === "current"} onClick={() => setPosition("current")}>
              上下文
            </button>
            <button aria-pressed={position === "source"} onClick={() => setPosition("source")}>
              源码
            </button>
          </div>
          <ContextInspector key={step + ":" + state.activeAgentId} trace={trace} state={state} agentId={agentId} />
          <div className="code-panel-container" data-mobile-panel={mobilePanel}>
            <CodeInspector trace={trace} anchorId={current?.anchorId ?? null} />
          </div>
        </div>
      </div>
    </div>
  );
}

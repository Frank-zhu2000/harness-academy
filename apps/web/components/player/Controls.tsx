import { Icon } from "../Marks.js";
import { assetPath } from "../../lib/paths.js";
import type { TraceEvent } from "@harness/contracts";
import { eventNames } from "./event-text.js";

export type PlaybackSpeed = 0.5 | 1 | 2;

function signal(type: TraceEvent["type"]) {
  switch (type) {
    case "model.requested":
      return "request";
    case "model.responded":
      return "reply";
    case "tool.requested":
      return "call";
    case "tool.finished":
      return "result";
    default:
      return "host";
  }
}

export function Controls({
  current,
  step,
  count,
  playing,
  speed,
  onJump,
  onToggle,
  onReset,
  onSpeed,
}: {
  current: TraceEvent | undefined;
  step: number;
  count: number;
  playing: boolean;
  speed: PlaybackSpeed;
  onJump: (step: number) => void;
  onToggle: () => void;
  onReset: () => void;
  onSpeed: (speed: PlaybackSpeed) => void;
}) {
  const route = signal(current?.type ?? "run.started");
  return (
    <div className="playback-toolbar">
      <div className="measure signal-grid">
        <figure
          className="loom"
          style={{ backgroundImage: "url(" + assetPath("/illustrations/route-" + route + ".webp") + ")" }}
        >
          <figcaption>
            <span>模型</span>
            <span>宿主</span>
            <span>工具</span>
          </figcaption>
        </figure>
        <div className="transport">
          <div className="now">
            <h2>{current ? eventNames[current.type] : "等待事件"}</h2>
            <span className="step-position" data-testid="step-position" aria-live="polite">
              {step + 1} / {count}
            </span>
          </div>

          <div className="playback-controls">
            <button className="play-button" onClick={onToggle}>
              <Icon name={playing ? "pause" : step === count - 1 ? "reset" : "play"} />
              <span className="sr">{playing ? "暂停" : "播放"}</span>
            </button>
            <button onClick={() => onJump(step - 1)} disabled={step === 0}>
              <Icon name="arrow" />
              <span className="sr">上一步</span>
            </button>
            <button onClick={() => onJump(step + 1)} disabled={step === count - 1}>
              <Icon name="arrow" />
              <span className="sr">下一步</span>
            </button>
            <button onClick={onReset} title="重置">
              <Icon name="reset" />
              <span className="sr">重置</span>
            </button>
            <label className="speed-control">
              倍速{" "}
              <select
                aria-label="播放速度"
                value={speed}
                onChange={e => {
                  const value = Number(e.currentTarget.value);
                  if (value === 0.5 || value === 1 || value === 2) onSpeed(value);
                }}
              >
                <option value="0.5">0.5×</option>
                <option value="1">1×</option>
                <option value="2">2×</option>
              </select>
            </label>
          </div>
          <input
            type="range"
            value={step + 1}
            min={1}
            max={count}
            aria-label="选择回放步骤"
            onChange={e => onJump(Number(e.target.value) - 1)}
          />
        </div>
      </div>
    </div>
  );
}

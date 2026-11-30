export type PlaybackSpeed = 0.5 | 1 | 2;

export function Controls({ step, count, playing, speed, onJump, onToggle, onReset, onSpeed }: {
  step: number; count: number; playing: boolean; speed: PlaybackSpeed;
  onJump: (step: number) => void; onToggle: () => void; onReset: () => void; onSpeed: (speed: PlaybackSpeed) => void;
}) {
  return <div className="playback-toolbar"><div className="playback-controls">
    <button type="button" className="play-button" onClick={onToggle}>{playing ? "暂停" : "播放"}</button>
    <button type="button" onClick={() => onJump(step - 1)} disabled={step === 0}>上一步</button>
    <button type="button" onClick={() => onJump(step + 1)} disabled={step === count - 1}>下一步</button>
    <button type="button" className="reset-button" onClick={onReset}>重置</button>
  </div><label className="speed-control">倍速 <select aria-label="播放速度" value={speed} onChange={event => {
    const value = Number(event.currentTarget.value);
    if (value === 0.5 || value === 1 || value === 2) onSpeed(value);
  }}><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option></select></label>
    <span className="step-position" data-testid="step-position" aria-live="polite">{step + 1} / {count}</span><span className="playback-mode">已有记录 · 浏览器只回放</span>
  </div>;
}

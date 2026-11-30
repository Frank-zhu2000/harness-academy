import type { PublicTrace } from "@harness/contracts";
import { eventNames, eventSource, eventSummary } from "./event-text.js";

export function EventTimeline({ trace, step, agentId, onJump }: { trace: PublicTrace; step: number; agentId: string; onJump: (step: number) => void }) {
  return <><div className="panel-heading"><h2>运行时间线</h2><span title="事件保留全局序号">{trace.events.length} 个事件</span></div><ol className="event-list">{trace.events.map((event, index) => ({ event, index })).filter(({ event }) => !agentId || event.agentId === agentId).map(({ event, index }) => <li key={event.id} className={`${index === step ? "current" : ""} ${index > step ? "future" : ""}`}><button type="button" data-event-step={index + 1} onClick={() => onJump(index)} aria-current={index === step ? "step" : undefined}><span className={`event-marker ${eventSource(event)}`}>{String(index + 1).padStart(2, "0")}</span><span className="event-description"><strong>{eventNames[event.type]}</strong><span>{event.parentAgentId !== null ? `${event.agentId} · ` : ""}{eventSummary(event)}</span></span><span className="event-time">{event.atMs} ms</span></button></li>)}</ol></>;
}

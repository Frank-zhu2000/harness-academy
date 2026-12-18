import { useEffect, useRef } from "react";
import type { PublicTrace } from "@harness/contracts";
import { eventNames, eventSummary } from "./event-text.js";
import { two } from "../../lib/edition.js";

export function EventTimeline({
  trace,
  step,
  agentId,
  onJump,
}: {
  trace: PublicTrace;
  step: number;
  agentId: string;
  onJump: (step: number) => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const target = list.current?.querySelector('[aria-current="step"]');
    if (!target || !list.current) return;
    const row = target.getBoundingClientRect(),
      box = list.current.getBoundingClientRect();
    if (row.bottom > box.bottom || row.top < box.top)
      list.current.scrollTop += row.top - box.top - (box.height - row.height) / 2;
  }, [agentId, step]);
  return (
    <section className="timeline">
      <div className="panel-heading">
        <h2>运行时间线</h2>
        <span>{trace.events.length} 个事件</span>
      </div>
      <ol ref={list} className="event-list">
        {trace.events.map((event, i) => {
          if (agentId && event.agentId !== agentId) return null;
          const title = eventNames[event.type];
          const agent = event.parentAgentId ? event.agentId + " · " : "";
          const time = event.atMs < 1000 ? event.atMs + " ms" : (event.atMs / 1000).toFixed(1) + " s";
          const label = two(i + 1) + " " + title + " " + agent + eventSummary(event);
          return (
            <li key={event.id} className={i === step ? "current" : i > step ? "future" : ""}>
              <button
                data-event-step={i + 1}
                onClick={() => onJump(i)}
                aria-current={i === step ? "step" : undefined}
                aria-label={label}
              >
                <span className="event-marker">{two(i + 1)}</span>
                <span className="event-description">
                  <strong>{title}</strong>
                  {event.parentAgentId && <small>{event.agentId}</small>}
                </span>
                <span className="event-time" aria-hidden="true" data-time={time} />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

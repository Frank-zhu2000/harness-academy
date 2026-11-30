import type { PublicTrace } from "@harness/contracts";

export function AgentTabs({ trace, selected, onSelect }: { trace: PublicTrace; selected: string; onSelect: (id: string) => void }) {
  const rootId = trace.events[0]?.agentId;
  const agents = [...new Set(trace.events.map(event => event.agentId))];
  return <div className="agent-tabs" role="group" aria-label="筛选 Agent"><button type="button" aria-pressed={selected === ""} onClick={() => onSelect("")}>全部 Agent</button>{agents.map(id => <button key={id} type="button" aria-pressed={selected === id} onClick={() => onSelect(id)}>{id}（{id === rootId ? "主任务" : "子任务"}）</button>)}</div>;
}

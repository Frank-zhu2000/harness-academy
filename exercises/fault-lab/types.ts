export type Fault = "timeout" | "duplicate" | "approval" | "write" | "context" | "memory";
export type Message = { readonly role: "call" | "tool"; readonly id: string; readonly text: string };
export type Note = {
  readonly project: string;
  readonly source: "human" | "tool";
  readonly approved: boolean;
  readonly text: string;
};
export type Order = { readonly id: string; readonly path: string; readonly text: string };
export type Ticket = { readonly decision: "yes" | "no" | "expired"; readonly order: Order };
export type Status = "blocked" | "denied" | "conflict" | "failed" | "unverified" | "delivered";
export interface Policy {
  load(notes: readonly Note[], project: string): readonly string[];
  trim(history: readonly Message[], budget: number): readonly Message[];
  permit(ticket: Ticket, order: Order): boolean;
  duplicate(done: Order, incoming: Order): "reuse" | "conflict" | "repeat";
  timeout(): "inspect" | "repeat" | "stop";
  verify(result: "ok" | "failed" | "timeout", expected: string, actual: string | null):
    "delivered" | "unverified" | "failed";
}

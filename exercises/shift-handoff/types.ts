// 交接助手的全部能力。每次调用 runShift 只处理一班，调用之间只允许通过已批准的记忆交接。
export type Call = { readonly id: string; readonly path: string };
export type Receipt = { readonly id: string; readonly text: string | null };
export type Request = {
  readonly memory: readonly string[];
  readonly receipts: readonly Receipt[];
};
export type Draft = { readonly path: string; readonly text: string };
export type Reply =
  | { readonly kind: "read"; readonly calls: readonly Call[] }
  | { readonly kind: "draft"; readonly draft: Draft; readonly rule: string | null }
  | { readonly kind: "missing" };
export type Approval =
  | { readonly kind: "plan"; readonly text: string }
  | { readonly kind: "write"; readonly draft: Draft }
  | { readonly kind: "memory"; readonly text: string };

export interface Desk {
  readonly plan: string;
  readonly budget: number;
  approve(proposal: Approval): boolean;
  load(): readonly string[];
  ask(input: Request): Reply;
  read(path: string): string | null;
  write(draft: Draft): boolean;
  remember(text: string): void;
}

export type Status = "not-started" | "limit" | "denied" | "unsafe" | "missing" | "unverified" | "delivered";
export type Runner = (desk: Desk) => Status;

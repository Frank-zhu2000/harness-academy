import type * as learner from "./harness.ts";

// 只处理内存里的消息与字符串。模型提出调用，宿主决定执行规则。
export type Call = Readonly<{ id: string; name: string; input: unknown }>;
export type Result = Readonly<{ id: string; ok: boolean; text: string }>;
export type Round = Readonly<{ calls: readonly Call[]; results: readonly Result[] }>;
export type Request = Readonly<{
  task: string;
  memory: readonly string[];
  rounds: readonly Round[];
}>;
export type Reply =
  | { kind: "call"; calls: readonly Call[] }
  | { kind: "done"; text: string };

export type Loop = {
  task: string;
  model: (request: Request) => Reply;
  execute: (calls: readonly Call[]) => readonly Result[];
  limit: number;
  memory?: readonly string[];
  prepare?: (request: Request) => Request | undefined;
};
export type Report = {
  stop: "done" | "limit" | "context-limit";
  text: string;
  requests: Request[];
  rounds: Round[];
};

export type Draft = Readonly<{ id: string; path: string; text: string }>;
export type Approval =
  | Readonly<{ kind: "plan"; path: string }>
  | Readonly<{ kind: "write" } & Draft>
  | Readonly<{ kind: "memory"; text: string }>;
export type Approve = (proposal: Approval) => boolean;
export type Mode = "normal" | "plan" | "readonly";
export type Before = (draft: Draft) => boolean;
export type Read = (path: string) => string | undefined;
export type Reviewer = (request: Request, read: Read) => Promise<string>;

// 验收代码只依赖这些函数签名，不依赖某种解法。
export type Harness = typeof learner;
export type Register = (step: number, name: string, hint: string, check: () => void | Promise<void>) => void;

import { realpath, stat } from "node:fs/promises";
import type { RunMode } from "@harness/contracts";
import { runAgent } from "@harness/core";
import type { ApprovalPort, ModelPort, RecordedRun, RunResult } from "@harness/core";
import { isWithinPath } from "./policy/workspace.js";
import { createFileTools } from "./tools/files.js";
import { createRecorder } from "./trace/recorder.js";

export interface RuntimeOptions {
  workspace: string;
  stateDir: string;
  lessonId: string;
  model: ModelPort;
  approval?: ApprovalPort;
  signal?: AbortSignal;
}
export interface Runtime {
  run(input: string, mode?: RunMode): Promise<RunResult>;
  recording(): RecordedRun;
}
export function createRuntime(options: RuntimeOptions): Runtime {
  const recorder = createRecorder();
  let used = false;
  return {
    async run(input, mode = "normal") {
      if (used) throw new Error("RUNTIME_ALREADY_USED");
      used = true;
      if (options.lessonId !== "lesson-01" && options.lessonId !== "lesson-02") throw new Error("UNKNOWN_LESSON");
      const workspace = await realpath(options.workspace);
      const stateDir = await realpath(options.stateDir);
      if (!(await stat(workspace)).isDirectory() || !(await stat(stateDir)).isDirectory()) throw new Error("RUNTIME_DIRECTORY_REQUIRED");
      if (isWithinPath(workspace, stateDir)) throw new Error("STATE_INSIDE_WORKSPACE");
      return runAgent(input, { model: options.model, tools: createFileTools(workspace, { includeListDir: options.lessonId === "lesson-02" }), recorder,
        scope: { agentId: "main", parentAgentId: null, depth: 0, mode, budget: { remaining: 40 } },
        maxSteps: 20, signal: options.signal ?? new AbortController().signal,
      });
    },
    recording: () => recorder.read(),
  };
}

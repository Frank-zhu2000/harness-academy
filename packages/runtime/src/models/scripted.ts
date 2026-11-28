import type { ModelPort, ModelResponse } from "@harness/core";
import { ModelError } from "@harness/core";

export function createScriptedModel(responses: readonly ModelResponse[]): ModelPort {
  const script = structuredClone(responses);
  let cursor = 0;
  return {
    complete(_request, signal) {
      if (signal.aborted) return Promise.reject(new Error("CANCELLED"));
      const response = script[cursor];
      if (!response) return Promise.reject(new ModelError("SCRIPT_EXHAUSTED"));
      cursor++;
      return Promise.resolve(structuredClone(response));
    },
  };
}

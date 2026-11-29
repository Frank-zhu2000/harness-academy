export class ModelError extends Error {
  constructor(readonly code: "MODEL_ERROR" | "MODEL_TIMEOUT" | "MODEL_RATE_LIMIT" | "INVALID_MODEL_RESPONSE" | "SCRIPT_EXHAUSTED") {
    super(code);
    this.name = "ModelError";
  }
}

export class ContextError extends Error {
  constructor(readonly code: "CONTEXT_LIMIT" | "CONTEXT_ERROR" | "SUMMARY_FAILED" | "REQUEST_BUDGET") {
    super(code);
    this.name = "ContextError";
  }
}

// 宿主必须能终止等待；即使适配器没有实现取消，也不让循环永久悬挂。
export function withCancellation<T>(operation: () => Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const cancel = () => { reject(new Error("CANCELLED")); };
    if (signal.aborted) { cancel(); return; }
    signal.addEventListener("abort", cancel, { once: true });
    Promise.resolve().then(operation).then(resolve, reject).finally(() => signal.removeEventListener("abort", cancel)).catch(reject);
  });
}

// 只在本地显式选择真实模型后创建。读取上限按字节计算，允许汉字跨块传输。
async function readJson(response: Response, signal: AbortSignal): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("INVALID_RESPONSE");
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const bytes = new Uint8Array(64 * 1024);
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > bytes.length) {
        cancel();
        throw new Error("INVALID_RESPONSE");
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size));
    const data: unknown = JSON.parse(text);
    return data;
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export function createTransport(env: Readonly<Record<string, string | undefined>>, fetcher: typeof fetch = fetch) {
  const { MODEL_BASE_URL: base, MODEL_ID: model, MODEL_API_KEY: key } = env;
  if (!base || !model || !key || !/^[!-~]+$/u.test(key) || !/^[!-~]+$/u.test(model) ||
      !/^https:\/\/[^/?#@\\\s]+(?:\/[^?#\\\s]*)?$/iu.test(base) || !URL.canParse(base)) throw new Error("CONFIG");
  const endpoint = base.replace(/\/+$/u, "") + "/chat/completions";
  let attempts = 0;

  async function send(body: unknown): Promise<unknown> {
    let json: string | undefined;
    try { json = JSON.stringify(body); } catch { throw new Error("INVALID_RESPONSE"); }
    if (!json) throw new Error("INVALID_RESPONSE");

    // 请求头和响应正文共用一个截止时间。即使网络请求失败，也不退还次数。
    if (attempts >= 2) throw new Error("LIMIT");
    attempts++;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => controller.abort(), 30_000);
    const timeout = new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(new Error("TIMEOUT")), { once: true });
    });
    try {
      let response: Response;
      try {
        response = await Promise.race([fetcher(endpoint, {
          method: "POST", redirect: "error", signal, body: json,
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        }), timeout]);
      } catch { throw new Error(signal.aborted ? "TIMEOUT" : "NETWORK"); }
      if (!response.ok) {
        void response.body?.cancel().catch(() => undefined);
        if (response.status === 429) throw new Error("RATE_LIMIT");
        if (response.status === 401 || response.status === 403) throw new Error("AUTH");
        throw new Error("HTTP");
      }
      try { return await Promise.race([readJson(response, signal), timeout]); }
      catch { throw new Error(signal.aborted ? "TIMEOUT" : "INVALID_RESPONSE"); }
    } finally { clearTimeout(timer); }
  }
  return { model, send };
}

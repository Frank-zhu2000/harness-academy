import OpenAI from "openai";
import type { ChatCompletion, ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { JsonObjectSchema, MessageSchema, ToolCallSchema, UsageSchema } from "@harness/contracts";
import type { Message } from "@harness/contracts";
import { ModelError } from "@harness/core";
import type { ModelPort, ModelResponse } from "@harness/core";

export interface LiveModelConfig {
  baseURL: string;
  model: string;
  apiKey: string;
  fetch?: typeof globalThis.fetch;
}
function toSdkMessage(message: Message): ChatCompletionMessageParam {
  switch (message.role) {
    case "system": return { role: "system", content: message.content };
    case "user": return { role: "user", content: message.content };
    case "assistant": return {
      role: "assistant", content: message.content,
      ...(message.toolCalls?.length ? { tool_calls: message.toolCalls.map(call => ({ id: call.id, type: "function", function: { name: call.name, arguments: JSON.stringify(call.arguments) } })) } : {}),
    };
    case "tool": {
      if (!message.toolCallId) throw new ModelError("INVALID_MODEL_RESPONSE");
      return { role: "tool", content: message.content, tool_call_id: message.toolCallId };
    }
    default: {
      const unreachable: never = message.role;
      return unreachable;
    }
  }
}

function normalize(response: ChatCompletion, id: string): ModelResponse {
  const choice = response.choices?.[0];
  if (!choice || !choice.message || choice.message.role !== "assistant") throw new ModelError("INVALID_MODEL_RESPONSE");
  const { message, finish_reason: reason } = choice;
  let finish: ModelResponse["finish"];
  switch (reason) {
    case "stop": finish = message.refusal ? "refusal" : "complete"; break;
    case "tool_calls": finish = "tools"; break;
    case "length": finish = "limit"; break;
    case "content_filter": finish = "refusal"; break;
    default: throw new ModelError("INVALID_MODEL_RESPONSE");
  }
  const calls = (message.tool_calls ?? []).map(call => {
    if (call.type !== "function") throw new ModelError("INVALID_MODEL_RESPONSE");
    const parsed: unknown = JSON.parse(call.function.arguments);
    return ToolCallSchema.parse({ id: call.id, name: call.function.name, arguments: JsonObjectSchema.parse(parsed) });
  });
  if ((finish === "tools") !== (calls.length > 0)) throw new ModelError("INVALID_MODEL_RESPONSE");
  const inputTokens = response.usage?.prompt_tokens ?? null;
  const outputTokens = response.usage?.completion_tokens ?? null;
  return {
    message: MessageSchema.parse({ id, role: "assistant", source: "model", content: message.refusal || message.content || (finish === "refusal" ? "模型拒绝了请求" : ""), ...(calls.length ? { toolCalls: calls } : {}) }),
    usage: UsageSchema.parse({ source: inputTokens === null && outputTokens === null ? "unknown" : "reported", inputTokens, outputTokens }),
    finish,
  };
}

function modelFailure(error: unknown, signal: AbortSignal): Error {
  if (signal.aborted) return new Error("CANCELLED");
  if (error instanceof OpenAI.APIConnectionTimeoutError) return new ModelError("MODEL_TIMEOUT");
  if (error instanceof OpenAI.APIError && error.status === 429) return new ModelError("MODEL_RATE_LIMIT");
  if (error instanceof SyntaxError) return new ModelError("INVALID_MODEL_RESPONSE");
  return new ModelError("MODEL_ERROR");
}

export function createLiveModel(config: LiveModelConfig): ModelPort {
  if (!config.baseURL.trim() || !config.model.trim() || !config.apiKey.trim()) throw new Error("MODEL_CONFIG_REQUIRED");
  const endpoint = new URL(config.baseURL);
  if (!["http:", "https:"].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw new Error("MODEL_CONFIG_INVALID");
  const client = new OpenAI({ baseURL: config.baseURL, apiKey: config.apiKey, timeout: 30_000, maxRetries: 2, logLevel: "off", ...(config.fetch ? { fetch: config.fetch } : {}) });
  let sequence = 0;
  return {
    async complete(request, signal) {
      signal.throwIfAborted();
      let response: ChatCompletion;
      try {
        response = await client.chat.completions.create({ model: config.model, messages: request.messages.map(toSdkMessage),
          ...(request.tools.length ? { tools: request.tools.map(tool => ({ type: "function", function: { name: tool.name, description: tool.description, parameters: structuredClone(tool.inputSchema) } })) } : {}), stream: false,
        }, { signal });
      } catch (error) {
        throw modelFailure(error, signal);
      }
      try {
        return normalize(response, `model-response-${++sequence}`);
      } catch {
        throw new ModelError("INVALID_MODEL_RESPONSE");
      }
    },
  };
}

import type {
  AssistantCompletion,
  AssistantMessage,
  AssistantToolCall,
  AssistantToolSpec,
  AssistantWireFormat,
} from "./assistant-types";
import { HttpStatusError } from "./http-client";
import { AI_PROVIDER_REGISTRY } from "./registry";
import type { AiProviderConfig, AiProviderId, IHttpClient } from "./types";

export const ASSISTANT_MAX_OUTPUT_TOKENS = 4096;
export const ASSISTANT_OLLAMA_NUM_CTX = 32768;

export function assistantWireFormatFor(provider: AiProviderId): AssistantWireFormat {
  if (provider === "anthropic") return "anthropic";
  if (provider === "ollama") return "ollama";
  return "openai";
}

export interface AssistantRequestInput {
  model: string;
  system: string;
  messages: readonly AssistantMessage[];
  tools: readonly AssistantToolSpec[];
  maxTokens?: number;
}

function openAiTools(tools: readonly AssistantToolSpec[]) {
  return tools.map((tool) => ({
    type: "function",
    function: { name: tool.name, description: tool.description, parameters: tool.parameters },
  }));
}

function toOpenAiMessages(system: string, messages: readonly AssistantMessage[]) {
  const out: Record<string, unknown>[] = [{ role: "system", content: system }];
  for (const message of messages) {
    if (message.role === "tool") {
      out.push({ role: "tool", tool_call_id: message.toolCallId, content: message.content });
    } else if (message.role === "assistant" && message.toolCalls?.length) {
      out.push({
        role: "assistant",
        content: message.content || null,
        tool_calls: message.toolCalls.map((call) => ({
          id: call.id,
          type: "function",
          function: { name: call.name, arguments: JSON.stringify(call.arguments) },
        })),
      });
    } else {
      out.push({ role: message.role, content: message.content });
    }
  }
  return out;
}

function toOllamaMessages(system: string, messages: readonly AssistantMessage[]) {
  const out: Record<string, unknown>[] = [{ role: "system", content: system }];
  for (const message of messages) {
    if (message.role === "tool") {
      out.push({ role: "tool", content: message.content, tool_name: message.toolName });
    } else if (message.role === "assistant" && message.toolCalls?.length) {
      out.push({
        role: "assistant",
        content: message.content,
        tool_calls: message.toolCalls.map((call) => ({
          function: { name: call.name, arguments: call.arguments },
        })),
      });
    } else {
      out.push({ role: message.role, content: message.content });
    }
  }
  return out;
}

type AnthropicBlock = Record<string, unknown>;

function toAnthropicMessages(messages: readonly AssistantMessage[]) {
  const out: { role: "user" | "assistant"; content: AnthropicBlock[] }[] = [];
  const push = (role: "user" | "assistant", blocks: AnthropicBlock[]) => {
    if (!blocks.length) return;
    const last = out.at(-1);
    if (last?.role === role) last.content.push(...blocks);
    else out.push({ role, content: blocks });
  };
  for (const message of messages) {
    if (message.role === "tool") {
      push("user", [
        { type: "tool_result", tool_use_id: message.toolCallId, content: message.content },
      ]);
    } else if (message.role === "assistant") {
      const blocks: AnthropicBlock[] = [];
      if (message.content.trim()) blocks.push({ type: "text", text: message.content });
      for (const call of message.toolCalls ?? []) {
        blocks.push({ type: "tool_use", id: call.id, name: call.name, input: call.arguments });
      }
      push("assistant", blocks);
    } else if (message.content.trim()) {
      push("user", [{ type: "text", text: message.content }]);
    }
  }
  return out;
}

export function buildAssistantRequestBody(
  format: AssistantWireFormat,
  input: AssistantRequestInput,
): Record<string, unknown> {
  const maxTokens = input.maxTokens ?? ASSISTANT_MAX_OUTPUT_TOKENS;
  if (format === "anthropic") {
    return {
      model: input.model,
      max_tokens: maxTokens,
      system: input.system,
      messages: toAnthropicMessages(input.messages),
      ...(input.tools.length
        ? {
            tools: input.tools.map((tool) => ({
              name: tool.name,
              description: tool.description,
              input_schema: tool.parameters,
            })),
          }
        : {}),
    };
  }
  if (format === "ollama") {
    return {
      model: input.model,
      stream: false,
      options: { num_ctx: ASSISTANT_OLLAMA_NUM_CTX },
      messages: toOllamaMessages(input.system, input.messages),
      ...(input.tools.length ? { tools: openAiTools(input.tools) } : {}),
    };
  }
  return {
    model: input.model,
    max_tokens: maxTokens,
    messages: toOpenAiMessages(input.system, input.messages),
    ...(input.tools.length ? { tools: openAiTools(input.tools), tool_choice: "auto" } : {}),
  };
}

function parseToolArgs(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

interface AnthropicResponsePayload {
  content?: Array<{
    type?: unknown;
    text?: unknown;
    id?: unknown;
    name?: unknown;
    input?: unknown;
  }>;
  model?: unknown;
}

interface OllamaResponsePayload {
  message?: {
    content?: unknown;
    tool_calls?: Array<{ function?: { name?: unknown; arguments?: unknown } }>;
  };
  model?: unknown;
}

interface OpenAiResponsePayload {
  choices?: Array<{
    message?: {
      content?: unknown;
      tool_calls?: Array<{
        id?: unknown;
        function?: { name?: unknown; arguments?: unknown };
      }>;
    };
  }>;
  model?: unknown;
}

export function parseAssistantResponse(
  format: AssistantWireFormat,
  data: unknown,
): AssistantCompletion {
  if (format === "anthropic") {
    const payload = (data && typeof data === "object" ? data : {}) as AnthropicResponsePayload;
    const blocks = Array.isArray(payload.content) ? payload.content : [];
    const textParts: string[] = [];
    const toolCalls: AssistantToolCall[] = [];
    for (const block of blocks) {
      if (!block || typeof block !== "object") continue;
      if (block.type === "text" && typeof block.text === "string") {
        textParts.push(block.text);
      } else if (block.type === "tool_use" && typeof block.name === "string") {
        toolCalls.push({
          id: typeof block.id === "string" ? block.id : `call_${toolCalls.length}`,
          name: block.name,
          arguments: parseToolArgs(block.input),
        });
      }
    }
    return {
      text: textParts.join("\n").trim(),
      toolCalls,
      model: typeof payload.model === "string" ? payload.model : undefined,
    };
  }

  if (format === "ollama") {
    const payload = (data && typeof data === "object" ? data : {}) as OllamaResponsePayload;
    const msg = payload.message && typeof payload.message === "object" ? payload.message : {};
    const rawCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    const toolCalls: AssistantToolCall[] = rawCalls.flatMap((rawCall, index) => {
      if (!rawCall || typeof rawCall !== "object") return [];
      const fn = rawCall.function;
      if (!fn || typeof fn.name !== "string") return [];
      return [
        {
          id: `ollama_call_${index}_${Date.now().toString(36)}`,
          name: fn.name,
          arguments: parseToolArgs(fn.arguments),
        },
      ];
    });
    return {
      text: typeof msg.content === "string" ? msg.content.trim() : "",
      toolCalls,
      model: typeof payload.model === "string" ? payload.model : undefined,
    };
  }

  const payload = (data && typeof data === "object" ? data : {}) as OpenAiResponsePayload;
  const choices = Array.isArray(payload.choices) ? payload.choices : [];
  const first = choices[0] && typeof choices[0] === "object" ? choices[0] : {};
  const message = first.message && typeof first.message === "object" ? first.message : {};
  const rawCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
  const toolCalls: AssistantToolCall[] = rawCalls.flatMap((call, index) => {
    if (!call || typeof call !== "object") return [];
    if (!call.function || typeof call.function.name !== "string") return [];
    return [
      {
        id: typeof call.id === "string" ? call.id : `call_${index}`,
        name: call.function.name,
        arguments: parseToolArgs(call.function.arguments),
      },
    ];
  });
  return {
    text: typeof message.content === "string" ? message.content.trim() : "",
    toolCalls,
    model: typeof payload.model === "string" ? payload.model : undefined,
  };
}

export async function completeAssistantChat(
  http: IHttpClient,
  config: AiProviderConfig,
  input: Omit<AssistantRequestInput, "model"> & { model?: string },
  signal?: AbortSignal,
): Promise<AssistantCompletion> {
  const meta = AI_PROVIDER_REGISTRY[config.provider];
  if (meta.requiresApiKey && !config.apiKey?.trim()) {
    throw new Error(`${meta.displayName} requires an API key.`);
  }
  const model = input.model?.trim() || config.model?.trim() || meta.defaultModel;
  const baseUrl = (config.baseUrl?.trim() || meta.defaultBaseUrl).replace(/\/+$/, "");
  const format = assistantWireFormatFor(config.provider);

  const url =
    format === "anthropic"
      ? `${baseUrl}/messages`
      : format === "ollama"
        ? `${baseUrl}/api/chat`
        : `${baseUrl}/chat/completions`;

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (format === "anthropic") {
    headers["x-api-key"] = config.apiKey?.trim() ?? "";
    headers["anthropic-version"] = "2023-06-01";
  } else if (format === "openai" && config.apiKey?.trim()) {
    headers["Authorization"] = `Bearer ${config.apiKey.trim()}`;
    if (config.provider === "openrouter") {
      headers["X-Title"] = "vaultlint";
    }
  }

  const body = buildAssistantRequestBody(format, {
    ...input,
    model,
  });

  const response = await http.request({
    url,
    method: "POST",
    headers,
    body,
    timeoutMs: config.timeoutMs ?? 60_000,
    signal,
  });

  if (response.status >= 400) {
    throw new HttpStatusError(
      `${meta.displayName} returned HTTP ${response.status}.`,
      response.status,
    );
  }

  return parseAssistantResponse(format, response.data);
}

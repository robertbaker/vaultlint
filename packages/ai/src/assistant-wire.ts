import {
  AssistantHttpError,
  createAssistantProviders,
  type AssistantCompletion,
  type AssistantProviderMeta,
  type AssistantRequestInput,
  type AssistantWireFormat,
} from "@r5industries/assistant-core";

import { HttpStatusError } from "./http-client";
import { AI_PROVIDER_REGISTRY } from "./registry";
import type { AiProviderConfig, AiProviderId, IHttpClient } from "./types";

export function assistantWireFormatFor(provider: AiProviderId): AssistantWireFormat {
  if (provider === "anthropic") return "anthropic";
  if (provider === "ollama") return "ollama";
  return "openai";
}

function providerMeta(id: AiProviderId): AssistantProviderMeta {
  const { displayName, defaultBaseUrl, defaultModel, requiresApiKey } = AI_PROVIDER_REGISTRY[id];
  const wireFormat = assistantWireFormatFor(id);
  return {
    wireFormat,
    label: displayName,
    defaultBaseUrl,
    defaultModel,
    requiresApiKey,
    ...(id === "openrouter" ? { headers: { "X-Title": "vaultlint" } } : {}),
    // Current OpenAI models reject `max_tokens`; the other compatible APIs still expect it.
    ...(wireFormat === "openai"
      ? { openAiMaxTokensField: id === "openai" ? "max_completion_tokens" : "max_tokens" }
      : {}),
  };
}

const providers = createAssistantProviders(
  Object.fromEntries(
    (Object.keys(AI_PROVIDER_REGISTRY) as AiProviderId[]).map((id) => [id, providerMeta(id)]),
  ) as Record<AiProviderId, AssistantProviderMeta>,
  // The Web UI calls Anthropic straight from the page.
  { anthropicBrowserAccess: true },
);

export async function completeAssistantChat(
  http: IHttpClient,
  config: AiProviderConfig,
  input: Omit<AssistantRequestInput, "model"> & { model?: string },
  signal?: AbortSignal,
): Promise<AssistantCompletion> {
  try {
    return await providers.complete(config.provider, {
      ...input,
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: input.model?.trim() || config.model,
      signal,
      send: (request) => http.request({ ...request, timeoutMs: config.timeoutMs ?? 60_000 }),
    });
  } catch (error) {
    if (error instanceof AssistantHttpError) {
      throw new HttpStatusError(error.message, error.status);
    }
    throw error;
  }
}

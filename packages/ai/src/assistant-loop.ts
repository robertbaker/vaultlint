import type {
  AssistantCompletion,
  AssistantMessage,
  AssistantStatsCard,
  AssistantTable,
  AssistantToolCall,
  AssistantToolResult,
  AssistantToolSpec,
} from "./assistant-types";

export const ASSISTANT_MAX_STEPS = 8;
export const ASSISTANT_CONTEXT_MESSAGES = 40;
const MAX_TOOL_TEXT_BYTES = 24_000;

export type AssistantLoopEvent =
  | { type: "message"; message: AssistantMessage }
  | { type: "tool-start"; call: AssistantToolCall; tool?: AssistantToolSpec }
  | { type: "tool-end"; call: AssistantToolCall; result: AssistantToolResult; declined?: boolean }
  | { type: "table"; call: AssistantToolCall; table: AssistantTable }
  | { type: "stats"; call: AssistantToolCall; stats: AssistantStatsCard }
  | { type: "thinking"; step: number; afterTools: boolean };

export interface AssistantLoopDeps {
  tools: readonly AssistantToolSpec[];
  complete(messages: AssistantMessage[], signal?: AbortSignal): Promise<AssistantCompletion>;
  runTool(call: AssistantToolCall, signal?: AbortSignal): Promise<AssistantToolResult>;
  confirm(call: AssistantToolCall, tool: AssistantToolSpec): Promise<boolean>;
  onEvent?(event: AssistantLoopEvent): void;
  signal?: AbortSignal;
  maxSteps?: number;
}

export class AssistantAbortedError extends Error {
  constructor() {
    super("Stopped.");
    this.name = "AssistantAbortedError";
  }
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new AssistantAbortedError();
}

export function trimAssistantHistory(
  messages: readonly AssistantMessage[],
  max = ASSISTANT_CONTEXT_MESSAGES,
): AssistantMessage[] {
  if (messages.length <= max) return [...messages];
  let start = messages.length - max;
  while (start < messages.length && messages[start].role !== "user") start += 1;
  return start < messages.length ? messages.slice(start) : messages.slice(-max);
}

function serializeToolPayload(payload: unknown): string {
  const json = JSON.stringify(payload ?? null);
  if (json.length <= MAX_TOOL_TEXT_BYTES) return json;
  return JSON.stringify({
    truncated: true,
    preview: json.slice(0, MAX_TOOL_TEXT_BYTES),
  });
}

function summarizeTableForModel(table: AssistantTable) {
  return {
    title: table.title,
    columns: table.columns,
    rowCount: table.rows.length,
    sampleRows: table.rows.slice(0, 20),
    shownToUser: true,
  };
}

function toolMessage(call: AssistantToolCall, result: AssistantToolResult): AssistantMessage {
  const payload = result.ok
    ? result.table
      ? summarizeTableForModel(result.table)
      : result.content
    : { error: result.error || "The tool failed." };
  return {
    role: "tool",
    toolCallId: call.id,
    toolName: call.name,
    content: serializeToolPayload(payload),
  };
}

export async function runAssistantTurn(
  history: readonly AssistantMessage[],
  deps: AssistantLoopDeps,
): Promise<AssistantMessage[]> {
  const added: AssistantMessage[] = [];
  const emit = (event: AssistantLoopEvent) => deps.onEvent?.(event);
  const byName = new Map(deps.tools.map((tool) => [tool.name, tool]));
  const maxSteps = deps.maxSteps ?? ASSISTANT_MAX_STEPS;

  for (let step = 0; step < maxSteps; step++) {
    throwIfAborted(deps.signal);
    emit({ type: "thinking", step, afterTools: step > 0 });

    let completion: AssistantCompletion;
    try {
      completion = await deps.complete(trimAssistantHistory([...history, ...added]), deps.signal);
    } catch (error) {
      throwIfAborted(deps.signal);
      throw error;
    }
    throwIfAborted(deps.signal);

    const assistant: AssistantMessage = {
      role: "assistant",
      content: completion.text,
      ...(completion.toolCalls.length ? { toolCalls: completion.toolCalls } : {}),
    };
    added.push(assistant);
    emit({ type: "message", message: assistant });

    if (!completion.toolCalls.length) return added;

    for (const call of completion.toolCalls) {
      throwIfAborted(deps.signal);
      const spec = byName.get(call.name);
      emit({ type: "tool-start", call, tool: spec });

      if (!spec) {
        const result: AssistantToolResult = {
          ok: false,
          error: `Unknown or unavailable tool "${call.name}".`,
        };
        added.push(toolMessage(call, result));
        emit({ type: "tool-end", call, result });
        continue;
      }

      if (spec.effect === "write") {
        const approved = await deps.confirm(call, spec);
        throwIfAborted(deps.signal);
        if (!approved) {
          const result: AssistantToolResult = {
            ok: false,
            error: "The user declined this action.",
          };
          added.push(toolMessage(call, result));
          emit({ type: "tool-end", call, result, declined: true });
          continue;
        }
      }

      let result: AssistantToolResult;
      try {
        result = await deps.runTool(call, deps.signal);
      } catch (error) {
        if (error instanceof AssistantAbortedError) throw error;
        result = {
          ok: false,
          error: error instanceof Error ? error.message : "Tool execution failed.",
        };
      }
      throwIfAborted(deps.signal);

      added.push(toolMessage(call, result));
      if (result.ok && result.table) {
        emit({ type: "table", call, table: result.table });
      }
      if (result.ok && result.stats) {
        emit({ type: "stats", call, stats: result.stats });
      }
      emit({ type: "tool-end", call, result });
    }
  }

  const fallback: AssistantMessage = {
    role: "assistant",
    content: "Reached the maximum number of tool steps for this turn.",
  };
  added.push(fallback);
  emit({ type: "message", message: fallback });
  return added;
}

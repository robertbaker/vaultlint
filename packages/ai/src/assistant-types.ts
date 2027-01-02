/**
 * Assistant types: the transcript, tool-call and table shapes come from
 * `@r5industries/assistant-core`; stats cards and the read/write effect are vaultlint's.
 */
import type {
  AssistantToolResult as CoreToolResult,
  AssistantToolSpec as CoreToolSpec,
} from "@r5industries/assistant-core";

export {
  assistantTableFileName,
  assistantTableToCsv,
  normalizeAssistantFabDock,
  type AssistantCell,
  type AssistantCompletion,
  type AssistantFabDock,
  type AssistantMessage,
  type AssistantRole,
  type AssistantTable,
  type AssistantToolCall,
  type AssistantWireFormat,
} from "@r5industries/assistant-core";

export interface AssistantStatTile {
  label: string;
  value: string;
  tone?: "default" | "success" | "warning" | "danger";
}

export interface AssistantStatsCard {
  title: string;
  tiles: AssistantStatTile[];
}

export interface AssistantToolResult extends CoreToolResult {
  /** Card shown to the user alongside `content`, which is what the model reads. */
  stats?: AssistantStatsCard;
}

export type AssistantToolEffect = "read" | "write";

export interface AssistantToolSpec extends CoreToolSpec {
  effect: AssistantToolEffect;
}

/**
 * Shared types for the in-app AI chat assistant: provider-neutral transcript, tool calls, tool
 * specs, and structured table previews.
 */

export type AssistantRole = "user" | "assistant" | "tool";

export interface AssistantToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface AssistantMessage {
  role: AssistantRole;
  content: string;
  toolCalls?: AssistantToolCall[];
  toolCallId?: string;
  toolName?: string;
}

export type AssistantCell = string | number | boolean | null;

export interface AssistantTable {
  title: string;
  columns: string[];
  rows: AssistantCell[][];
}

export interface AssistantStatTile {
  label: string;
  value: string;
  tone?: "default" | "success" | "warning" | "danger";
}

export interface AssistantStatsCard {
  title: string;
  tiles: AssistantStatTile[];
}

export interface AssistantToolResult {
  ok: boolean;
  content?: unknown;
  error?: string;
  table?: AssistantTable;
  stats?: AssistantStatsCard;
}

export interface AssistantCompletion {
  text: string;
  toolCalls: AssistantToolCall[];
  model?: string;
}

export type AssistantWireFormat = "openai" | "anthropic" | "ollama";

export type AssistantToolEffect = "read" | "write";

export interface AssistantToolSpec {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  effect: AssistantToolEffect;
}

export interface AssistantFabDock {
  edge: "left" | "right" | "top" | "bottom";
  offset: number;
}

export function normalizeAssistantFabDock(raw: unknown): AssistantFabDock | null {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<AssistantFabDock>;
  const edges = ["left", "right", "top", "bottom"] as const;
  if (!edges.includes(value.edge as AssistantFabDock["edge"])) return null;
  const offset = Number(value.offset);
  return {
    edge: value.edge as AssistantFabDock["edge"],
    offset: Number.isFinite(offset) ? Math.min(1, Math.max(0, offset)) : 1,
  };
}

export function assistantTableToCsv(table: AssistantTable): string {
  const escape = (cell: AssistantCell): string => {
    const s = cell === null || cell === undefined ? "" : String(cell);
    return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const header = table.columns.map(escape).join(",");
  const rows = table.rows.map((row) => row.map(escape).join(","));
  return [header, ...rows].join("\r\n");
}

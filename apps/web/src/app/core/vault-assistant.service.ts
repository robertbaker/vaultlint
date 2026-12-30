import { computed, inject, Injectable, signal } from "@angular/core";
import {
  assistantWireFormatFor,
  buildVaultAssistantFollowUps,
  buildVaultAssistantSystemPrompt,
  completeAssistantChat,
  FetchHttpClient,
  normalizeAssistantFabDock,
  renderAssistantMarkdown,
  runAssistantTurn,
  summarizeAssistantTableForModel,
  type AiProviderConfig,
  type AiProviderId,
  type AssistantFabDock,
  type AssistantMessage,
  type AssistantStatsCard,
  type AssistantTable,
  type AssistantToolCall,
  type AssistantToolEffect,
  type AssistantToolResult,
  type AssistantToolSpec,
  type IHttpClient,
} from "@vaultlint/ai";
import type { VaultFormatId } from "@vaultlint/vault-formats";
import { VAULT_FORMATS } from "@vaultlint/vault-formats/metadata";
import { computeVaultBreakdown, suggestSubdomainMappings } from "@vaultlint/vault-ops";
import { getSafeUriDisplayLabel, getUriString, inferItemType } from "@vaultlint/vault-schema";

import { BROWSER_STORAGE } from "./storage.token";
import { ThemeService } from "./theme.service";
import { VaultStoreService } from "./vault-store.service";
import type { ExplorerFilterMode, ExplorerTypeFilter, ThemeMode, VaultTabId } from "./vault.models";

const ASSISTANT_PREFS_KEY = "vaultlint-assistant-prefs";

export interface VaultAssistantPrefs {
  provider: AiProviderId;
  model: string;
  baseUrl: string;
  showFab: boolean;
  fabDock: AssistantFabDock | null;
}

const DEFAULT_PREFS: VaultAssistantPrefs = {
  provider: "ollama",
  model: "",
  baseUrl: "",
  showFab: true,
  fabDock: null,
};

export interface VaultWebController {
  activeTab: () => VaultTabId;
  navigateTab: (tab: VaultTabId) => void;
  setExplorerFilter: (
    filter: ExplorerFilterMode,
    query?: string,
    type?: ExplorerTypeFilter,
  ) => void;
  openCoverage: () => void;
  openChangelog: () => void;
  openEditItem?: (index: number) => void;
}

export type AssistantChatEntry =
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "assistant"; text: string; html: string }
  | {
      id: string;
      kind: "tool";
      callId: string;
      label: string;
      status: "running" | "done" | "error" | "declined";
      detail?: string;
    }
  | {
      id: string;
      kind: "confirm";
      callId: string;
      text: string;
      effect: AssistantToolEffect;
      status: "pending" | "approved" | "declined";
    }
  | { id: string; kind: "table"; table: AssistantTable }
  | { id: string; kind: "stats"; stats: AssistantStatsCard }
  | { id: string; kind: "error"; text: string };

const TOOL_LABELS: Record<string, string> = {
  get_app_state: "Checking workspace state",
  navigate_tab: "Switching tab",
  set_explorer_filter: "Filtering explorer",
  set_theme: "Changing theme",
  set_export_format: "Setting export format",
  list_supported_formats: "Listing supported formats",
  generate_password: "Generating password",
  get_vault_summary: "Reading vault summary",
  search_items: "Searching vault items",
  list_lint_findings: "Reading lint findings",
  list_duplicates: "Checking duplicate groups",
  list_weak_passwords: "Checking weak passwords",
  list_reused_passwords: "Checking reused passwords",
  list_invalid_uris: "Checking invalid URIs",
  batch_edit_preview: "Previewing batch edit",
  undo: "Undoing last change",
  redo: "Redoing last change",
  open_coverage: "Opening format coverage",
  open_changelog: "Opening changelog",
  open_edit_item: "Opening item editor",
  suggest_domain_mappings: "Suggesting domain mappings",
  apply_domain_mappings: "Applying domain mappings",
  merge_duplicate_group: "Merging duplicate group",
  update_item: "Updating item",
  load_sample_vault: "Loading sample vault",
  apply_lint_fixes: "Applying lint fixes",
  merge_all_duplicates: "Merging duplicate groups",
  normalize_items: "Normalizing items",
  batch_edit_apply: "Applying batch edit",
  regenerate_weak_passwords: "Regenerating weak passwords",
  create_item: "Creating item",
  delete_item: "Deleting item",
  export_vault: "Exporting vault",
  export_report: "Exporting report",
  check_hibp: "Checking HIBP breaches",
};

const VALID_TABS: readonly VaultTabId[] = [
  "explorer",
  "lint",
  "duplicates",
  "security",
  "batch",
  "migration",
  "ai",
  "aegis",
  "activity",
];

const str = (description: string) => ({ type: "string", description });
const int = (description: string) => ({ type: "integer", description });
const bool = (description: string) => ({ type: "boolean", description });
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
  additionalProperties: false,
});

export const VAULTLINT_CHAT_TOOLS: readonly AssistantToolSpec[] = Object.freeze([
  {
    name: "get_app_state",
    description:
      "Get current Web UI state: whether a vault is loaded, item count, active tab, theme, export format, and undo/redo availability.",
    parameters: obj({}),
    effect: "read",
  },
  {
    name: "navigate_tab",
    description: "Switch the active workspace tab in the Web UI.",
    parameters: obj(
      {
        tab: {
          type: "string",
          enum: [...VALID_TABS],
          description: "Target tab ID.",
        },
      },
      ["tab"],
    ),
    effect: "read",
  },
  {
    name: "set_explorer_filter",
    description:
      "Filter the Vault Explorer by status mode, search query, and/or item type, and switch to the Explorer tab.",
    parameters: obj({
      filter: {
        type: "string",
        enum: ["all", "weak", "reused", "duplicate", "fido", "favorite"],
        description: "Status filter mode.",
      },
      query: str("Optional search text for item name or hostname."),
      type: {
        type: "string",
        enum: ["all", "login", "note", "card", "identity", "app"],
        description: "Optional item type filter.",
      },
    }),
    effect: "read",
  },
  {
    name: "set_theme",
    description: "Change the Web UI color theme.",
    parameters: obj(
      {
        theme: { type: "string", enum: ["auto", "light", "dark"], description: "Theme mode." },
      },
      ["theme"],
    ),
    effect: "read",
  },
  {
    name: "set_export_format",
    description: "Select the target export format in the header.",
    parameters: obj(
      {
        format: {
          type: "string",
          enum: VAULT_FORMATS.map((f) => f.id),
          description: "Target format ID.",
        },
      },
      ["format"],
    ),
    effect: "read",
  },
  {
    name: "list_supported_formats",
    description: "List all supported vault import/export formats.",
    parameters: obj({}),
    effect: "read",
  },
  {
    name: "generate_password",
    description: "Generate a strong random password locally.",
    parameters: obj({
      length: int("Password length (12 to 128, default 20)."),
    }),
    effect: "read",
  },
  {
    name: "get_vault_summary",
    description: "Get the loaded vault health score, issue counts, and item type breakdown.",
    parameters: obj({}),
    effect: "read",
  },
  {
    name: "search_items",
    description:
      "Search loaded vault items by name or hostname (omits passwords, usernames, TOTP, FIDO, and notes).",
    parameters: obj({
      query: str("Optional case-insensitive filter on item name or hostname."),
      limit: int("Max rows to return (default 25, max 100)."),
    }),
    effect: "read",
  },
  {
    name: "list_lint_findings",
    description: "List lint findings in the loaded vault.",
    parameters: obj({
      limit: int("Max findings to return (default 25, max 100)."),
    }),
    effect: "read",
  },
  {
    name: "list_duplicates",
    description: "List duplicate item groups in the loaded vault.",
    parameters: obj({
      limit: int("Max groups to return (default 25, max 100)."),
    }),
    effect: "read",
  },
  {
    name: "list_weak_passwords",
    description: "List items with weak passwords (names and reasons only, never passwords).",
    parameters: obj({
      limit: int("Max items to return (default 25, max 100)."),
    }),
    effect: "read",
  },
  {
    name: "list_reused_passwords",
    description:
      "List groups of items sharing a password (names and counts only, never passwords).",
    parameters: obj({
      limit: int("Max groups to return (default 25, max 100)."),
    }),
    effect: "read",
  },
  {
    name: "list_invalid_uris",
    description: "List items with malformed or invalid login URIs.",
    parameters: obj({
      limit: int("Max items to return (default 25, max 100)."),
    }),
    effect: "read",
  },
  {
    name: "batch_edit_preview",
    description: "Preview a regex batch edit on item names or URIs without modifying the vault.",
    parameters: obj(
      {
        field: { type: "string", enum: ["name", "uri"] },
        pattern: str("JavaScript regular expression pattern."),
        replacement: str("Replacement string."),
      },
      ["field", "pattern", "replacement"],
    ),
    effect: "read",
  },
  {
    name: "undo",
    description: "Undo the most recent vault edit.",
    parameters: obj({}),
    effect: "write",
  },
  {
    name: "redo",
    description: "Redo the previously undone vault edit.",
    parameters: obj({}),
    effect: "write",
  },
  {
    name: "open_coverage",
    description: "Open the Format Coverage comparison panel.",
    parameters: obj({}),
    effect: "read",
  },
  {
    name: "open_changelog",
    description: "Open the What's New changelog dialog.",
    parameters: obj({}),
    effect: "read",
  },
  {
    name: "open_edit_item",
    description:
      "Open the Edit Item dialog for a specific zero-based item index so the user can inspect or edit it safely in the UI.",
    parameters: obj({ index: int("Zero-based item index.") }, ["index"]),
    effect: "read",
  },
  {
    name: "suggest_domain_mappings",
    description: "Suggest subdomain-to-root domain mappings for the loaded vault.",
    parameters: obj({}),
    effect: "read",
  },
  {
    name: "apply_domain_mappings",
    description: "Add and apply host-to-host domain mappings to the loaded vault's login URIs.",
    parameters: obj(
      {
        mappings: {
          type: "object",
          description: "Object mapping source hostnames to target hostnames.",
        },
      },
      ["mappings"],
    ),
    effect: "write",
  },
  {
    name: "merge_duplicate_group",
    description: "Merge a specific duplicate item group by its group name.",
    parameters: obj({ name: str("Exact name of the duplicate group to merge.") }, ["name"]),
    effect: "write",
  },
  {
    name: "update_item",
    description:
      "Update an item's display name and/or login URIs by zero-based index (preserves existing credentials).",
    parameters: obj(
      {
        index: int("Zero-based item index."),
        name: str("Optional new display name."),
        urisText: str("Optional newline-separated login URLs."),
      },
      ["index"],
    ),
    effect: "write",
  },
  {
    name: "load_sample_vault",
    description: "Load the built-in sample vault into the Web UI.",
    parameters: obj({}),
    effect: "write",
  },
  {
    name: "apply_lint_fixes",
    description: "Apply automatic lint fixes to the loaded vault.",
    parameters: obj({
      unsafe: bool("Also apply potentially lossy fixes (default false)."),
    }),
    effect: "write",
  },
  {
    name: "merge_all_duplicates",
    description: "Merge all detected duplicate item groups in the loaded vault.",
    parameters: obj({}),
    effect: "write",
  },
  {
    name: "normalize_items",
    description: "Normalize all vault item names and URIs.",
    parameters: obj({}),
    effect: "write",
  },
  {
    name: "batch_edit_apply",
    description: "Apply a regex batch edit to item names or URIs.",
    parameters: obj(
      {
        field: { type: "string", enum: ["name", "uri"] },
        pattern: str("JavaScript regular expression pattern."),
        replacement: str("Replacement string."),
      },
      ["field", "pattern", "replacement"],
    ),
    effect: "write",
  },
  {
    name: "regenerate_weak_passwords",
    description: "Replace all weak passwords in the vault with newly generated strong passwords.",
    parameters: obj({}),
    effect: "write",
  },
  {
    name: "create_item",
    description: "Create a new login item in the vault (without setting a password from chat).",
    parameters: obj(
      {
        name: str("Display name for the new item."),
        urisText: str("Optional newline-separated login URLs."),
      },
      ["name"],
    ),
    effect: "write",
  },
  {
    name: "delete_item",
    description: "Delete a vault item by its zero-based index.",
    parameters: obj(
      {
        index: int("Zero-based index of the item to delete."),
      },
      ["index"],
    ),
    effect: "write",
  },
  {
    name: "export_vault",
    description: "Download the current vault in the selected or specified export format.",
    parameters: obj({
      format: {
        type: "string",
        enum: VAULT_FORMATS.map((f) => f.id),
        description: "Optional export format ID override.",
      },
    }),
    effect: "write",
  },
  {
    name: "export_report",
    description: "Download the vault audit report as JSON or Markdown.",
    parameters: obj({
      format: { type: "string", enum: ["json", "markdown"], description: "Report format." },
    }),
    effect: "write",
  },
  {
    name: "check_hibp",
    description:
      "Run the opt-in HIBP k-anonymity password breach check (sends only 5-char SHA-1 prefixes).",
    parameters: obj({}),
    effect: "write",
  },
]);

let nextEntryId = 0;
const makeId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${(nextEntryId++).toString(36)}`;

function normalizePrefs(raw: unknown): VaultAssistantPrefs {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<VaultAssistantPrefs>;
  const validProviders: AiProviderId[] = [
    "ollama",
    "openai",
    "anthropic",
    "openrouter",
    "grok",
    "gemini",
  ];
  return {
    provider: validProviders.includes(value.provider as AiProviderId)
      ? (value.provider as AiProviderId)
      : "ollama",
    model: typeof value.model === "string" ? value.model.trim() : "",
    baseUrl: typeof value.baseUrl === "string" ? value.baseUrl.trim() : "",
    showFab: typeof value.showFab === "boolean" ? value.showFab : true,
    fabDock: normalizeAssistantFabDock(value.fabDock),
  };
}

function describeConfirmAction(call: AssistantToolCall): string {
  const args = call.arguments;
  switch (call.name) {
    case "load_sample_vault":
      return "Load the built-in sample vault into the workspace?";
    case "apply_lint_fixes":
      return args["unsafe"]
        ? "Apply all lint fixes (including unsafe fixes) to the loaded vault?"
        : "Apply safe lint fixes to the loaded vault?";
    case "merge_all_duplicates":
      return "Merge all detected duplicate item groups?";
    case "merge_duplicate_group":
      return `Merge duplicate group "${String(args["name"])}"?`;
    case "apply_domain_mappings":
      return "Add and apply the suggested domain mappings to login URIs?";
    case "update_item":
      return `Update item at index ${String(args["index"])}?`;
    case "normalize_items":
      return "Normalize all item names and URIs in the loaded vault?";
    case "batch_edit_apply":
      return `Apply regex batch edit on "${String(args["field"])}" (/${String(args["pattern"])}/ -> "${String(args["replacement"])}")?`;
    case "regenerate_weak_passwords":
      return "Regenerate strong passwords for all weak-password items?";
    case "create_item":
      return `Create new vault item "${String(args["name"])}"?`;
    case "delete_item":
      return `Delete vault item at index ${String(args["index"])}?`;
    case "export_vault":
      return args["format"]
        ? `Download exported vault as ${String(args["format"])}?`
        : "Download exported vault?";
    case "export_report":
      return `Download ${args["format"] === "markdown" ? "Markdown" : "JSON"} audit report?`;
    case "undo":
      return "Undo the most recent vault edit?";
    case "redo":
      return "Redo the previously undone vault edit?";
    case "check_hibp":
      return "Run opt-in HIBP k-anonymity breach check (sends 5-char SHA-1 prefixes only)?";
    default:
      return `Run "${call.name}"?`;
  }
}

@Injectable({ providedIn: "root" })
export class VaultAssistantService {
  private readonly store = inject(VaultStoreService);
  private readonly theme = inject(ThemeService);
  private readonly storage = inject(BROWSER_STORAGE);

  private httpClient: IHttpClient = new FetchHttpClient();
  private controller: VaultWebController | null = null;
  private abortController: AbortController | null = null;
  private pendingConfirm: { callId: string; resolve: (approved: boolean) => void } | null = null;
  private history: AssistantMessage[] = [];

  readonly open = signal(false);
  readonly busy = signal(false);
  readonly thinking = signal(false);
  readonly error = signal<string | null>(null);
  readonly entries = signal<AssistantChatEntry[]>([]);
  readonly followUps = signal<string[]>([]);
  /** In-memory only: API keys are never persisted to storage. */
  readonly apiKey = signal("");
  readonly prefs = signal<VaultAssistantPrefs>(this.loadStoredPrefs());

  readonly hasConversation = computed(() => this.entries().length > 0);
  readonly wireFormat = computed(() => assistantWireFormatFor(this.prefs().provider));

  registerController(controller: VaultWebController): void {
    this.controller = controller;
  }

  setHttpClientForTesting(http: IHttpClient): void {
    this.httpClient = http;
  }

  toggle(): void {
    this.open.update((v) => !v);
  }

  updatePrefs(patch: Partial<VaultAssistantPrefs>): void {
    const next = normalizePrefs({ ...this.prefs(), ...patch });
    this.prefs.set(next);
    this.storage.setItem(ASSISTANT_PREFS_KEY, JSON.stringify(next));
  }

  clear(): void {
    this.stop();
    this.history = [];
    this.entries.set([]);
    this.followUps.set([]);
    this.error.set(null);
  }

  stop(): void {
    if (this.pendingConfirm) {
      this.pendingConfirm.resolve(false);
      this.pendingConfirm = null;
    }
    this.abortController?.abort();
    this.abortController = null;
    this.busy.set(false);
    this.thinking.set(false);
  }

  resolveConfirm(callId: string, approved: boolean): void {
    if (!this.pendingConfirm || this.pendingConfirm.callId !== callId) return;
    const pending = this.pendingConfirm;
    this.pendingConfirm = null;
    this.entries.update((list) =>
      list.map((entry) =>
        entry.kind === "confirm" && entry.callId === callId
          ? { ...entry, status: approved ? "approved" : "declined" }
          : entry,
      ),
    );
    pending.resolve(approved);
  }

  async send(rawText: string): Promise<void> {
    const text = rawText.trim();
    if (!text || this.busy()) return;

    this.error.set(null);
    this.followUps.set([]);
    this.entries.update((list) => [...list, { id: makeId("u"), kind: "user", text }]);
    this.history = [...this.history, { role: "user", content: text }];

    const ac = new AbortController();
    this.abortController = ac;
    this.busy.set(true);

    try {
      const config: AiProviderConfig = {
        provider: this.prefs().provider,
        apiKey: this.apiKey() || undefined,
        model: this.prefs().model || undefined,
        baseUrl: this.prefs().baseUrl || undefined,
      };
      const vault = this.store.vaultData();
      const system = buildVaultAssistantSystemPrompt({
        hasVault: vault !== null,
        itemCount: vault?.items.length,
        formatName: this.store.sourceFormatName(),
        activeTab: this.controller?.activeTab(),
        theme: this.theme.theme(),
      });

      const added = await runAssistantTurn(this.history, {
        tools: VAULTLINT_CHAT_TOOLS,
        signal: ac.signal,
        complete: (messages, signal) =>
          completeAssistantChat(
            this.httpClient,
            config,
            {
              system,
              messages,
              tools: VAULTLINT_CHAT_TOOLS,
            },
            signal,
          ),
        runTool: (call) => this.executeTool(call),
        // The model needs more than the default five rows to answer questions about a table.
        summarizeTable: (table) => summarizeAssistantTableForModel(table, 20),
        confirm: (call, spec) => this.askConfirmation(call, spec),
        onEvent: (event) => {
          if (event.type === "thinking") {
            this.thinking.set(true);
          } else if (event.type === "message") {
            // Tool results are messages too; they are for the model, not the chat.
            if (event.message.role !== "assistant") return;
            this.thinking.set(false);
            if (event.message.content.trim()) {
              this.entries.update((list) => [
                ...list,
                {
                  id: makeId("a"),
                  kind: "assistant",
                  text: event.message.content,
                  html: renderAssistantMarkdown(event.message.content),
                },
              ]);
            }
          } else if (event.type === "tool-start") {
            this.thinking.set(false);
            this.entries.update((list) => [
              ...list,
              {
                id: makeId("t"),
                kind: "tool",
                callId: event.call.id,
                label: TOOL_LABELS[event.call.name] ?? event.call.name,
                status: "running",
              },
            ]);
          } else if (event.type === "table") {
            this.entries.update((list) => [
              ...list,
              { id: makeId("tbl"), kind: "table", table: event.table },
            ]);
          } else if (event.type === "tool-end") {
            const { stats } = event.result as AssistantToolResult;
            if (event.result.ok && stats) {
              this.entries.update((list) => [...list, { id: makeId("st"), kind: "stats", stats }]);
            }
            const nextStatus = event.declined ? "declined" : event.result.ok ? "done" : "error";
            this.entries.update((list) =>
              list.map((entry) =>
                entry.kind === "tool" && entry.callId === event.call.id
                  ? {
                      ...entry,
                      status: nextStatus,
                      detail: event.result.ok ? undefined : event.result.error,
                    }
                  : entry,
              ),
            );
          }
        },
      });

      this.history = [...this.history, ...added];
      this.followUps.set(
        buildVaultAssistantFollowUps(this.history, this.store.vaultData() !== null),
      );
    } catch (err) {
      if ((err as { name?: string })?.name !== "AssistantAbortedError") {
        let message = err instanceof Error ? err.message : "Assistant request failed.";
        if (this.prefs().provider === "ollama" && /fetch|network|connect/i.test(message)) {
          message = `${message} Make sure Ollama is running locally (e.g. "ollama serve") or switch providers in Settings.`;
        }
        this.error.set(message);
        this.entries.update((list) => [
          ...list,
          { id: makeId("err"), kind: "error", text: message },
        ]);
      }
    } finally {
      if (this.abortController === ac) {
        this.thinking.set(false);
        this.busy.set(false);
        this.abortController = null;
      }
    }
  }

  private askConfirmation(call: AssistantToolCall, spec: AssistantToolSpec): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      this.pendingConfirm = { callId: call.id, resolve };
      this.entries.update((list) => [
        ...list,
        {
          id: makeId("c"),
          kind: "confirm",
          callId: call.id,
          text: describeConfirmAction(call),
          effect: spec.effect,
          status: "pending",
        },
      ]);
    });
  }

  private requireVault() {
    const vault = this.store.vaultData();
    if (!vault) {
      throw new Error(
        "No vault is loaded yet. Upload a vault export or load the sample vault first.",
      );
    }
    return vault;
  }

  private async executeTool(call: AssistantToolCall): Promise<AssistantToolResult> {
    const args = call.arguments;
    const limitArg = (fallback = 25) => {
      const n = Number(args["limit"]);
      return Number.isFinite(n) && n >= 1 ? Math.min(100, Math.floor(n)) : fallback;
    };

    switch (call.name) {
      case "get_app_state": {
        const vault = this.store.vaultData();
        return {
          ok: true,
          content: {
            hasVault: vault !== null,
            itemCount: vault?.items.length ?? 0,
            sourceFormat: this.store.sourceFormatName(),
            exportFormat: this.store.exportFormat(),
            activeTab: this.controller?.activeTab() ?? "explorer",
            theme: this.theme.theme(),
            canUndo: this.store.canUndo(),
            canRedo: this.store.canRedo(),
          },
        };
      }
      case "navigate_tab": {
        const tab = String(args["tab"]) as VaultTabId;
        if (!VALID_TABS.includes(tab)) {
          return { ok: false, error: `Unknown tab "${tab}".` };
        }
        if (!this.store.vaultData()) {
          return { ok: false, error: "Load a vault before navigating workspace tabs." };
        }
        this.controller?.navigateTab(tab);
        return { ok: true, content: { navigatedTo: tab } };
      }
      case "set_explorer_filter": {
        this.requireVault();
        const filter = (
          typeof args["filter"] === "string" ? args["filter"] : "all"
        ) as ExplorerFilterMode;
        const query = typeof args["query"] === "string" ? args["query"] : undefined;
        const type = (typeof args["type"] === "string" ? args["type"] : undefined) as
          | ExplorerTypeFilter
          | undefined;
        this.controller?.setExplorerFilter(filter, query, type);
        this.controller?.navigateTab("explorer");
        return { ok: true, content: { filter, query: query ?? "", type: type ?? "all" } };
      }
      case "set_theme": {
        const mode = String(args["theme"]) as ThemeMode;
        if (mode !== "auto" && mode !== "light" && mode !== "dark") {
          return { ok: false, error: `Invalid theme "${mode}".` };
        }
        this.theme.setTheme(mode);
        return { ok: true, content: { theme: mode } };
      }
      case "set_export_format": {
        const format = String(args["format"]) as VaultFormatId;
        if (!VAULT_FORMATS.some((f) => f.id === format)) {
          return { ok: false, error: `Unknown export format "${format}".` };
        }
        this.store.exportFormat.set(format);
        return { ok: true, content: { exportFormat: format } };
      }
      case "list_supported_formats":
        return {
          ok: true,
          content: VAULT_FORMATS.map((f) => ({ id: f.id, name: f.name, extensions: f.extensions })),
        };
      case "generate_password": {
        const rawLen = Number(args["length"]);
        const length = Number.isFinite(rawLen)
          ? Math.min(128, Math.max(12, Math.floor(rawLen)))
          : 20;
        return {
          ok: true,
          content: { password: this.store.generateStrongPassword(length), length },
        };
      }
      case "get_vault_summary": {
        const vault = this.requireVault();
        const healthScore = this.store.passwordHealthScore();
        const weakPasswords = this.store.weakItems().length;
        const reusedPasswordGroups = this.store.reusedGroups().length;
        const duplicateGroups = this.store.duplicateGroups().length;
        const invalidUris = this.store.invalidUriItems().length;
        const lintFindings = this.store.lintResult()?.counts ?? null;
        return {
          ok: true,
          stats: {
            title: "Vault Health Overview",
            tiles: [
              {
                label: "Health",
                value: `${healthScore}%`,
                tone: healthScore >= 80 ? "success" : healthScore >= 50 ? "warning" : "danger",
              },
              { label: "Items", value: String(vault.items.length) },
              {
                label: "Weak",
                value: String(weakPasswords),
                tone: weakPasswords > 0 ? "danger" : "success",
              },
              {
                label: "Reused",
                value: String(reusedPasswordGroups),
                tone: reusedPasswordGroups > 0 ? "warning" : "success",
              },
              {
                label: "Duplicates",
                value: String(duplicateGroups),
                tone: duplicateGroups > 0 ? "warning" : "success",
              },
              {
                label: "Bad URIs",
                value: String(invalidUris),
                tone: invalidUris > 0 ? "warning" : "success",
              },
            ],
          },
          content: {
            healthScore,
            totalItems: vault.items.length,
            weakPasswords,
            reusedPasswordGroups,
            duplicateGroups,
            invalidUris,
            lintFindings,
            breakdown: computeVaultBreakdown(vault),
          },
        };
      }
      case "search_items": {
        const vault = this.requireVault();
        const query = typeof args["query"] === "string" ? args["query"].trim().toLowerCase() : "";
        const limit = limitArg(25);
        const folders = new Map((vault.folders ?? []).map((f) => [f.id, f.name]));
        const matches = vault.items
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => {
            if (!query) return true;
            const hay = [item.name, ...(item.login?.uris ?? []).map(getUriString)]
              .join(" ")
              .toLowerCase();
            return hay.includes(query);
          });
        const sliced = matches.slice(0, limit);
        const table: AssistantTable = {
          title: query ? `Items matching "${query}"` : "Vault items",
          columns: ["Index", "Name", "Type", "Folder", "Host"],
          rows: sliced.map(({ item, index }) => [
            index,
            item.name || "(unnamed)",
            inferItemType(item),
            (item.folderId ? folders.get(item.folderId) : "") ?? "",
            item.login?.uris?.[0] ? getSafeUriDisplayLabel(getUriString(item.login.uris[0])) : "",
          ]),
        };
        return {
          ok: true,
          table,
          content: { totalMatches: matches.length, shown: sliced.length },
        };
      }
      case "list_lint_findings": {
        this.requireVault();
        const findings = this.store.lintResult()?.findings ?? [];
        const limit = limitArg(25);
        return {
          ok: true,
          content: {
            total: findings.length,
            findings: findings.slice(0, limit).map((f) => ({
              ruleId: f.ruleId,
              severity: f.severity,
              category: f.category,
              itemIndex: f.itemIndex,
              itemName: f.itemName,
            })),
          },
        };
      }
      case "list_duplicates": {
        this.requireVault();
        const groups = this.store.duplicateGroups();
        const limit = limitArg(25);
        return {
          ok: true,
          content: {
            totalGroups: groups.length,
            groups: groups.slice(0, limit).map((g) => ({
              name: g.name,
              count: g.items.length,
              indices: g.items.map((entry) => entry.index),
            })),
          },
        };
      }
      case "list_weak_passwords": {
        this.requireVault();
        const weak = this.store.weakItems();
        const limit = limitArg(25);
        return {
          ok: true,
          content: {
            total: weak.length,
            items: weak.slice(0, limit).map((w) => ({
              index: w.index,
              name: w.item.name || "(unnamed)",
              reasons: w.reasons,
            })),
          },
        };
      }
      case "list_reused_passwords": {
        this.requireVault();
        const groups = this.store.reusedGroups();
        const limit = limitArg(25);
        return {
          ok: true,
          content: {
            totalGroups: groups.length,
            groups: groups.slice(0, limit).map((g) => ({
              count: g.items.length,
              items: g.items.map((entry) => ({
                index: entry.index,
                name: entry.item.name || "(unnamed)",
              })),
            })),
          },
        };
      }
      case "list_invalid_uris": {
        this.requireVault();
        const invalid = this.store.invalidUriItems();
        const limit = limitArg(25);
        return {
          ok: true,
          content: {
            total: invalid.length,
            items: invalid.slice(0, limit).map((entry) => ({
              index: entry.index,
              name: entry.item.name || "(unnamed)",
              count: entry.invalidUris.length,
            })),
          },
        };
      }
      case "batch_edit_preview": {
        this.requireVault();
        const field = String(args["field"]);
        if (field !== "name" && field !== "uri") {
          return { ok: false, error: 'Batch edit preview only supports "name" or "uri".' };
        }
        const pattern = typeof args["pattern"] === "string" ? args["pattern"] : "";
        if (!pattern) {
          return { ok: false, error: '"pattern" must be a non-empty regular expression.' };
        }
        try {
          new RegExp(pattern, "g");
        } catch (err) {
          return {
            ok: false,
            error: `Invalid regex: ${err instanceof Error ? err.message : "syntax error"}`,
          };
        }
        const replacement = typeof args["replacement"] === "string" ? args["replacement"] : "";
        const matches = this.store.previewBatchEdit(field, pattern, replacement);
        return {
          ok: true,
          content: {
            matchCount: matches.length,
            preview: matches.slice(0, 20).map((m) => ({
              label: m.label,
              before: field === "uri" ? getSafeUriDisplayLabel(m.before) : m.before,
              after: field === "uri" ? getSafeUriDisplayLabel(m.after) : m.after,
            })),
          },
        };
      }
      case "undo":
        this.requireVault();
        if (!this.store.canUndo()) {
          return { ok: false, error: "Nothing to undo." };
        }
        this.store.undo();
        return {
          ok: true,
          content: { canUndo: this.store.canUndo(), canRedo: this.store.canRedo() },
        };
      case "redo":
        this.requireVault();
        if (!this.store.canRedo()) {
          return { ok: false, error: "Nothing to redo." };
        }
        this.store.redo();
        return {
          ok: true,
          content: { canUndo: this.store.canUndo(), canRedo: this.store.canRedo() },
        };
      case "open_coverage":
        this.controller?.openCoverage();
        return { ok: true, content: { opened: "coverage" } };
      case "open_changelog":
        this.controller?.openChangelog();
        return { ok: true, content: { opened: "changelog" } };
      case "open_edit_item": {
        const vault = this.requireVault();
        const index = Number(args["index"]);
        if (!Number.isInteger(index) || index < 0 || index >= vault.items.length) {
          return { ok: false, error: `Invalid item index ${String(args["index"])}.` };
        }
        this.controller?.openEditItem?.(index);
        return { ok: true, content: { openedEditDialogFor: index } };
      }
      case "suggest_domain_mappings": {
        const vault = this.requireVault();
        const suggestions = suggestSubdomainMappings(vault, this.store.domainMappings());
        return { ok: true, content: { count: Object.keys(suggestions).length, suggestions } };
      }
      case "apply_domain_mappings": {
        this.requireVault();
        const raw = args["mappings"];
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
          return { ok: false, error: '"mappings" must be an object.' };
        }
        let added = 0;
        for (const [fromHost, toHost] of Object.entries(raw)) {
          if (typeof toHost === "string" && toHost.trim()) {
            this.store.addDomainMapping(fromHost, toHost.trim());
            added++;
          }
        }
        if (added === 0) {
          return {
            ok: false,
            error: "Provide at least one non-empty source -> target host mapping.",
          };
        }
        this.store.applyDomainMappings();
        return { ok: true, content: { appliedMappings: added } };
      }
      case "merge_duplicate_group": {
        this.requireVault();
        const name = String(args["name"] ?? "")
          .trim()
          .toLowerCase();
        const group = this.store
          .duplicateGroups()
          .find((g) => g.name.trim().toLowerCase() === name);
        if (!group) {
          return {
            ok: false,
            error: `No duplicate group found matching "${String(args["name"])}".`,
          };
        }
        if (group.conflicts.hasConflictingSecondFactors) {
          return {
            ok: false,
            error:
              "These entries have conflicting two-factor credentials and must be kept separate.",
          };
        }
        this.store.mergeGroup(group);
        return {
          ok: true,
          content: {
            merged: group.name,
            remainingDuplicateGroups: this.store.duplicateGroups().length,
          },
        };
      }
      case "update_item": {
        const vault = this.requireVault();
        const index = Number(args["index"]);
        const existing = Number.isInteger(index) ? vault.items[index] : undefined;
        if (!existing) {
          return { ok: false, error: `Invalid item index ${String(args["index"])}.` };
        }
        const nextName =
          typeof args["name"] === "string" && args["name"].trim()
            ? args["name"].trim()
            : existing.name || "(unnamed)";
        const nextUris =
          typeof args["urisText"] === "string"
            ? args["urisText"]
            : (existing.login?.uris ?? []).map(getUriString).join("\n");
        this.store.updateItem(index, {
          name: nextName,
          folderId: existing.folderId ?? null,
          username: existing.login?.username ?? "",
          password: existing.login?.password ?? "",
          urisText: nextUris,
          notes: existing.notes ?? "",
        });
        return { ok: true, content: { updatedIndex: index, name: nextName } };
      }
      case "load_sample_vault":
        await this.store.loadSampleVault();
        return { ok: true, content: { itemCount: this.store.vaultData()?.items.length ?? 0 } };
      case "apply_lint_fixes": {
        this.requireVault();
        const unsafe = Boolean(args["unsafe"]);
        this.store.runLintAutofix(unsafe);
        return { ok: true, content: { applied: true, unsafe } };
      }
      case "merge_all_duplicates":
        this.requireVault();
        this.store.mergeAllDuplicates();
        return {
          ok: true,
          content: { remainingDuplicateGroups: this.store.duplicateGroups().length },
        };
      case "normalize_items":
        this.requireVault();
        this.store.normalizeAll();
        return { ok: true, content: { normalized: true } };
      case "batch_edit_apply": {
        this.requireVault();
        const field = String(args["field"]);
        if (field !== "name" && field !== "uri") {
          return { ok: false, error: 'Batch edit only supports "name" or "uri".' };
        }
        const pattern = typeof args["pattern"] === "string" ? args["pattern"] : "";
        if (!pattern) {
          return { ok: false, error: '"pattern" must be a non-empty regular expression.' };
        }
        try {
          new RegExp(pattern, "g");
        } catch (err) {
          return {
            ok: false,
            error: `Invalid regex: ${err instanceof Error ? err.message : "syntax error"}`,
          };
        }
        const replacement = typeof args["replacement"] === "string" ? args["replacement"] : "";
        const changedCount = this.store.applyBatchEdit(field, pattern, replacement);
        if (changedCount === 0) {
          return { ok: false, error: "Batch edit matched no items; nothing changed." };
        }
        return { ok: true, content: { applied: true, field, changedCount } };
      }
      case "regenerate_weak_passwords":
        this.requireVault();
        this.store.regenerateAllWeak();
        return { ok: true, content: { remainingWeak: this.store.weakItems().length } };
      case "create_item": {
        this.requireVault();
        const name = String(args["name"] ?? "").trim();
        if (!name) return { ok: false, error: '"name" is required.' };
        this.store.createItem({
          name,
          folderId: null,
          username: "",
          password: "",
          urisText: typeof args["urisText"] === "string" ? args["urisText"] : "",
          notes: "",
        });
        return { ok: true, content: { created: name } };
      }
      case "delete_item": {
        const vault = this.requireVault();
        const index = Number(args["index"]);
        if (!Number.isInteger(index) || index < 0 || index >= vault.items.length) {
          return { ok: false, error: `Invalid item index ${String(args["index"])}.` };
        }
        const name = vault.items[index]?.name || "(unnamed)";
        this.store.deleteItem(index);
        return { ok: true, content: { deletedIndex: index, name } };
      }
      case "export_vault": {
        this.requireVault();
        const rawFormat = args["format"];
        const format = typeof rawFormat === "string" ? (rawFormat as VaultFormatId) : undefined;
        if (format !== undefined && !VAULT_FORMATS.some((f) => f.id === format)) {
          return { ok: false, error: `Unknown export format "${String(rawFormat)}".` };
        }
        await this.store.exportVault(format);
        return { ok: true, content: { exported: format ?? this.store.exportFormat() } };
      }
      case "export_report":
        this.requireVault();
        if (args["format"] === "markdown") {
          this.store.exportMarkdownReport();
        } else {
          this.store.exportAuditReport();
        }
        return {
          ok: true,
          content: { exportedReport: args["format"] === "markdown" ? "markdown" : "json" },
        };
      case "check_hibp":
        this.requireVault();
        await this.store.checkCompromisedHibp();
        return { ok: true, content: { breachedCount: this.store.compromisedIds().size } };
      default:
        return { ok: false, error: `Unknown tool "${call.name}".` };
    }
  }

  private loadStoredPrefs(): VaultAssistantPrefs {
    try {
      const raw = this.storage.getItem(ASSISTANT_PREFS_KEY);
      if (!raw) return DEFAULT_PREFS;
      return normalizePrefs(JSON.parse(raw));
    } catch {
      return DEFAULT_PREFS;
    }
  }
}

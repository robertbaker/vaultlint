import { TestBed } from "@angular/core/testing";
import type { HttpRequest, HttpResponse, IHttpClient } from "@vaultlint/ai";
import { describe, expect, it, vi } from "vitest";

import { BROWSER_STORAGE } from "./storage.token";
import { ThemeService } from "./theme.service";
import { VaultAssistantService } from "./vault-assistant.service";
import { VaultStoreService } from "./vault-store.service";
import type { ExplorerFilterMode, ExplorerTypeFilter, VaultTabId } from "./vault.models";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe("VaultAssistantService", () => {
  function setup() {
    const storage = createMemoryStorage();
    TestBed.configureTestingModule({
      providers: [{ provide: BROWSER_STORAGE, useValue: storage }],
    });
    const assistant = TestBed.inject(VaultAssistantService);
    const store = TestBed.inject(VaultStoreService);
    const theme = TestBed.inject(ThemeService);
    return { assistant, store, theme, storage };
  }

  it("never persists API keys to storage when updating prefs", () => {
    const { assistant, storage } = setup();
    assistant.apiKey.set("sk-secret-key");
    assistant.updatePrefs({ provider: "openai", model: "gpt-6-luna" });

    const saved = storage.getItem("vaultlint-assistant-prefs") ?? "";
    expect(saved).toContain("openai");
    expect(saved).not.toContain("sk-secret-key");
  });

  it("controls the webapp and reads sanitized vault data via tool calls", async () => {
    const { assistant, store, theme } = setup();
    await store.loadVaultObject(
      {
        items: [
          {
            id: "1",
            type: 1,
            name: "GitHub",
            login: {
              username: "alice@example.com",
              password: "SuperSecretPassword123!",
              uris: [{ uri: "https://github.com/login?token=secret" }],
            },
          },
        ],
      },
      "test.json",
    );

    let activeTab: VaultTabId = "explorer";
    const setFilterSpy =
      vi.fn<(filter: ExplorerFilterMode, query?: string, type?: ExplorerTypeFilter) => void>();
    assistant.registerController({
      activeTab: () => activeTab,
      navigateTab: (tab) => {
        activeTab = tab;
      },
      setExplorerFilter: setFilterSpy,
      openCoverage: vi.fn<() => void>(),
      openChangelog: vi.fn<() => void>(),
    });

    let turn = 0;
    const seenToolResults: string[] = [];
    const mockHttp: IHttpClient = {
      request: async <T = unknown>(req: { body?: unknown }) => {
        const body = req.body as { messages: Array<{ role: string; content: string }> };
        for (const m of body.messages) {
          if (m.role === "tool") seenToolResults.push(m.content);
        }
        turn++;
        if (turn === 1) {
          return {
            status: 200,
            data: {
              message: {
                content: "",
                tool_calls: [
                  { function: { name: "search_items", arguments: { query: "github" } } },
                  { function: { name: "navigate_tab", arguments: { tab: "lint" } } },
                  { function: { name: "set_theme", arguments: { theme: "dark" } } },
                ],
              },
            },
          } as HttpResponse<T>;
        }
        return {
          status: 200,
          data: {
            message: {
              content: "Switched to the Lint tab, enabled dark mode, and found GitHub.",
              tool_calls: [],
            },
          },
        } as HttpResponse<T>;
      },
    };

    assistant.setHttpClientForTesting(mockHttp);
    await assistant.send("Find GitHub, open lint, and switch to dark mode");

    expect(activeTab).toBe("lint");
    expect(theme.theme()).toBe("dark");
    expect(seenToolResults.join("\n")).not.toContain("SuperSecretPassword123!");
    expect(seenToolResults.join("\n")).not.toContain("alice@example.com");
    expect(assistant.entries().some((e) => e.kind === "table")).toBe(true);
    // Tool results go back to the model, never into the chat.
    expect(assistant.entries().filter((e) => e.kind === "assistant")).toHaveLength(1);
    expect(assistant.entries().at(-1)).toMatchObject({
      kind: "assistant",
      text: "Switched to the Lint tab, enabled dark mode, and found GitHub.",
    });
  });

  it("asks for confirmation before running write tools and respects decline", async () => {
    const { assistant, store } = setup();
    await store.loadSampleVault();

    let turn = 0;
    const mockHttp: IHttpClient = {
      request: async <T = unknown>() => {
        turn++;
        if (turn === 1) {
          return {
            status: 200,
            data: {
              message: {
                content: "",
                tool_calls: [{ function: { name: "normalize_items", arguments: {} } }],
              },
            },
          } as HttpResponse<T>;
        }
        return {
          status: 200,
          data: { message: { content: "Okay, I left the vault unchanged.", tool_calls: [] } },
        } as HttpResponse<T>;
      },
    };

    assistant.setHttpClientForTesting(mockHttp);
    const sendPromise = assistant.send("Normalize my items");

    await vi.waitFor(() => {
      const confirm = assistant.entries().find((e) => e.kind === "confirm");
      expect(confirm).toBeDefined();
    });

    const confirmEntry = assistant.entries().find((e) => e.kind === "confirm")!;
    if (confirmEntry.kind === "confirm") {
      assistant.resolveConfirm(confirmEntry.callId, false);
    }

    await sendPromise;
    expect(store.canUndo()).toBe(false);
    expect(assistant.entries().some((e) => e.kind === "tool" && e.status === "declined")).toBe(
      true,
    );
  });

  it("emits a KPI stats card for get_vault_summary and supports open_edit_item + update_item", async () => {
    const { assistant, store } = setup();
    await store.loadSampleVault();

    const openEditSpy = vi.fn<(index: number) => void>();
    assistant.registerController({
      activeTab: () => "explorer",
      navigateTab: vi.fn<(tab: VaultTabId) => void>(),
      setExplorerFilter:
        vi.fn<(filter: ExplorerFilterMode, query?: string, type?: ExplorerTypeFilter) => void>(),
      openCoverage: vi.fn<() => void>(),
      openChangelog: vi.fn<() => void>(),
      openEditItem: openEditSpy,
    });

    let turn = 0;
    const mockHttp: IHttpClient = {
      request: async <T = unknown>() => {
        turn++;
        if (turn === 1) {
          return {
            status: 200,
            data: {
              message: {
                content: "",
                tool_calls: [
                  { function: { name: "get_vault_summary", arguments: {} } },
                  { function: { name: "open_edit_item", arguments: { index: 0 } } },
                  {
                    function: {
                      name: "update_item",
                      arguments: { index: 0, name: "Renamed Item" },
                    },
                  },
                ],
              },
            },
          } as HttpResponse<T>;
        }
        return {
          status: 200,
          data: { message: { content: "Summary shown and item updated.", tool_calls: [] } },
        } as HttpResponse<T>;
      },
    };

    assistant.setHttpClientForTesting(mockHttp);
    const sendPromise = assistant.send("Summarize, open item 0, and rename it");

    await vi.waitFor(() => {
      expect(assistant.entries().some((e) => e.kind === "confirm" && e.status === "pending")).toBe(
        true,
      );
    });
    const confirmEntry = assistant.entries().find((e) => e.kind === "confirm")!;
    if (confirmEntry.kind === "confirm") {
      assistant.resolveConfirm(confirmEntry.callId, true);
    }

    await sendPromise;
    expect(assistant.entries().some((e) => e.kind === "stats")).toBe(true);
    expect(openEditSpy).toHaveBeenCalledWith(0);
    expect(store.vaultData()?.items[0]?.name).toBe("Renamed Item");
  });

  it("blocks batch_edit_preview on sensitive fields and reports errors on invalid/no-op batch_edit_apply", async () => {
    const store = TestBed.inject(VaultStoreService);
    const assistant = TestBed.inject(VaultAssistantService);
    await store.loadSampleVault();

    let turn = 0;
    const toolResults: string[] = [];
    const mockHttp: IHttpClient = {
      request: async <T = unknown>(req: HttpRequest) => {
        turn++;
        if (turn === 1) {
          return {
            status: 200,
            data: {
              message: {
                content: "",
                tool_calls: [
                  {
                    function: {
                      name: "batch_edit_preview",
                      arguments: { field: "notes", pattern: ".*", replacement: "x" },
                    },
                  },
                  {
                    function: {
                      name: "batch_edit_apply",
                      arguments: { field: "name", pattern: "[invalid", replacement: "x" },
                    },
                  },
                ],
              },
            },
          } as HttpResponse<T>;
        }
        const body = req.body as { messages?: Array<{ role: string; content: string }> };
        for (const m of body.messages ?? []) {
          if (m.role === "tool") toolResults.push(m.content);
        }
        return {
          status: 200,
          data: { message: { content: "Handled errors.", tool_calls: [] } },
        } as HttpResponse<T>;
      },
    };

    assistant.setHttpClientForTesting(mockHttp);
    const sendPromise = assistant.send("Test batch edit guards");

    await vi.waitFor(() => {
      expect(assistant.entries().some((e) => e.kind === "confirm" && e.status === "pending")).toBe(
        true,
      );
    });
    const confirmEntry = assistant.entries().find((e) => e.kind === "confirm")!;
    if (confirmEntry.kind === "confirm") {
      assistant.resolveConfirm(confirmEntry.callId, true);
    }

    await sendPromise;
    expect(toolResults[0]).toContain('only supports \\"name\\" or \\"uri\\"');
    expect(toolResults[1]).toContain("Invalid regex");
  });

  it("requires confirmation for undo and passes AbortSignal to HTTP requests", async () => {
    const store = TestBed.inject(VaultStoreService);
    const assistant = TestBed.inject(VaultAssistantService);
    await store.loadSampleVault();

    let capturedSignal: AbortSignal | undefined;
    const mockHttp: IHttpClient = {
      request: async <T = unknown>(req: HttpRequest) => {
        capturedSignal = req.signal;
        return {
          status: 200,
          data: {
            message: {
              content: "",
              tool_calls: [{ function: { name: "undo", arguments: {} } }],
            },
          },
        } as HttpResponse<T>;
      },
    };

    assistant.setHttpClientForTesting(mockHttp);
    const sendPromise = assistant.send("Undo last change");

    await vi.waitFor(() => {
      expect(assistant.entries().some((e) => e.kind === "confirm" && e.status === "pending")).toBe(
        true,
      );
    });
    expect(capturedSignal).toBeDefined();
    expect(capturedSignal?.aborted).toBe(false);

    assistant.stop();
    await sendPromise;
    expect(capturedSignal?.aborted).toBe(true);
    expect(assistant.busy()).toBe(false);
  });
});

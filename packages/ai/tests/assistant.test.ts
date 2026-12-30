import { describe, expect, it } from "bun:test";

import {
  assistantTableToCsv,
  assistantWireFormatFor,
  buildAssistantRequestBody,
  buildVaultAssistantFollowUps,
  buildVaultAssistantSystemPrompt,
  completeAssistantChat,
  parseAssistantResponse,
  renderAssistantMarkdown,
  runAssistantTurn,
  trimAssistantHistory,
  type AssistantMessage,
  type AssistantToolSpec,
  type IHttpClient,
} from "../src";

const SAMPLE_TOOLS: AssistantToolSpec[] = [
  {
    name: "get_summary",
    description: "Read summary",
    parameters: { type: "object", properties: {} },
    effect: "read",
  },
  {
    name: "apply_fix",
    description: "Mutate vault",
    parameters: { type: "object", properties: {} },
    effect: "write",
  },
];

describe("assistant wire formats", () => {
  it("maps providers to their wire format", () => {
    expect(assistantWireFormatFor("openai")).toBe("openai");
    expect(assistantWireFormatFor("gemini")).toBe("openai");
    expect(assistantWireFormatFor("openrouter")).toBe("openai");
    expect(assistantWireFormatFor("grok")).toBe("openai");
    expect(assistantWireFormatFor("anthropic")).toBe("anthropic");
    expect(assistantWireFormatFor("ollama")).toBe("ollama");
  });

  it("builds and parses OpenAI tool calls", () => {
    const body = buildAssistantRequestBody("openai", {
      model: "gpt-6-luna",
      system: "sys",
      messages: [{ role: "user", content: "check vault" }],
      tools: SAMPLE_TOOLS,
    });
    expect(body.tool_choice).toBe("auto");
    expect(body).not.toHaveProperty("max_tokens");
    expect(Array.isArray(body.tools)).toBe(true);

    const parsed = parseAssistantResponse("openai", {
      model: "gpt-6-luna",
      choices: [
        {
          message: {
            content: null,
            tool_calls: [
              {
                id: "call_1",
                function: { name: "get_summary", arguments: '{"limit":10}' },
              },
            ],
          },
        },
      ],
    });
    expect(parsed.text).toBe("");
    expect(parsed.toolCalls).toEqual([
      { id: "call_1", name: "get_summary", arguments: { limit: 10 } },
    ]);
  });

  it("builds and parses Anthropic tool_use blocks", () => {
    const body = buildAssistantRequestBody("anthropic", {
      model: "claude-haiku-5-5",
      system: "sys",
      messages: [
        { role: "user", content: "hi" },
        {
          role: "assistant",
          content: "",
          toolCalls: [{ id: "tu_1", name: "get_summary", arguments: {} }],
        },
        { role: "tool", toolCallId: "tu_1", toolName: "get_summary", content: '{"ok":true}' },
      ],
      tools: SAMPLE_TOOLS,
    });
    expect(Array.isArray(body.messages)).toBe(true);
    const parsed = parseAssistantResponse("anthropic", {
      content: [
        { type: "text", text: "Checking now." },
        { type: "tool_use", id: "tu_2", name: "get_summary", input: { view: "audit" } },
      ],
    });
    expect(parsed.text).toBe("Checking now.");
    expect(parsed.toolCalls).toEqual([
      { id: "tu_2", name: "get_summary", arguments: { view: "audit" } },
    ]);
  });

  it("builds and parses Ollama chat tool calls with large num_ctx", () => {
    const body = buildAssistantRequestBody("ollama", {
      model: "gemma4:e4b",
      system: "sys",
      messages: [{ role: "user", content: "hi" }],
      tools: SAMPLE_TOOLS,
    });
    expect((body.options as { num_ctx: number }).num_ctx).toBe(32768);
    const parsed = parseAssistantResponse("ollama", {
      message: {
        content: "",
        tool_calls: [{ function: { name: "get_summary", arguments: { a: 1 } } }],
      },
    });
    expect(parsed.toolCalls[0]?.name).toBe("get_summary");
    expect(parsed.toolCalls[0]?.arguments).toEqual({ a: 1 });
  });

  it("names the output cap field each OpenAI-compatible provider accepts", async () => {
    const bodies: Record<string, unknown>[] = [];
    const http: IHttpClient = {
      request: async <T>(req: { body?: unknown }) => {
        bodies.push(req.body as Record<string, unknown>);
        return { status: 200, data: {} as T };
      },
    };
    const input = { system: "sys", messages: [], tools: [] };
    await completeAssistantChat(http, { provider: "openai", apiKey: "k" }, input);
    await completeAssistantChat(http, { provider: "grok", apiKey: "k" }, input);
    expect(bodies[0]).toHaveProperty("max_completion_tokens", 4096);
    expect(bodies[0]).not.toHaveProperty("max_tokens");
    expect(bodies[1]).toHaveProperty("max_tokens", 4096);
  });

  it("rejects cloud providers when API key is missing", async () => {
    const mockHttp: IHttpClient = {
      request: async () => ({ status: 200, data: {} }),
    };
    await expect(
      completeAssistantChat(
        mockHttp,
        { provider: "openai" },
        { system: "sys", messages: [{ role: "user", content: "hi" }], tools: [] },
      ),
    ).rejects.toThrow("requires an API key");
  });
});

describe("runAssistantTurn", () => {
  it("runs read tools automatically and asks confirmation before write tools", async () => {
    const executed: string[] = [];
    const confirmed: string[] = [];
    let step = 0;

    const added = await runAssistantTurn([{ role: "user", content: "fix my vault" }], {
      tools: SAMPLE_TOOLS,
      complete: async () => {
        step++;
        if (step === 1) {
          return {
            text: "",
            toolCalls: [{ id: "c1", name: "get_summary", arguments: {} }],
          };
        }
        if (step === 2) {
          return {
            text: "",
            toolCalls: [{ id: "c2", name: "apply_fix", arguments: {} }],
          };
        }
        return { text: "All done.", toolCalls: [] };
      },
      runTool: async (call) => {
        executed.push(call.name);
        return { ok: true, content: { done: true } };
      },
      confirm: async (call) => {
        confirmed.push(call.name);
        return false;
      },
    });

    expect(executed).toEqual(["get_summary"]);
    expect(confirmed).toEqual(["apply_fix"]);
    expect(added.at(-1)?.content).toBe("All done.");
    const declinedToolMsg = added.find((m) => m.role === "tool" && m.toolCallId === "c2");
    expect(declinedToolMsg?.content).toContain("declined");
  });

  it("trims history on a user message boundary", () => {
    const messages: AssistantMessage[] = [
      { role: "user", content: "1" },
      { role: "assistant", content: "", toolCalls: [{ id: "a", name: "x", arguments: {} }] },
      { role: "tool", toolCallId: "a", toolName: "x", content: "{}" },
      { role: "user", content: "2" },
      { role: "assistant", content: "ok" },
    ];
    const trimmed = trimAssistantHistory(messages, 3);
    expect(trimmed[0]).toEqual({ role: "user", content: "2" });
  });

  it("keeps the whole current turn when its question falls outside the trim window", () => {
    const messages: AssistantMessage[] = [
      { role: "user", content: "1" },
      { role: "assistant", content: "", toolCalls: [{ id: "a", name: "x", arguments: {} }] },
      { role: "tool", toolCallId: "a", toolName: "x", content: "{}" },
      { role: "assistant", content: "step 2" },
    ];
    const trimmed = trimAssistantHistory(messages, 2);
    expect(trimmed).toEqual(messages);
  });
});

describe("markdown, CSV, prompt, and follow-ups", () => {
  it("escapes raw HTML in markdown and blocks javascript: links", () => {
    const html = renderAssistantMarkdown(
      "<script>alert(1)</script> **bold** [bad](javascript:alert(1)) [ok](https://example.com)",
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain('href="https://example.com"');
  });

  it("preserves asterisks in inline code and rejects URLs with embedded credentials", () => {
    const html = renderAssistantMarkdown(
      "Use `.*` or `**raw**` with [docs](https://example.com/?a=1&b=*2*) and [leak](https://user:pass@example.com)",
    );
    expect(html).toContain(">.*</code>");
    expect(html).toContain(">**raw**</code>");
    expect(html).toContain('href="https://example.com/?a=1&amp;b=*2*"');
    expect(html).not.toContain("user:pass@");
  });

  it("formats CSV and builds system prompt & follow-ups", () => {
    const csv = assistantTableToCsv({
      title: "T",
      columns: ["Name", "Count"],
      rows: [["GitHub, Inc", 2]],
    });
    expect(csv).toBe('Name,Count\r\n"GitHub, Inc",2');
    expect(assistantTableToCsv({ title: "T", columns: ["Name"], rows: [["=1+1"]] })).toBe(
      "Name\r\n'=1+1",
    );
    expect(buildVaultAssistantSystemPrompt({ hasVault: true, itemCount: 5 })).toContain("5 items");
    const followUps = buildVaultAssistantFollowUps(
      [
        { role: "user", content: "summarize" },
        {
          role: "assistant",
          content: "",
          toolCalls: [{ id: "1", name: "get_vault_summary", arguments: {} }],
        },
        { role: "tool", toolCallId: "1", toolName: "get_vault_summary", content: "{}" },
        { role: "assistant", content: "Here is your summary." },
      ],
      true,
    );
    expect(followUps.length).toBeGreaterThan(0);
  });
});

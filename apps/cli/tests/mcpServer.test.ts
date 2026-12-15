import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

describe("Vaultlint MCP server", () => {
  it("negotiates MCP and advertises the local vault tools over stdio", () => {
    const requests = [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "test", version: "1" },
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
    ]
      .map((request) => JSON.stringify(request))
      .join("\n");
    const entry = path.resolve(import.meta.dir, "../src/index.ts");
    const child = spawnSync(process.execPath, [entry, "--mcp"], {
      input: requests,
      encoding: "utf8",
    });

    expect(child.status).toBe(0);
    const messages = child.stdout
      .trim()
      .split(/\r?\n/)
      .map(
        (line) =>
          JSON.parse(line) as {
            id?: number;
            result?: { tools?: Array<{ name: string }> };
          },
      );
    expect(messages[0]?.id).toBe(1);
    expect(messages[0]?.result).toMatchObject({
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "vaultlint" },
    });
    const names = messages[1]?.result?.tools?.map((tool) => tool.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "vaultlint_formats",
        "vaultlint_rules",
        "vaultlint_inspect",
        "vaultlint_convert",
        "vaultlint_migrate",
        "vaultlint_edit",
        "vaultlint_ai",
        "vaultlint_ai_ask",
        "vaultlint_generate_password",
        "vaultlint_coverage",
        "vaultlint_domain_mappings",
        "vaultlint_aegis_import",
        "vaultlint_hibp",
      ]),
    );
  });

  it("keeps usernames and password values out of item inspection results", () => {
    const requests = [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "test", version: "1" },
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "vaultlint_inspect",
          arguments: {
            path: path.resolve(import.meta.dir, "fixtures/vault.json"),
            view: "items",
            limit: 1,
            offset: 1,
          },
        },
      },
    ]
      .map((request) => JSON.stringify(request))
      .join("\n");
    const entry = path.resolve(import.meta.dir, "../src/index.ts");
    const child = spawnSync(process.execPath, [entry, "--mcp"], {
      input: requests,
      encoding: "utf8",
    });

    expect(child.status).toBe(0);
    const messages = child.stdout
      .trim()
      .split(/\r?\n/)
      .map(
        (line) =>
          JSON.parse(line) as {
            result?: { content?: Array<{ text: string }> };
          },
      );
    const page = JSON.parse(messages[1]?.result?.content?.[0]?.text ?? "{}") as {
      total: number;
      offset: number;
      nextOffset: number | null;
      items: Array<{ index: number }>;
    };
    expect(page).toMatchObject({ total: 10, offset: 1, nextOffset: 2 });
    expect(page.items[0]?.index).toBe(1);
    expect(child.stdout).not.toContain("user@gmail.com");
    expect(child.stdout).not.toContain('"password":"password"');
  });

  it("advertises reusable prompts and a privacy guide resource", () => {
    const requests = [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "test", version: "1" },
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "prompts/list" },
      { jsonrpc: "2.0", id: 3, method: "resources/list" },
      {
        jsonrpc: "2.0",
        id: 4,
        method: "prompts/get",
        params: {
          name: "audit_vault",
          arguments: { path: "vault-export.json" },
        },
      },
      {
        jsonrpc: "2.0",
        id: 5,
        method: "resources/read",
        params: { uri: "vaultlint://guide/agent-usage" },
      },
    ]
      .map((request) => JSON.stringify(request))
      .join("\n");
    const entry = path.resolve(import.meta.dir, "../src/index.ts");
    const child = spawnSync(process.execPath, [entry, "--mcp"], {
      input: requests,
      encoding: "utf8",
    });
    const messages = child.stdout
      .trim()
      .split(/\r?\n/)
      .map(
        (line) =>
          JSON.parse(line) as {
            result?: {
              prompts?: Array<{ name: string }>;
              resources?: Array<{ uri: string }>;
              messages?: Array<{ content?: { text?: string } }>;
              contents?: Array<{ text?: string }>;
            };
          },
      );

    expect(child.status).toBe(0);
    expect(messages[1]?.result?.prompts?.map((prompt) => prompt.name)).toEqual(
      expect.arrayContaining(["audit_vault", "plan_cleanup", "review_migration"]),
    );
    expect(messages[2]?.result?.resources?.[0]?.uri).toBe("vaultlint://guide/agent-usage");
    expect(messages[3]?.result?.messages?.[0]?.content?.text).toContain("vaultlint_inspect");
    expect(messages[4]?.result?.contents?.[0]?.text).toContain("AI calls are opt-in");
  });

  it("rejects malformed protocol versions and invalid tool arguments", () => {
    const requests = [
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      { jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "2099-01-01" } },
      {
        jsonrpc: "2.0",
        id: 3,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "test", version: "1" },
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "vaultlint_generate_password", arguments: { length: 5 } },
      },
      {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: {
          name: "vaultlint_edit",
          arguments: {
            path: path.resolve(import.meta.dir, "fixtures/vault.json"),
            outputPath: path.resolve(import.meta.dir, "fixtures/aegis-export.json"),
            apply: true,
            operation: "normalize",
          },
        },
      },
    ]
      .map((request) => JSON.stringify(request))
      .join("\n");
    const entry = path.resolve(import.meta.dir, "../src/index.ts");
    const child = spawnSync(process.execPath, [entry, "--mcp"], {
      input: requests,
      encoding: "utf8",
    });
    const messages = child.stdout
      .trim()
      .split(/\r?\n/)
      .map(
        (line) =>
          JSON.parse(line) as {
            id?: number;
            error?: { code: number };
            result?: { isError?: boolean; content?: Array<{ text: string }> };
          },
      );

    expect(child.status).toBe(0);
    expect(messages[0]).toMatchObject({ id: 1, error: { code: -32002 } });
    expect(messages[1]).toMatchObject({ id: 2, error: { code: -32602 } });
    expect(messages[3]).toMatchObject({ id: 4, result: { isError: true } });
    expect(messages[4]).toMatchObject({ id: 5, result: { isError: true } });
    expect(messages[4]?.result?.content?.[0]?.text).toContain("Output path already exists");
  });

  it("previews vault migrations without returning credential values", () => {
    const incomingPath = path.join(import.meta.dir, `mcp-incoming-${crypto.randomUUID()}.json`);
    fs.writeFileSync(
      incomingPath,
      JSON.stringify({
        items: [
          {
            id: "incoming-google",
            name: "Google",
            login: {
              uris: ["https://google.com"],
              username: "user@gmail.com",
              password: "incoming-secret",
            },
          },
        ],
      }),
    );
    try {
      const requests = [
        {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            capabilities: {},
            clientInfo: { name: "test", version: "1" },
          },
        },
        { jsonrpc: "2.0", method: "notifications/initialized" },
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "vaultlint_migrate",
            arguments: {
              currentPath: path.resolve(import.meta.dir, "fixtures/vault.json"),
              incomingPath,
            },
          },
        },
      ]
        .map((request) => JSON.stringify(request))
        .join("\n");
      const entry = path.resolve(import.meta.dir, "../src/index.ts");
      const child = spawnSync(process.execPath, [entry, "--mcp"], {
        input: requests,
        encoding: "utf8",
      });
      const response = JSON.parse(child.stdout.trim().split(/\r?\n/)[1]!) as {
        result: { content: Array<{ text: string }> };
      };
      const output = response.result.content[0]!.text;

      expect(child.status).toBe(0);
      expect(output).toContain('"applied": false');
      expect(output).toContain('"currentName": "Google"');
      expect(output).not.toContain("incoming-secret");
      expect(output).not.toContain("user@gmail.com");
    } finally {
      fs.rmSync(incomingPath, { force: true });
    }
  });

  it("previews cleanup edits by default without requiring or writing an output file", () => {
    const requests = [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "test", version: "1" },
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "vaultlint_edit",
          arguments: {
            path: path.resolve(import.meta.dir, "fixtures/vault.json"),
            operation: "normalize",
          },
        },
      },
    ]
      .map((request) => JSON.stringify(request))
      .join("\n");
    const entry = path.resolve(import.meta.dir, "../src/index.ts");
    const child = spawnSync(process.execPath, [entry, "--mcp"], {
      input: requests,
      encoding: "utf8",
    });
    const response = JSON.parse(child.stdout.trim().split(/\r?\n/)[1]!) as {
      result: { content: Array<{ text: string }> };
    };
    const output = JSON.parse(response.result.content[0]!.text) as {
      applied: boolean;
      changedCount: number;
      preview: { changes: unknown[] };
    };

    expect(child.status).toBe(0);
    expect(output.applied).toBe(false);
    expect(output.changedCount).toBeGreaterThan(0);
    expect(output.preview.changes.length).toBeGreaterThan(0);
  });

  it("reports format round-trip coverage and domain mapping suggestions", () => {
    const vaultPath = path.resolve(import.meta.dir, "fixtures/vault.json");
    const requests = [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "test", version: "1" },
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "vaultlint_coverage",
          arguments: { path: vaultPath, targetFormat: "bitwarden-json" },
        },
      },
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "vaultlint_domain_mappings",
          arguments: { path: vaultPath, mode: "suggest" },
        },
      },
    ]
      .map((request) => JSON.stringify(request))
      .join("\n");
    const entry = path.resolve(import.meta.dir, "../src/index.ts");
    const child = spawnSync(process.execPath, [entry, "--mcp"], {
      input: requests,
      encoding: "utf8",
    });

    expect(child.status).toBe(0);
    const lines = child.stdout.trim().split(/\r?\n/);
    const coverageResp = JSON.parse(lines[1]!) as {
      result: { content: Array<{ text: string }> };
    };
    const coverage = JSON.parse(coverageResp.result.content[0]!.text) as {
      sourceFormat: string;
      targetFormat: string;
      report: { sourceItemCount: number };
    };
    expect(coverage.sourceFormat).toBe("bitwarden-json");
    expect(coverage.targetFormat).toBe("bitwarden-json");
    expect(coverage.report.sourceItemCount).toBeGreaterThan(0);

    const mappingResp = JSON.parse(lines[2]!) as {
      result: { content: Array<{ text: string }> };
    };
    const mappings = JSON.parse(mappingResp.result.content[0]!.text) as {
      count: number;
      suggestions: Record<string, string>;
    };
    expect(typeof mappings.count).toBe("number");
    expect(mappings.suggestions).toBeDefined();
  });

  it("previews and applies Aegis FIDO import to a separate output file", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vaultlint-mcp-aegis-"));
    try {
      const vaultPath = path.resolve(import.meta.dir, "fixtures/vault.json");
      const aegisPath = path.join(tmpDir, "aegis.json");
      const outPath = path.join(tmpDir, "merged-aegis.json");
      fs.writeFileSync(
        aegisPath,
        JSON.stringify({
          fidoKeys: [{ itemId: "item-1", credentialId: "cred-123" }],
        }),
      );

      const requests = [
        {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            capabilities: {},
            clientInfo: { name: "test", version: "1" },
          },
        },
        { jsonrpc: "2.0", method: "notifications/initialized" },
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "vaultlint_aegis_import",
            arguments: { path: vaultPath, aegisPath },
          },
        },
        {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: {
            name: "vaultlint_aegis_import",
            arguments: { path: vaultPath, aegisPath, apply: true, outputPath: outPath },
          },
        },
      ]
        .map((request) => JSON.stringify(request))
        .join("\n");

      const entry = path.resolve(import.meta.dir, "../src/index.ts");
      const child = spawnSync(process.execPath, [entry, "--mcp"], {
        input: requests,
        encoding: "utf8",
      });
      expect(child.status).toBe(0);
      const lines = child.stdout.trim().split(/\r?\n/);
      const preview = JSON.parse(
        (JSON.parse(lines[1]!) as { result: { content: Array<{ text: string }> } }).result
          .content[0]!.text,
      ) as { applied: boolean };
      const applied = JSON.parse(
        (JSON.parse(lines[2]!) as { result: { content: Array<{ text: string }> } }).result
          .content[0]!.text,
      ) as { applied: boolean; outputPath: string };

      expect(preview.applied).toBe(false);
      expect(applied.applied).toBe(true);
      expect(applied.outputPath).toBe(outPath);
      expect(fs.existsSync(outPath)).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

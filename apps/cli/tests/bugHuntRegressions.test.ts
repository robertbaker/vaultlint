import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { startWebUIServer } from "../src/webServer";

function runMcp(requests: object[]) {
  const entry = path.resolve(import.meta.dir, "../src/index.ts");
  const child = spawnSync(process.execPath, [entry, "--mcp"], {
    input: requests.map((request) => JSON.stringify(request)).join("\n"),
    encoding: "utf8",
  });
  expect(child.status).toBe(0);
  return child.stdout
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line) as { id?: number; result?: any; error?: any });
}

describe("MCP protocol edge cases", () => {
  test("ping works before initialization and tools/call accepts omitted arguments", () => {
    const messages = runMcp([
      { jsonrpc: "2.0", id: 1, method: "ping" },
      {
        jsonrpc: "2.0",
        id: 2,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "t", version: "1" },
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "vaultlint_formats" } },
    ]);
    expect(messages[0]).toMatchObject({ id: 1, result: {} });
    expect(messages[2]?.id).toBe(3);
    expect(messages[2]?.result?.isError).toBeUndefined();
    expect(messages[2]?.result?.content?.[0]?.text).toContain("bitwarden-json");
  });
});

const servers: Array<{ close: () => void }> = [];
const tempDirs: string[] = [];
afterEach(() => {
  while (servers.length > 0) servers.pop()?.close();
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

describe("static asset MIME types", () => {
  test("fonts, text, and source maps get specific content types", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vl-mime-"));
    tempDirs.push(dir);
    fs.writeFileSync(path.join(dir, "index.html"), "<!doctype html>");
    fs.mkdirSync(path.join(dir, "media"));
    fs.writeFileSync(path.join(dir, "media", "font-ABCDEFGH.woff2"), "w");
    fs.writeFileSync(path.join(dir, "robots.txt"), "User-agent: *");
    fs.writeFileSync(path.join(dir, "main-ABCDEFGH.js.map"), "{}");
    const server = await startWebUIServer({ port: 0, host: "127.0.0.1", publicDir: dir });
    servers.push(server);
    const addr = server.address();
    const base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
    const typeOf = async (p: string) => (await fetch(`${base}${p}`)).headers.get("content-type");
    expect(await typeOf("/media/font-ABCDEFGH.woff2")).toBe("font/woff2");
    expect(await typeOf("/robots.txt")).toBe("text/plain; charset=utf-8");
    expect(await typeOf("/main-ABCDEFGH.js.map")).toBe("application/json; charset=utf-8");
  });
});

describe("CLI duplicate merge notes", () => {
  test("a note that is only a substring of the kept note is not dropped", async () => {
    const { findAndMergeDuplicates } = await import("../src/duplicateService");
    const vault = {
      items: [
        { type: 1, name: "Bank", notes: "PIN 123" },
        { type: 1, name: "bank", notes: "PIN 12" },
        { type: 1, name: "BANK", notes: "PIN 123" },
      ],
    };
    await findAndMergeDuplicates(vault);
    expect(vault.items).toHaveLength(1);
    expect(vault.items[0].notes).toBe("PIN 123\n\nPIN 12");
  });
});

test("no tracked source file contains raw NUL bytes (git would treat it as binary)", () => {
  const root = path.resolve(import.meta.dir, "../../..");
  const files = spawnSync(
    "git",
    ["ls-files", "-z", "--", "*.ts", "*.md", "*.json", "*.html", "*.css"],
    {
      cwd: root,
      encoding: "utf8",
    },
  )
    .stdout.split("\0")
    .filter(Boolean);
  expect(files.length).toBeGreaterThan(10);
  const withNul = files.filter((file) => fs.readFileSync(path.join(root, file)).includes(0));
  expect(withNul).toEqual([]);
});

describe("CLI Aegis FIDO import", () => {
  test("skips a username shared by several items instead of picking the first", async () => {
    const { replaceExistingFidoKeys } = await import("../src/fidoHandler");
    const vault = {
      items: [
        { id: "a", name: "Router", login: { username: "admin" } },
        { id: "b", name: "NAS", login: { username: "admin" } },
        { id: "c", name: "Mail", login: { username: "Me@Example.com" } },
      ],
    };
    const count = replaceExistingFidoKeys(
      [
        { username: "admin", fido2Credentials: { rpId: "nas.local" } },
        { username: "me@example.com", fido2Credentials: { rpId: "mail.example.com" } },
      ],
      vault,
    );
    expect(count).toBe(1);
    expect(vault.items[0].login).not.toHaveProperty("fido");
    expect(vault.items[1].login).not.toHaveProperty("fido");
    expect((vault.items[2].login as { fido?: unknown }).fido).toEqual({ rpId: "mail.example.com" });
  });
});

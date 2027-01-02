import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

import type { VaultData } from "@vaultlint/vault-schema";

import {
  applyBatchEditToVault,
  computeBatchFieldValue,
  previewBatchEditOnVault,
} from "../src/batch";
import { applyLintFixes, lintVault, sanitizeLintConfig } from "../src/lint";
import { mergeVaultMigration } from "../src/migration";
import {
  regenerateReusedPasswordsInVault,
  regenerateWeakPasswordsInVault,
  replaceItemPassword,
} from "../src/password";
import { applyDomainMappingsToVault } from "../src/uri";

describe("password regeneration keeps the previous password", () => {
  test("weak password moves to passwordHistory and the rotation date is refreshed", () => {
    const vault: VaultData = {
      items: [
        {
          type: 1,
          name: "a",
          revisionDate: "2020-01-01T00:00:00.000Z",
          login: { username: "u", password: "weak", uris: [{ uri: "https://a.com" }] },
        },
      ],
    };
    const result = applyLintFixes(vault, { unsafe: true, ruleIds: ["weak-password"] });
    const item = vault.items[0];
    expect(item.login?.password).not.toBe("weak");
    expect(item.passwordHistory?.[0]?.password).toBe("weak");
    expect(result.lintAfter.findings.some((f) => f.ruleId === "stale-password")).toBe(false);
  });

  test("reused passwords keep history and existing entries are not duplicated", () => {
    const vault: VaultData = {
      items: [
        { type: 1, name: "a", login: { password: "Shared-pass-123!" } },
        {
          type: 1,
          name: "b",
          passwordHistory: [{ password: "older", lastUsedDate: null }],
          login: { password: "Shared-pass-123!" },
        },
      ],
    };
    expect(regenerateReusedPasswordsInVault(vault)).toBe(1);
    expect(vault.items[1].passwordHistory?.map((h) => h.password)).toEqual([
      "Shared-pass-123!",
      "older",
    ]);
    expect(vault.items[0].passwordHistory).toBeUndefined();
  });

  test("items without a previous password get no history entry", () => {
    const item = { type: 1, name: "x", login: {} };
    replaceItemPassword(item, "New-pass-12345!", new Date("2026-01-01T00:00:00Z"));
    expect(item).toMatchObject({ revisionDate: "2026-01-01T00:00:00.000Z" });
    expect((item as { passwordHistory?: unknown }).passwordHistory).toBeUndefined();
    expect(regenerateWeakPasswordsInVault({ items: [] })).toBe(0);
  });
});

describe("batch edit whole-field patterns", () => {
  const vault = (): VaultData => ({ items: [{ name: "abc", notes: "x\ny" }] });

  test("keeps an interior zero-width match adjacent to a consumed match", () => {
    const data = vault();
    const pattern = "a|(?=b)";
    expect(previewBatchEditOnVault(data, "name", pattern, "Z")[0]?.after).toBe("ZZbc");
    expect(applyBatchEditToVault(data, "name", pattern, "Z")).toBe(1);
    expect(data.items[0].name).toBe("ZZbc");
  });

  test("preserves sticky matching when the caller passes a sticky global regex", () => {
    expect(computeBatchFieldValue("aXa", /a/gy, "Z", {})).toBe("ZXa");
  });

  test(".* replaces a field once, not twice", () => {
    const data = vault();
    expect(previewBatchEditOnVault(data, "name", ".*", "X")[0]?.after).toBe("X");
    applyBatchEditToVault(data, "name", ".*", "X");
    expect(data.items[0].name).toBe("X");
  });

  test("capture groups, $& and named groups still expand", () => {
    const data = vault();
    applyBatchEditToVault(data, "name", "(a)(?<rest>.*)", "$<rest>-$1-[$&]-$$");
    expect(data.items[0].name).toBe("bc-a-[abc]-$");
  });

  test("ordinary empty-match patterns behave like String.replace", () => {
    const data = vault();
    applyBatchEditToVault(data, "name", "^", "> ");
    expect(data.items[0].name).toBe("> abc");
    applyBatchEditToVault(data, "notes", ".*", "L");
    expect(data.items[0].notes).toBe("L\nL");
    const empty: VaultData = { items: [{ name: "" }] };
    applyBatchEditToVault(empty, "name", ".*", "N", "all");
    expect(empty.items[0].name).toBe("N");
  });
});

describe("domain mappings only count real changes", () => {
  test("does not count a full URI mapped to itself", () => {
    const entry = { uri: "https://example.com/path", match: 3 };
    const vault: VaultData = { items: [{ login: { uris: [entry] } }] };
    expect(applyDomainMappingsToVault(vault, { [entry.uri]: entry.uri })).toBe(0);
    expect(vault.items[0].login?.uris?.[0]).toBe(entry);
  });

  test("invalid or case-only targets are not counted", () => {
    const data: VaultData = {
      items: [{ login: { uris: [{ uri: "https://a.com/x" }, { uri: "https://c.com" }] } }],
    };
    expect(applyDomainMappingsToVault(data, { "a.com": "b.com:8080", "c.com": "C.com" })).toBe(0);
    expect(data.items[0].login?.uris).toEqual([
      { uri: "https://a.com/x" },
      { uri: "https://c.com" },
    ]);
    expect(applyDomainMappingsToVault(data, { "a.com": "b.com" })).toBe(1);
    expect(data.items[0].login?.uris?.[0]).toEqual({ uri: "https://b.com/x" });
  });
});

test("source files contain no raw NUL bytes (git would treat them as binary)", () => {
  const dir = path.resolve(import.meta.dir, "../src");
  for (const file of fs.readdirSync(dir)) {
    expect({ file, nul: fs.readFileSync(path.join(dir, file)).includes(0) }).toEqual({
      file,
      nul: false,
    });
  }
});

describe("domain mapping keys are case-insensitive", () => {
  test("a mixed-case key matches the lower-cased URL hostname", () => {
    const data: VaultData = {
      items: [{ login: { uris: [{ uri: "https://mail.google.com/u/0" }] } }],
    };
    expect(applyDomainMappingsToVault(data, { "Mail.Google.com": "google.com" })).toBe(1);
    expect(data.items[0].login?.uris?.[0]).toEqual({ uri: "https://google.com/u/0" });
  });
});

describe("migration password conflicts keep the losing password", () => {
  const current: VaultData = {
    items: [{ id: "1", name: "A", type: 1, login: { username: "u", password: "current-pw" } }],
  };
  const incoming: VaultData = {
    items: [{ id: "9", name: "A", type: 1, login: { username: "u", password: "incoming-pw" } }],
  };

  test("preferring incoming keeps the current password in history", () => {
    const merged = mergeVaultMigration(current, incoming, { defaultPreference: "incoming" });
    expect(merged.items[0].login?.password).toBe("incoming-pw");
    expect(merged.items[0].passwordHistory?.map((h) => h.password)).toEqual(["current-pw"]);
  });

  test("preferring current keeps the incoming password in history", () => {
    const merged = mergeVaultMigration(current, incoming);
    expect(merged.items[0].login?.password).toBe("current-pw");
    expect(merged.items[0].passwordHistory?.map((h) => h.password)).toEqual(["incoming-pw"]);
    expect(current.items[0].passwordHistory).toBeUndefined();
  });
});

describe("sanitizeLintConfig", () => {
  test("keeps the preset and valid rules, drops unknown rules and bad severities", () => {
    expect(
      sanitizeLintConfig({
        extends: "strict",
        rules: { "removed-rule": "error", "weak-password": "warn", "missing-totp": "off" },
      }),
    ).toEqual({ extends: "strict", rules: { "missing-totp": "off" } });
  });

  test("rejects non-objects and unknown presets", () => {
    expect(sanitizeLintConfig(null)).toBeNull();
    expect(sanitizeLintConfig([])).toBeNull();
    expect(sanitizeLintConfig({ extends: "lenient" })).toBeNull();
  });
});

describe("domain mapping & malformed URI edge cases", () => {
  test("applyDomainMappingsToVault preserves userinfo when URL has no trailing slash", () => {
    const data: VaultData = {
      items: [{ login: { uris: [{ uri: "https://user:pass@mail.google.com" }] } }],
    };
    expect(applyDomainMappingsToVault(data, { "mail.google.com": "google.com" })).toBe(1);
    expect(data.items[0].login?.uris?.[0]).toEqual({ uri: "https://user:pass@google.com" });
  });

  test("lintVault does not mark whitespace-padded empty androidapp:// as safely fixable", () => {
    const data: VaultData = {
      items: [{ type: 1, name: "App", login: { uris: [{ uri: " androidapp:// " }] } }],
    };
    const result = lintVault(data);
    const finding = result.findings.find((f) => f.ruleId === "malformed-uri");
    expect(finding).toBeDefined();
    expect(finding?.fixable).toBe(false);
  });
});

describe("insecure-http-uri leaves local hosts alone", () => {
  test("does not upgrade intranet, link-local, and special-use hosts to https", async () => {
    const { applyLintFixes } = await import("../src/lint");
    const local = [
      "http://router/admin",
      "http://nas.lan:5000",
      "http://app.localhost:3000",
      "http://printer.home.arpa",
      "http://svc.internal/x",
      "http://169.254.169.254/",
      "http://100.64.0.1",
      "http://[fd00::1]/",
      "http://[fe80::1]/",
    ];
    const vault = {
      items: [
        {
          name: "x",
          type: 1,
          login: { uris: [...local, "http://example.com"].map((uri) => ({ uri })) },
        },
      ],
    };
    applyLintFixes(vault);
    expect(vault.items[0].login.uris.map((u) => u.uri)).toEqual([...local, "https://example.com"]);
  });
});

describe("importAegisFidoKeys tolerates non-string fields", () => {
  test("a numeric username or itemId is skipped instead of throwing", async () => {
    const { importAegisFidoKeys } = await import("../src/aegis");
    const vault = { items: [{ id: "1", name: "a", login: { username: "123" } }] };
    expect(importAegisFidoKeys(vault, { fidoKeys: [{ username: 123, itemId: 1 }] })).toBe(0);
    expect(importAegisFidoKeys(vault, { fidoKeys: [{ username: " 123 " }] })).toBe(1);
  });
});

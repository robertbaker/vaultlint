import { describe, expect, test } from "bun:test";

import type { VaultData } from "@vaultlint/vault-schema";

import { exportVault, parseVault } from "../src/index";

const uriOf = (u: unknown) => (typeof u === "string" ? u : (u as { uri: string }).uri);

describe("bitwarden CSV URIs with commas", () => {
  test("a comma inside a URL survives as one URI without a warning", () => {
    const vault: VaultData = {
      items: [
        {
          type: 1,
          name: "a",
          login: { uris: [{ uri: "https://ex.com/a?b=1,2" }, { uri: "https://two.com" }] },
        },
      ],
    };
    const out = exportVault(vault, "bitwarden-csv");
    expect(out.warnings.some((w) => w.includes("separates URI"))).toBe(false);
    const back = parseVault(out.content as string, { format: "bitwarden-csv" }).vault;
    expect(back.items[0].login?.uris?.map(uriOf)).toEqual([
      "https://ex.com/a?b=1%2C2",
      "https://two.com",
    ]);
  });
});

describe("imported names keep their exported whitespace", () => {
  const vault: VaultData = {
    items: [{ type: 1, name: " Padded name ", login: { username: "u", password: "p" } }],
  };

  test.each(["enpass-json", "roboform-csv"] as const)("%s", (format) => {
    const out = exportVault(structuredClone(vault), format);
    const back = parseVault(
      typeof out.content === "string" ? out.content : (out.content as Uint8Array),
      { format },
    ).vault;
    expect(back.items[0].name).toBe(" Padded name ");
  });
});

describe("1PUX custom fields", () => {
  test("field names do not grow a section prefix on every round trip", async () => {
    const { parseVaultAsync } = await import("../src/index");
    let vault: VaultData = {
      items: [
        {
          id: "1",
          type: 1,
          name: "a",
          login: {},
          fields: [{ name: "PIN", value: "1234", type: 0 }],
        },
      ],
    };
    for (let round = 0; round < 3; round++) {
      const out = exportVault(vault, "1password-1pux");
      vault = (await parseVaultAsync(out.content as Uint8Array, { format: "1password-1pux" }))
        .vault;
    }
    expect(vault.items[0].fields?.map((field) => field.name)).toEqual(["PIN"]);
  });
});

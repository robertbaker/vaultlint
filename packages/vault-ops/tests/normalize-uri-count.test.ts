import { expect, test } from "bun:test";

import type { VaultData } from "@vaultlint/vault-schema";

import { normalizeVaultItems } from "../src/uri";

test("normalization counts removal of already-normalized duplicate URIs", () => {
  const vault: VaultData = {
    items: [{ name: "site", login: { uris: ["https://example.com", "https://example.com"] } }],
  };
  expect(normalizeVaultItems(vault)).toBe(1);
  expect(vault.items[0].login?.uris).toEqual(["https://example.com"]);
  expect(normalizeVaultItems(vault)).toBe(0);
});

import { describe, expect, test } from "bun:test";

import type { VaultData } from "@vaultlint/vault-schema";

import { applyUriSuggestions } from "../src";

describe("applyUriSuggestions", () => {
  test("adds URIs to logins only, never to cards, identities, or notes", () => {
    const vault: VaultData = {
      items: [
        { id: "login", type: 1, name: "Login" },
        { id: "card", type: 3, name: "Card", card: {} },
        { id: "note", type: 2, name: "Note", secureNote: { type: 0 } },
      ],
    };
    const suggestions = ["login", "card", "note"].map((itemId) => ({
      itemId,
      suggestedUri: "https://example.com",
      reason: "test",
    }));
    expect(applyUriSuggestions(vault, suggestions).updatedCount).toBe(1);
    expect(vault.items[0].login?.uris).toEqual([{ uri: "https://example.com/" }]);
    expect(vault.items[1].login).toBeUndefined();
    expect(vault.items[2].login).toBeUndefined();
  });
});

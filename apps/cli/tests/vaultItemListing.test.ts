import { describe, expect, test } from "bun:test";

import { filterVaultItems } from "../src/vaultItemListing";

describe("vault item listing", () => {
  const vault = {
    items: [
      { name: "Work", login: { username: "Alice", password: "secret-value", totp: "fixture" } },
      { name: "Home", login: { username: "Bob", uris: ["https://home.example"] } },
    ],
  };

  test("combines case-insensitive search with a filter", () => {
    expect(filterVaultItems(vault, " ALICE ", "totp").items).toEqual([vault.items[0]]);
    expect(filterVaultItems(vault, "home", "totp").items).toEqual([]);
    expect(filterVaultItems(vault, "HOME.EXAMPLE").items).toEqual([vault.items[1]]);
  });

  test("does not search passwords and retains issue sets for the whole vault", () => {
    const result = filterVaultItems(vault, "secret-value");
    expect(result.items).toEqual([]);
    expect(result.reusedSet).toBeInstanceOf(Set);
    expect(filterVaultItems(vault, undefined, "no-uri").items).toEqual([vault.items[0]]);
  });
});

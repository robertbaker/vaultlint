import { TestBed } from "@angular/core/testing";
import { getUriString } from "@vaultlint/vault-schema";
import { vi } from "vitest";

import { BROWSER_STORAGE, type StorageAdapter } from "./storage.token";
import { mergeEditedUris, VaultStoreService } from "./vault-store.service";

function storeWith(values: Record<string, string>): VaultStoreService {
  const storage: StorageAdapter = {
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value;
    },
    removeItem: (key) => {
      delete values[key];
    },
  };
  TestBed.configureTestingModule({ providers: [{ provide: BROWSER_STORAGE, useValue: storage }] });
  return TestBed.inject(VaultStoreService);
}

describe("persisted preferences are validated", () => {
  it("drops unknown rules and bad severities from a stored lint profile", async () => {
    const store = storeWith({
      "vaultlint-lint-profile": JSON.stringify({
        extends: "strict",
        rules: { "removed-rule": "error", "weak-password": "warn", "missing-totp": "off" },
      }),
    });
    expect(store.lintRuleset()).toBe("strict");
    expect(store.lintRuleOverrides()).toEqual({ "missing-totp": "off" });
    await store.loadSampleVault();
    expect(() => store.lintResult()).not.toThrow();
    expect(store.lintResult()).not.toBeNull();
  });

  it("ignores non-object domain mappings and non-string targets", () => {
    expect(storeWith({ "bw-domain-mappings": "null" }).domainMappings()).toMatchObject({
      "mail.google.com": "google.com",
    });
    TestBed.resetTestingModule();
    expect(
      storeWith({
        "bw-domain-mappings": JSON.stringify({ "a.com": "b.com", "c.com": 5 }),
      }).domainMappings(),
    ).toEqual({ "a.com": "b.com" });
  });
});

describe("editing an item", () => {
  beforeEach(() => TestBed.configureTestingModule({}));

  it("keeps URI match settings and string URIs for unchanged lines", () => {
    expect(
      mergeEditedUris(
        [{ uri: "https://a.com", match: 3 }, { uri: "https://b.com" }],
        " https://a.com \nhttps://c.com",
      ),
    ).toEqual([{ uri: "https://a.com", match: 3 }, { uri: "https://c.com" }]);
    expect(mergeEditedUris(["https://a.com"], "https://a.com\nhttps://b.com")).toEqual([
      "https://a.com",
      "https://b.com",
    ]);
  });

  it("keeps the old password in history when it is changed by hand", async () => {
    const store = TestBed.inject(VaultStoreService);
    await store.loadSampleVault();
    const index = store.vaultData()!.items.findIndex((item) => item.login?.password);
    const before = store.vaultData()!.items[index];
    store.updateItem(index, {
      name: before.name ?? "x",
      username: before.login?.username ?? "",
      password: "Brand-new-pass-2026!",
      urisText: (before.login?.uris ?? []).map(getUriString).join("\n"),
      notes: before.notes ?? "",
    });
    const after = store.vaultData()!.items[index];
    expect(after.login?.password).toBe("Brand-new-pass-2026!");
    expect(after.passwordHistory?.[0]?.password).toBe(before.login?.password);
    expect(after.login?.uris).toEqual(before.login?.uris);
  });

  it("does not regenerate a password on a non-login item", async () => {
    const store = TestBed.inject(VaultStoreService);
    await store.loadSampleVault();
    store.vaultData.update((data) => ({
      ...data!,
      items: [{ id: "card", type: 3, name: "Card", card: {} }, ...data!.items],
    }));
    store.regeneratePassword(0);
    expect(store.vaultData()!.items[0].login).toBeUndefined();
  });
});

describe("vendor CLI push", () => {
  beforeEach(() => TestBed.configureTestingModule({}));
  afterEach(() => vi.unstubAllGlobals());

  it("re-reads the vault from the vendor CLI after a successful push", async () => {
    const store = TestBed.inject(VaultStoreService);
    await store.loadSampleVault();
    const serverVault = {
      items: [
        { id: "server-id", type: 1, name: "From server", revisionDate: "2026-12-12T00:00:00Z" },
      ],
    };
    const fetch = vi.fn<(url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>>(
      async (url: string) => ({
        ok: true,
        json: async () =>
          url.endsWith("/plan")
            ? {
                creates: 1,
                updates: 0,
                removes: 0,
                newFolders: 0,
                updatedFolders: 0,
                removedFolders: 0,
              }
            : url.endsWith("/push")
              ? {
                  created: 1,
                  updated: 0,
                  removed: 0,
                  newFolders: 0,
                  updatedFolders: 0,
                  removedFolders: 0,
                }
              : { format: "bitwarden-json", content: JSON.stringify(serverVault) },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    store.activeVendorProvider.set("bitwarden");
    store.vendorOriginalVault.set(structuredClone(store.vaultData()!));
    store.createItem({ name: "New", username: "u", password: "p", urisText: "", notes: "" });

    expect(await store.planVendorCliPush()).not.toBeNull();
    await store.pushToVendorCli();

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "/api/vendor-cli/plan",
      "/api/vendor-cli/push",
      "/api/vendor-cli/fetch",
    ]);
    expect(store.vendorOriginalVault()?.items.map((item) => item.id)).toEqual(["server-id"]);
    expect(store.vaultData()?.items.map((item) => item.id)).toEqual(["server-id"]);
  });
});

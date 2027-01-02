import { describe, expect, test } from "bun:test";

import type { VaultData } from "@vaultlint/vault-schema";

import { mergeMigrationContainers } from "../src/migration-containers";

describe("migration containers", () => {
  test("reuses folders by name and remaps conflicting folder and collection IDs", () => {
    const merged: VaultData = {
      items: [],
      folders: [
        { id: "f", name: "Existing" },
        { id: "migration-f", name: "Reserved" },
      ],
      collections: [
        { id: "c", name: "Existing" },
        { id: "migration-c", name: "Reserved" },
      ],
    };
    const incoming: VaultData = {
      items: [],
      folders: [
        { id: "other", name: "Existing" },
        { id: "f", name: "New" },
      ],
      collections: [
        { id: "c", name: "New" },
        { id: "migration-c", name: "Reserved" },
      ],
    };
    const original = structuredClone(incoming);
    const { folderIdMap, collectionIdMap } = mergeMigrationContainers(merged, incoming);
    expect([...folderIdMap]).toEqual([
      ["other", "f"],
      ["f", "migration-f-2"],
    ]);
    expect([...collectionIdMap]).toEqual([
      ["c", "migration-c-2"],
      ["migration-c", "migration-c"],
    ]);
    expect(merged.folders?.at(-1)).toEqual({ id: "migration-f-2", name: "New" });
    expect(merged.collections?.at(-1)).toEqual({ id: "migration-c-2", name: "New" });
    expect(incoming).toEqual(original);
  });
});

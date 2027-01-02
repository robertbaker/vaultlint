import { describe, expect, test } from "bun:test";

import type { VaultData } from "@vaultlint/vault-schema";

import {
  buildVaultMigrationDecisionReport,
  mergeVaultMigration,
  previewVaultMigration,
} from "../src/migration";

describe("migration candidate collisions", () => {
  test("reserves the existing item for an automatic match that comes after a candidate", () => {
    const current: VaultData = {
      items: [
        {
          id: "existing",
          name: "Example",
          notes: "Original notes",
          login: { username: "alex", uris: ["https://example.com"] },
        },
      ],
    };
    const incoming: VaultData = {
      items: [
        {
          id: "candidate",
          name: "Example",
          notes: "Candidate notes",
          login: { uris: ["https://example.com"] },
        },
        {
          id: "match",
          name: "Example",
          notes: "Matched notes",
          login: { username: "alex", uris: ["https://example.com"] },
        },
      ],
    };
    const options = {
      mergeCandidateIndices: [0],
      defaultPreference: "incoming" as const,
    };

    const preview = previewVaultMigration(current, incoming);
    expect(preview.candidates.map((match) => match.incomingIndex)).toEqual([0]);
    expect(preview.matches.map((match) => match.incomingIndex)).toEqual([1]);
    const merged = mergeVaultMigration(current, incoming, options);
    expect(merged.items.map(({ id, notes }) => [id, notes])).toEqual([
      ["existing", "Matched notes"],
      ["candidate", "Candidate notes"],
    ]);
    const report = buildVaultMigrationDecisionReport(preview, options);
    expect(report.summary.candidatesMerged).toBe(0);
    expect(report.summary.itemsAdded).toBe(1);
    expect(report.decisions.map(({ action }) => action)).toEqual(["candidate-added", "matched"]);
  });

  test("does not merge multiple selected incoming candidates into one existing item", () => {
    const current: VaultData = {
      items: [
        {
          id: "shared",
          name: "Existing account",
          type: 1,
          login: { username: "existing-user", uris: ["https://example.com"] },
        },
      ],
    };
    const incoming: VaultData = {
      items: [
        {
          id: "shared",
          name: "First import",
          type: 1,
          login: { username: "first-user", uris: ["https://example.com"] },
        },
        {
          id: "shared",
          name: "Second import",
          type: 1,
          login: { username: "second-user", uris: ["https://example.com"] },
        },
      ],
    };
    const preview = previewVaultMigration(current, incoming);
    expect(
      preview.candidates.map(({ currentIndex, incomingIndex }) => [currentIndex, incomingIndex]),
    ).toEqual([
      [0, 0],
      [0, 1],
    ]);

    const merged = mergeVaultMigration(current, incoming, {
      mergeCandidateIndices: [0, 1],
      defaultPreference: "incoming",
    });
    expect(merged.items.map((item) => item.name)).toEqual(["First import", "Second import"]);
    const report = buildVaultMigrationDecisionReport(preview, {
      mergeCandidateIndices: [0, 1],
      defaultPreference: "incoming",
    });
    expect(report.summary.candidatesMerged).toBe(1);
    expect(report.summary.itemsAdded).toBe(1);
    expect(report.decisions.map(({ action }) => action)).toEqual([
      "merged-candidate",
      "candidate-added",
    ]);
  });
});

describe("migration field previews", () => {
  test("flags automatic matches that fill missing fields without conflicts", () => {
    const item = { name: "Example", login: { username: "alex" } };
    const current: VaultData = { items: [item] };
    const incoming: VaultData = { items: [{ ...item, notes: "Incoming notes" }] };
    const preview = previewVaultMigration(current, incoming);
    expect(preview.matches[0]).toMatchObject({ conflicts: [], fillsMissingFields: true });
    expect(mergeVaultMigration(current, incoming).items[0].notes).toBe("Incoming notes");
    expect(previewVaultMigration(current, current).matches[0].fillsMissingFields).toBe(false);
  });

  test("compares incoming collection references after resolving ID collisions", () => {
    const item = { name: "Example", login: { username: "alex" }, collectionIds: ["shared"] };
    const current: VaultData = {
      items: [item],
      collections: [
        { id: "shared", name: "Personal" },
        { id: "migration-shared", name: "Other" },
      ],
    };
    const incoming: VaultData = {
      items: [item],
      collections: [{ id: "shared", name: "Team" }],
    };

    expect(previewVaultMigration(current, current).matches[0].conflicts).toEqual([]);
    expect(previewVaultMigration(current, incoming).matches[0].conflicts).toEqual(["collections"]);
    expect(mergeVaultMigration(current, incoming).items[0].collectionIds).toEqual(["shared"]);

    const merged = mergeVaultMigration(current, incoming, {
      fieldChoices: { 0: { collections: "incoming" } },
    });
    expect(merged.items[0].collectionIds).toEqual(["migration-shared-2"]);
    expect(merged.collections?.at(-1)).toEqual({ id: "migration-shared-2", name: "Team" });
    expect(current.collections).toHaveLength(2);
    expect(incoming.items[0].collectionIds).toEqual(["shared"]);
  });
});

describe("migration ID matching respects item type", () => {
  test("an incoming card sharing a positional ID with a login is added, not offered as a merge", () => {
    const current: VaultData = {
      items: [{ id: "roboform-1", type: 1, name: "Bank", login: { username: "alice" } }],
    };
    const incoming: VaultData = {
      items: [{ id: "roboform-1", type: 3, name: "Visa", card: { number: "4111111111111111" } }],
    };
    const preview = previewVaultMigration(current, incoming);
    expect(preview.candidates).toHaveLength(0);
    expect(preview.matches).toHaveLength(0);
    expect(preview.additionIndices).toEqual([0]);
  });

  test("same-type items sharing an ID are still offered for review", () => {
    const current: VaultData = {
      items: [{ id: "x", type: 1, name: "A", login: { username: "a" } }],
    };
    const incoming: VaultData = {
      items: [{ id: "x", type: 1, name: "B", login: { username: "b" } }],
    };
    expect(previewVaultMigration(current, incoming).candidates).toHaveLength(1);
  });
});

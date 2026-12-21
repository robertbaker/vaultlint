import { describe, expect, test } from "bun:test";

import type { VaultData } from "@vaultlint/vault-schema";

import {
  buildVaultMigrationDecisionReport,
  mergeVaultMigration,
  previewVaultMigration,
} from "../src/migration";

describe("migration candidate collisions", () => {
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

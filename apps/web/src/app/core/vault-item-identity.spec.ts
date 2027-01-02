import type { VaultData } from "@vaultlint/vault-schema";

import {
  aiKeyedItems,
  fingerprintItem,
  keyedItems,
  locateFindingItem,
  remapFindings,
  unchangedAiItemIds,
} from "./vault-item-identity";

describe("vault item identity", () => {
  const data: VaultData = {
    items: [
      { id: "a", name: "Alpha", login: { password: "first", uris: ["https://alpha.test"] } },
      { name: "Beta", login: { password: "second", uris: [{ uri: "https://beta.test" }] } },
    ],
  };

  it("keeps local and AI references available for items without IDs", () => {
    expect([...keyedItems(data).values()]).toEqual(data.items);
    expect([...aiKeyedItems(data).values()]).toEqual(data.items);
  });

  it("remaps findings after reordering and drops stale fingerprints", () => {
    const finding = {
      itemIndex: 1,
      itemName: "Beta",
      itemFingerprint: fingerprintItem(data.items[1]),
      uri: "https://beta.test",
    };
    const reordered = { items: [...data.items].reverse() };
    expect(locateFindingItem(reordered, finding, finding.uri)).toBe(0);
    expect(remapFindings([finding], reordered, (f) => f.uri)).toEqual([
      { ...finding, itemIndex: 0 },
    ]);
    reordered.items[0] = { ...reordered.items[0], notes: "changed" };
    expect(remapFindings([finding], reordered, (f) => f.uri)).toEqual([]);
  });

  it("preserves unchanged finding lists and rejects changed AI items", () => {
    const findings = [{ itemIndex: 0, itemId: "a", itemName: "Alpha" }];
    expect(remapFindings(findings, data, () => undefined)).toBe(findings);
    const latest = structuredClone(data);
    latest.items[0].login!.password = "changed";
    const unchanged = unchangedAiItemIds(data, latest);
    expect(unchanged.has("a")).toBe(false);
    expect(unchanged.size).toBe(1);
  });
});

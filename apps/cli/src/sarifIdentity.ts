import { createHash } from "node:crypto";

import type { LintResult } from "@vaultlint/vault-ops";
import { extractDomainParts, getUriString } from "@vaultlint/vault-schema";

import { readUtf8Text } from "./safeWrite";
import type { VaultData, VaultItem } from "./vaultService";

export function readSarifBaselineFingerprints(filePath: string): Set<string> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readUtf8Text(filePath));
  } catch (err) {
    throw new Error(`Could not read SARIF baseline "${filePath}": ${(err as Error).message}`);
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    !Array.isArray((parsed as { runs?: unknown }).runs)
  ) {
    throw new Error(`Invalid SARIF baseline "${filePath}": expected a SARIF document with runs.`);
  }
  const fingerprints = new Set<string>();
  for (const run of (parsed as { runs: unknown[] }).runs) {
    if (!run || typeof run !== "object") continue;
    const results = (run as { results?: unknown }).results;
    if (!Array.isArray(results)) continue;
    for (const result of results) {
      if (!result || typeof result !== "object") continue;
      const value = (result as { fingerprints?: Record<string, unknown> }).fingerprints?.[
        "vaultlint/v1"
      ];
      if (typeof value === "string") fingerprints.add(value);
    }
  }
  return fingerprints;
}

/**
 * Build a fingerprint function for one vault. Everything that needs to look at other items (ID
 * counts, first occurrence of an ID, ordinal among look-alike items) is indexed once, so computing
 * a fingerprint per finding is O(log n) instead of rescanning the whole vault each time.
 */
export function createFindingFingerprinter(
  vaultData: VaultData,
): (finding: LintResult["findings"][number]) => string {
  const items = vaultData.items;
  const idCounts = new Map<string, number>();
  const firstIdIndex = new Map<string, number>();
  items.forEach((candidate, index) => {
    if (!candidate.id) return;
    idCounts.set(candidate.id, (idCounts.get(candidate.id) ?? 0) + 1);
    if (!firstIdIndex.has(candidate.id)) firstIdIndex.set(candidate.id, index);
  });

  const baseKeys: string[] = [];
  const baseKeyOf = (item: VaultItem): string => {
    const name = (item.name ?? "").trim().toLowerCase();
    const username = (item.login?.username ?? "").trim().toLowerCase();
    const host = extractDomainParts(getUriString(item.login?.uris?.[0])).hostname;
    return `${name}\u0000${username}\u0000${host}`;
  };
  // Ascending item indices per (id scope, base key); built lazily because most vaults never need it.
  let lookAlikes: Map<string, number[]> | undefined;
  const scopeKey = (id: string | undefined, base: string) =>
    `${id ? `id:${id}` : "none"}\u0001${base}`;
  const occurrenceBefore = (
    itemId: string | undefined,
    base: string,
    itemIndex: number,
  ): number => {
    if (!lookAlikes) {
      lookAlikes = new Map();
      items.forEach((candidate, index) => {
        baseKeys[index] = baseKeyOf(candidate);
        const key = scopeKey(candidate.id, baseKeys[index]);
        const list = lookAlikes!.get(key);
        if (list) list.push(index);
        else lookAlikes!.set(key, [index]);
      });
    }
    const list = lookAlikes.get(scopeKey(itemId, base));
    if (!list) return 0;
    let low = 0;
    let high = list.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (list[mid] < itemIndex) low = mid + 1;
      else high = mid;
    }
    return low;
  };

  return (finding) => {
    const item = items[finding.itemIndex];
    const itemId = finding.itemId ?? item?.id;
    const idCount = itemId ? (idCounts.get(itemId) ?? 0) : 0;
    let identity: string;
    if (itemId && idCount === 1) {
      identity = `id:${itemId}`;
    } else if (item) {
      const base = baseKeyOf(item);
      const occurrence = occurrenceBefore(itemId, base, finding.itemIndex);
      // Preserve the existing stable-ID fingerprint for the first occurrence so adding a malformed
      // duplicate ID does not make every prior finding appear new. Later occurrences include their
      // metadata and ordinal so they cannot collapse into the first item's baseline fingerprint.
      const firstIndex = itemId ? firstIdIndex.get(itemId) : undefined;
      const firstIdOccurrence =
        itemId && (firstIndex === undefined || firstIndex >= finding.itemIndex);
      identity = firstIdOccurrence
        ? `id:${itemId}`
        : `composite:${itemId ? `id:${itemId}\u0000` : ""}${base}\u0000${occurrence}`;
    } else {
      identity = itemId ? `id:${itemId}` : `index:${finding.itemIndex}`;
    }
    return createHash("sha256")
      .update(`vaultlint/v1\u0000${finding.ruleId}\u0000${identity}`)
      .digest("hex");
  };
}

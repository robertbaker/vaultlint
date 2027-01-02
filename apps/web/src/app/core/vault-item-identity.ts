import { buildAiItemRefs } from "@vaultlint/ai";
import {
  buildVaultItemRefs,
  getUriString,
  type VaultData,
  type VaultItem,
} from "@vaultlint/vault-schema";

/** A compact in-memory identity check; do not retain serialized vault secrets in findings. */
export function fingerprintItem(item: VaultItem): string {
  const serialized = JSON.stringify(item);
  let hash = 0xcbf29ce484222325n;
  const mask = 0xffffffffffffffffn;
  for (let index = 0; index < serialized.length; index++) {
    hash = ((hash ^ BigInt(serialized.charCodeAt(index))) * 0x100000001b3n) & mask;
  }
  return hash.toString(16).padStart(16, "0");
}

/** Local references account for missing and duplicate IDs. */
export function keyedItems(data: VaultData): Map<string, VaultItem> {
  return new Map(buildVaultItemRefs(data).map((ref, index) => [ref, data.items[index]] as const));
}

/** AI references follow the provider's reference convention. */
export function aiKeyedItems(data: VaultData): Map<string, VaultItem> {
  return new Map(buildAiItemRefs(data).map((ref, index) => [ref, data.items[index]] as const));
}

interface FindingIdentity {
  itemIndex: number;
  itemId?: string;
  itemName: string;
  itemFingerprint?: string;
}

/** Locate the original item after edits or reordering, checking the URI when supplied. */
export function locateFindingItem(data: VaultData, finding: FindingIdentity, uri?: string): number {
  const matches = (item: VaultItem | undefined): boolean => {
    if (!item) return false;
    if (finding.itemFingerprint !== undefined && fingerprintItem(item) !== finding.itemFingerprint)
      return false;
    if (
      finding.itemId
        ? item.id !== finding.itemId
        : item.id || (item.name || "Unnamed") !== finding.itemName
    )
      return false;
    return (
      uri === undefined || (item.login?.uris ?? []).some((entry) => getUriString(entry) === uri)
    );
  };
  return matches(data.items[finding.itemIndex]) ? finding.itemIndex : data.items.findIndex(matches);
}

/** Preserve the list reference when no findings need updating. */
export function remapFindings<T extends FindingIdentity>(
  list: T[],
  data: VaultData,
  uriOf: (finding: T) => string | undefined,
): T[] {
  let changed = false;
  const next = list.flatMap((finding) => {
    const index = locateFindingItem(data, finding, uriOf(finding));
    if (index < 0) {
      changed = true;
      return [];
    }
    if (index !== finding.itemIndex) {
      changed = true;
      return [{ ...finding, itemIndex: index }];
    }
    return [finding];
  });
  return changed ? next : list;
}

/** Only byte-identical items can safely receive an in-flight AI result. */
export function unchangedAiItemIds(original: VaultData, latest: VaultData): Set<string> {
  const latestById = aiKeyedItems(latest);
  return new Set(
    [...aiKeyedItems(original)].flatMap(([id, item]) => {
      const latestItem = latestById.get(id);
      return latestItem && JSON.stringify(item) === JSON.stringify(latestItem) ? [id] : [];
    }),
  );
}

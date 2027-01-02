import { getUriString, hasFidoCredentials } from "@vaultlint/vault-schema";

import type { CliStyle } from "./cliUi";
import { findDuplicateGroups } from "./duplicateService";
import {
  findMalformedUris,
  findReusedPasswordGroups,
  isWeakPassword,
  type VaultData,
  type VaultItem,
} from "./vaultService";

export type VaultFilterType =
  | "weak"
  | "reused"
  | "duplicate"
  | "fido"
  | "totp"
  | "malformed-uri"
  | "no-uri";

export function getItemIssueBadges(
  item: VaultItem,
  reusedSet: Set<VaultItem>,
  duplicateSet: Set<VaultItem>,
  malformedSet: Set<VaultItem>,
  style: CliStyle,
): string {
  const badges: string[] = [];
  if (item.login?.password && isWeakPassword(item.login.password)) {
    badges.push(style.yellow("WEAK"));
  }
  if (reusedSet.has(item)) {
    badges.push(style.yellow("REUSED"));
  }
  if (duplicateSet.has(item)) {
    badges.push(style.cyan("DUP"));
  }
  if (malformedSet.has(item)) {
    badges.push(style.red("BAD-URI"));
  }
  if (hasFidoCredentials(item)) {
    badges.push(style.green("FIDO"));
  }
  if (item.login?.totp) {
    badges.push(style.blue("TOTP"));
  }
  return badges.length > 0 ? badges.join(" ") : style.dim("OK");
}

/** Filter and search vault items for `--list`, `--search`, or `--filter`. */
export function filterVaultItems(
  vaultData: VaultData,
  search?: string,
  filter?: VaultFilterType,
): {
  items: VaultItem[];
  reusedSet: Set<VaultItem>;
  duplicateSet: Set<VaultItem>;
  malformedSet: Set<VaultItem>;
} {
  const reusedSet = new Set<VaultItem>();
  for (const g of findReusedPasswordGroups(vaultData)) {
    for (const item of g.items) reusedSet.add(item);
  }

  const duplicateSet = new Set<VaultItem>();
  for (const g of findDuplicateGroups(vaultData)) {
    for (const item of g.items) duplicateSet.add(item);
  }

  const malformedSet = new Set<VaultItem>();
  for (const issue of findMalformedUris(vaultData)) {
    malformedSet.add(issue.item);
  }

  const query = search?.trim().toLowerCase();
  const items = vaultData.items.filter((item) => {
    if (filter === "weak" && !(item.login?.password && isWeakPassword(item.login.password))) {
      return false;
    }
    if (filter === "reused" && !reusedSet.has(item)) return false;
    if (filter === "duplicate" && !duplicateSet.has(item)) return false;
    if (filter === "malformed-uri" && !malformedSet.has(item)) return false;
    if (filter === "no-uri" && (item.login?.uris?.length ?? 0) > 0) return false;
    if (filter === "fido" && !hasFidoCredentials(item)) return false;
    if (filter === "totp" && !item.login?.totp) return false;

    if (query) {
      const nameMatch = (item.name ?? "").toLowerCase().includes(query);
      const userMatch = (item.login?.username ?? "").toLowerCase().includes(query);
      const uriMatch = (item.login?.uris ?? []).some((u) =>
        getUriString(u).toLowerCase().includes(query),
      );
      return nameMatch || userMatch || uriMatch;
    }
    return true;
  });

  return { items, reusedSet, duplicateSet, malformedSet };
}

import fs from "fs";

import { importAegisFidoKeys } from "@vaultlint/vault-ops";
import type { VaultData, VaultItem } from "@vaultlint/vault-schema";

import { readUtf8Text } from "./safeWrite";

export interface AegisFidoEntry {
  username?: string;
  fido2Credentials?: unknown;
  [key: string]: unknown;
}

/** Import FIDO keys from an unencrypted Aegis JSON export. */
export async function importFidoKeys(
  aegisFilePath: string,
): Promise<AegisFidoEntry[] | Record<string, unknown>> {
  if (!fs.existsSync(aegisFilePath)) {
    throw new Error(`Aegis export file not found: ${aegisFilePath}`);
  }
  let aegisData: unknown;
  try {
    aegisData = JSON.parse(readUtf8Text(aegisFilePath));
  } catch {
    // Parser diagnostics may echo credential/FIDO material from the malformed input.
    throw new Error(`Could not parse Aegis export "${aegisFilePath}": invalid JSON.`);
  }
  if (!aegisData || typeof aegisData !== "object" || Array.isArray(aegisData)) {
    throw new Error(`Aegis export "${aegisFilePath}" must be a JSON object.`);
  }
  const fidoKeys = (aegisData as Record<string, unknown>)["fidoKeys"];
  if (fidoKeys === undefined) return [];
  if (Array.isArray(fidoKeys)) {
    if (
      fidoKeys.every(
        (entry) => entry !== null && typeof entry === "object" && !Array.isArray(entry),
      )
    ) {
      return fidoKeys as AegisFidoEntry[];
    }
  } else if (fidoKeys !== null && typeof fidoKeys === "object") {
    return fidoKeys as Record<string, unknown>;
  }
  throw new Error(
    `Aegis export "${aegisFilePath}" has an invalid "fidoKeys" value; expected an array or object.`,
  );
}

/**
 * Replace existing FIDO keys in the vault or add them if not yet present. Supports both map format
 * ({ [itemId]: fidoKey }) and Aegis array format ([{ itemId?, username, fido2Credentials }]).
 * Delegates to the shared `importAegisFidoKeys`, so array entries match by item ID first, then by a
 * unique (case-insensitive) username; a username shared by several items is skipped rather than
 * attaching the key to whichever item happens to come first.
 */
export function replaceExistingFidoKeys(
  newFidoKeys: Record<string, unknown> | AegisFidoEntry[],
  vaultData: VaultData,
): number {
  return importAegisFidoKeys(vaultData, { fidoKeys: newFidoKeys });
}

/** Find the corresponding vault entry for the given FIDO key based on username. */
export function findVaultEntry(
  fidoKey: AegisFidoEntry,
  vaultData: VaultData,
): VaultItem | undefined {
  if (!fidoKey.username) return undefined;
  return vaultData.items.find((item) => item.login?.username === fidoKey.username);
}

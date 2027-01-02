import type { VaultData } from "@vaultlint/vault-schema";

/** Merge vault-local folders and collections, returning IDs for incoming item references. */
export function mergeMigrationContainers(
  merged: VaultData,
  incoming: VaultData,
): {
  folderIdMap: Map<string, string>;
  collectionIdMap: Map<string, string>;
} {
  const usedFolderIds = new Set((merged.folders ?? []).map((folder) => folder.id));
  const folderIdMap = new Map<string, string>();
  for (const folder of incoming.folders ?? []) {
    // Reuse an existing folder with the same name instead of creating a duplicate.
    const sameName = merged.folders?.find((candidate) => candidate.name === folder.name);
    if (sameName) {
      folderIdMap.set(folder.id, sameName.id);
      continue;
    }
    if (usedFolderIds.has(folder.id)) {
      const existing = merged.folders?.find((candidate) => candidate.id === folder.id);
      if (existing?.name === folder.name) folderIdMap.set(folder.id, folder.id);
      else {
        let nextId = `migration-${folder.id}`;
        let suffix = 2;
        while (usedFolderIds.has(nextId)) nextId = `migration-${folder.id}-${suffix++}`;
        folderIdMap.set(folder.id, nextId);
        usedFolderIds.add(nextId);
        merged.folders = [...(merged.folders ?? []), { ...folder, id: nextId }];
      }
    } else {
      usedFolderIds.add(folder.id);
      folderIdMap.set(folder.id, folder.id);
      merged.folders = [...(merged.folders ?? []), structuredClone(folder)];
    }
  }
  const collectionIdMap = mergeMigrationCollections(merged, incoming);
  return { folderIdMap, collectionIdMap };
}

/** Resolve incoming collection IDs against the current collection list and append new entries. */
export function mergeMigrationCollections(
  merged: Pick<VaultData, "collections">,
  incoming: Pick<VaultData, "collections">,
): Map<string, string> {
  const collections = [...(merged.collections ?? [])];
  const collectionsById = new Map<string, (typeof collections)[number]>();
  for (const collection of collections) {
    if (!collectionsById.has(collection.id)) collectionsById.set(collection.id, collection);
  }
  const collectionIdMap = new Map<string, string>();
  for (const collection of incoming.collections ?? []) {
    const existing = collectionsById.get(collection.id);
    if (existing?.name === collection.name) {
      collectionIdMap.set(collection.id, collection.id);
      continue;
    }
    let id = collection.id;
    if (existing) {
      const base = `migration-${id}`;
      id = base;
      let suffix = 2;
      while (collectionsById.has(id)) id = `${base}-${suffix++}`;
    }
    const imported = { ...structuredClone(collection), id };
    collectionIdMap.set(collection.id, id);
    collectionsById.set(id, imported);
    collections.push(imported);
  }
  if (collections.length !== (merged.collections?.length ?? 0)) merged.collections = collections;
  return collectionIdMap;
}

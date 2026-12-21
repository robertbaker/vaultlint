import {
  getUriString,
  inferItemType,
  type VaultData,
  type VaultItem,
} from "@vaultlint/vault-schema";

export interface VaultMigrationMatch {
  currentIndex: number;
  incomingIndex: number;
  currentName: string;
  incomingName: string;
  conflicts: string[];
  confidence: "high" | "medium" | "low";
  reasons: string[];
}

export interface VaultMigrationCandidate extends VaultMigrationMatch {}

export interface VaultMigrationPreview {
  currentCount: number;
  incomingCount: number;
  additions: VaultItem[];
  additionIndices: number[];
  matches: VaultMigrationMatch[];
  candidates: VaultMigrationCandidate[];
}

export type MigrationConflictPreference = "current" | "incoming";

export interface VaultMigrationOptions {
  mergeCandidateIndices?: number[];
  fieldChoices?: Record<number, Partial<Record<string, MigrationConflictPreference>>>;
  defaultPreference?: MigrationConflictPreference;
}

function resolveSelectedCandidateIndices(
  preview: VaultMigrationPreview,
  requestedIndices: readonly number[] | undefined,
): Set<number> {
  const requested = new Set(requestedIndices ?? []);
  const usedCurrentIndices = new Set<number>();
  const selected = new Set<number>();
  for (const candidate of preview.candidates) {
    if (!requested.has(candidate.incomingIndex) || usedCurrentIndices.has(candidate.currentIndex)) {
      continue;
    }
    selected.add(candidate.incomingIndex);
    usedCurrentIndices.add(candidate.currentIndex);
  }
  return selected;
}

export interface VaultMigrationDecisionReport {
  schemaVersion: 1;
  summary: {
    incomingItems: number;
    highConfidenceMatches: number;
    reviewCandidates: number;
    candidatesMerged: number;
    itemsAdded: number;
    conflicts: number;
  };
  decisions: Array<{
    incomingIndex: number;
    existingIndex?: number;
    action: "added" | "matched" | "merged-candidate" | "candidate-added";
    confidence?: "high" | "medium" | "low";
    matchReasons?: string[];
    conflictingFields?: string[];
    fieldChoices?: Record<string, MigrationConflictPreference>;
  }>;
}

function norm(value: string | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

const migrationItemType = inferItemType;

function primaryDomain(item: VaultItem): string {
  const uri = getUriString(item.login?.uris?.[0]);
  try {
    return new URL(uri.includes("://") ? uri : `https://${uri}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function classifyMatch(
  current: VaultItem,
  incoming: VaultItem,
): { confidence: "high" | "medium"; reasons: string[] } | null {
  if (migrationItemType(current) !== migrationItemType(incoming)) return null;

  const currentName = norm(current.name);
  const incomingName = norm(incoming.name);
  const currentUser = norm(current.login?.username);
  const incomingUser = norm(incoming.login?.username);
  const currentDomain = primaryDomain(current);
  const incomingDomain = primaryDomain(incoming);
  if (currentName && currentName === incomingName && currentUser && currentUser === incomingUser) {
    return { confidence: "high", reasons: ["same normalized name and username"] };
  }
  if (
    currentUser &&
    currentUser === incomingUser &&
    currentDomain &&
    currentDomain === incomingDomain
  ) {
    return { confidence: "high", reasons: ["same username and site hostname"] };
  }
  if (
    currentName &&
    currentName === incomingName &&
    currentDomain &&
    currentDomain === incomingDomain &&
    (!currentUser || !incomingUser || currentUser === incomingUser)
  ) {
    return { confidence: "medium", reasons: ["same normalized name and site hostname"] };
  }
  return null;
}

type FolderNameResolver = (item: VaultItem) => string | null | undefined;

function folderNameResolver(vault: VaultData): FolderNameResolver {
  const names = new Map((vault.folders ?? []).map((folder) => [folder.id, folder.name]));
  return (item) =>
    item.folderId === undefined
      ? undefined
      : item.folderId
        ? (names.get(item.folderId) ?? item.folderId)
        : null;
}

function itemConflicts(
  current: VaultItem,
  incoming: VaultItem,
  currentFolder: FolderNameResolver,
  incomingFolder: FolderNameResolver,
): string[] {
  const fields: Array<[string, unknown, unknown]> = [
    ["name", current.name, incoming.name],
    ["type", current.type, incoming.type],
    // Folder IDs are vault-local; compare names so identical folders do not look like conflicts.
    ["folder", currentFolder(current), incomingFolder(incoming)],
    ["collections", current.collectionIds, incoming.collectionIds],
    ["favorite", current.favorite, incoming.favorite],
    ["username", current.login?.username, incoming.login?.username],
    ["password", current.login?.password, incoming.login?.password],
    ["TOTP", current.login?.totp, incoming.login?.totp],
    [
      "passkeys",
      { fido: current.login?.fido, fido2Credentials: current.login?.fido2Credentials },
      { fido: incoming.login?.fido, fido2Credentials: incoming.login?.fido2Credentials },
    ],
    ["notes", current.notes, incoming.notes],
    ["URIs", current.login?.uris, incoming.login?.uris],
    ["custom fields", current.fields, incoming.fields],
    ["card", current.card, incoming.card],
    ["identity", current.identity, incoming.identity],
    ["password history", current.passwordHistory, incoming.passwordHistory],
    ["secure note type", current.secureNote, incoming.secureNote],
  ];
  return fields
    .filter(
      (entry) =>
        entry[1] !== undefined &&
        entry[2] !== undefined &&
        JSON.stringify(entry[1]) !== JSON.stringify(entry[2]),
    )
    .map((entry) => entry[0]);
}

/** Compare an incoming export to the current vault without changing either input. */
export function previewVaultMigration(
  current: VaultData,
  incoming: VaultData,
): VaultMigrationPreview {
  const currentFolder = folderNameResolver(current);
  const incomingFolder = folderNameResolver(incoming);
  const used = new Set<number>();
  const additions: VaultItem[] = [];
  const additionIndices: number[] = [];
  const matches: VaultMigrationMatch[] = [];
  const candidates: VaultMigrationCandidate[] = [];

  // Index the current vault by every key classifyMatch can match on, so each incoming item only
  // examines plausible candidates instead of the whole vault (previously O(current x incoming)).
  const featuresOf = (item: VaultItem) => ({
    type: String(migrationItemType(item)),
    name: norm(item.name),
    user: norm(item.login?.username),
    domain: primaryDomain(item),
  });
  const keyNameUser = (f: ReturnType<typeof featuresOf>) =>
    f.name && f.user ? `${f.type}\u0000${f.name}\u0000${f.user}` : undefined;
  const keyUserDomain = (f: ReturnType<typeof featuresOf>) =>
    f.user && f.domain ? `${f.type}\u0000${f.user}\u0000${f.domain}` : undefined;
  const keyNameDomain = (f: ReturnType<typeof featuresOf>) =>
    f.name && f.domain ? `${f.type}\u0000${f.name}\u0000${f.domain}` : undefined;
  const nameUserIndex = new Map<string, number[]>();
  const userDomainIndex = new Map<string, number[]>();
  const nameDomainIndex = new Map<string, number[]>();
  const idIndex = new Map<string, number[]>();
  const addTo = (map: Map<string, number[]>, key: string | undefined, index: number) => {
    if (key === undefined) return;
    const list = map.get(key);
    if (list) list.push(index);
    else map.set(key, [index]);
  };
  current.items.forEach((existing, currentIndex) => {
    const features = featuresOf(existing);
    addTo(nameUserIndex, keyNameUser(features), currentIndex);
    addTo(userDomainIndex, keyUserDomain(features), currentIndex);
    addTo(nameDomainIndex, keyNameDomain(features), currentIndex);
    addTo(idIndex, existing.id || undefined, currentIndex);
  });

  incoming.items.forEach((item, incomingIndex) => {
    type CandidateHit = {
      existing: VaultItem;
      currentIndex: number;
      classification: { confidence: "high" | "medium"; reasons: string[] } | null;
    };
    const incomingFeatures = featuresOf(item);
    const possible = new Set<number>();
    for (const [map, key] of [
      [nameUserIndex, keyNameUser(incomingFeatures)],
      [userDomainIndex, keyUserDomain(incomingFeatures)],
      [nameDomainIndex, keyNameDomain(incomingFeatures)],
    ] as const) {
      for (const index of (key !== undefined && map.get(key)) || []) possible.add(index);
    }
    const scored: CandidateHit[] = [...possible]
      .sort((a, b) => a - b)
      .map((currentIndex) => ({
        existing: current.items[currentIndex],
        currentIndex,
        classification: classifyMatch(current.items[currentIndex], item),
      }))
      .filter((entry) => entry.classification && !used.has(entry.currentIndex));
    const highMatches = scored.filter((entry) => entry.classification?.confidence === "high");
    const mediumMatches = scored.filter((entry) => entry.classification?.confidence === "medium");
    // Positional IDs (e.g. "roboform-1") repeat across unrelated exports: like classifyMatch, never
    // pair items of different types on an ID alone.
    const exactIdMatches: CandidateHit[] = (item.id ? (idIndex.get(item.id) ?? []) : [])
      .filter(
        (currentIndex) =>
          !used.has(currentIndex) &&
          migrationItemType(current.items[currentIndex]) === migrationItemType(item),
      )
      .map((currentIndex) => ({
        existing: current.items[currentIndex],
        currentIndex,
        classification: null,
      }));

    const addRecord = (
      target: VaultMigrationMatch[],
      existing: VaultItem,
      currentIndex: number,
      confidence: VaultMigrationMatch["confidence"],
      reasons: string[],
    ) =>
      target.push({
        currentIndex,
        incomingIndex,
        currentName: existing.name || "(Unnamed)",
        incomingName: item.name || "(Unnamed)",
        conflicts: itemConflicts(existing, item, currentFolder, incomingFolder),
        confidence,
        reasons,
      });

    if (highMatches.length === 1) {
      const hit = highMatches[0];
      used.add(hit.currentIndex);
      addRecord(matches, hit.existing, hit.currentIndex, "high", hit.classification!.reasons);
      return;
    }
    const candidate =
      highMatches.length > 1 ? highMatches : mediumMatches.length ? mediumMatches : exactIdMatches;
    if (candidate.length > 0) {
      const hit = candidate[0];
      const classification =
        "classification" in hit ? (hit as (typeof scored)[number]).classification : null;
      const ambiguous =
        highMatches.length > 1 || mediumMatches.length > 1 || exactIdMatches.length > 1;
      const confidence = ambiguous ? "low" : (classification?.confidence ?? "low");
      const reasons = ambiguous
        ? [`ambiguous: ${candidate.length} possible existing entries`]
        : (classification?.reasons ?? ["same provider item ID; account fields differ"]);
      addRecord(candidates, hit.existing, hit.currentIndex, confidence, reasons);
      additions.push(structuredClone(item));
      additionIndices.push(incomingIndex);
      return;
    }
    additions.push(structuredClone(item));
    additionIndices.push(incomingIndex);
  });
  return {
    currentCount: current.items.length,
    incomingCount: incoming.items.length,
    additions,
    additionIndices,
    matches,
    candidates,
  };
}

/** Add only entries without an identity match; existing records remain untouched. */
export function mergeVaultMigration(
  current: VaultData,
  incoming: VaultData,
  optionsOrPreference: MigrationConflictPreference | VaultMigrationOptions = "current",
): VaultData {
  const preview = previewVaultMigration(current, incoming);
  const options =
    typeof optionsOrPreference === "string"
      ? { defaultPreference: optionsOrPreference }
      : optionsOrPreference;
  const merged = structuredClone(current);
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
  const usedCollectionIds = new Set((merged.collections ?? []).map((collection) => collection.id));
  const collectionIdMap = new Map<string, string>();
  for (const collection of incoming.collections ?? []) {
    if (usedCollectionIds.has(collection.id)) {
      const existing = merged.collections?.find((candidate) => candidate.id === collection.id);
      if (existing?.name === collection.name) collectionIdMap.set(collection.id, collection.id);
      else {
        let nextId = `migration-${collection.id}`;
        let suffix = 2;
        while (usedCollectionIds.has(nextId)) nextId = `migration-${collection.id}-${suffix++}`;
        collectionIdMap.set(collection.id, nextId);
        usedCollectionIds.add(nextId);
        merged.collections = [...(merged.collections ?? []), { ...collection, id: nextId }];
      }
    } else {
      usedCollectionIds.add(collection.id);
      collectionIdMap.set(collection.id, collection.id);
      merged.collections = [...(merged.collections ?? []), structuredClone(collection)];
    }
  }
  const selectedCandidateIndices = resolveSelectedCandidateIndices(
    preview,
    options.mergeCandidateIndices,
  );
  const selectedMatches = [
    ...preview.matches,
    ...preview.candidates.filter((candidate) =>
      selectedCandidateIndices.has(candidate.incomingIndex),
    ),
  ];
  const incomingChoice = (match: VaultMigrationMatch, field: string) =>
    options.fieldChoices?.[match.incomingIndex]?.[field] ?? options.defaultPreference ?? "current";
  for (const match of selectedMatches) {
    const target = merged.items[match.currentIndex];
    const source = incoming.items[match.incomingIndex];
    if (target.name === undefined && source.name !== undefined) target.name = source.name;
    if (target.notes === undefined && source.notes !== undefined) target.notes = source.notes;
    if (target.fields === undefined && source.fields !== undefined) {
      target.fields = structuredClone(source.fields);
    }
    if (target.type === undefined && source.type !== undefined) target.type = source.type;
    if (target.favorite === undefined && source.favorite !== undefined)
      target.favorite = source.favorite;
    if (target.card === undefined && source.card !== undefined)
      target.card = structuredClone(source.card);
    if (target.identity === undefined && source.identity !== undefined)
      target.identity = structuredClone(source.identity);
    if (target.passwordHistory === undefined && source.passwordHistory !== undefined) {
      target.passwordHistory = structuredClone(source.passwordHistory);
    }
    if (target.secureNote === undefined && source.secureNote !== undefined) {
      target.secureNote = structuredClone(source.secureNote);
    }
    if (target.folderId === undefined && source.folderId !== undefined) {
      target.folderId = source.folderId
        ? (folderIdMap.get(source.folderId) ?? source.folderId)
        : source.folderId;
    }
    if (!target.login && source.login) target.login = {};
    if (target.login && source.login) {
      if (target.login.username === undefined && source.login.username !== undefined)
        target.login.username = source.login.username;
      if (target.login.password === undefined && source.login.password !== undefined)
        target.login.password = source.login.password;
      if (target.login.totp === undefined && source.login.totp !== undefined)
        target.login.totp = source.login.totp;
      if (target.login.fido === undefined && source.login.fido !== undefined)
        target.login.fido = structuredClone(source.login.fido);
      if (
        target.login.fido2Credentials === undefined &&
        source.login.fido2Credentials !== undefined
      ) {
        target.login.fido2Credentials = structuredClone(source.login.fido2Credentials);
      }
      if (target.login.uris === undefined && source.login.uris !== undefined) {
        target.login.uris = structuredClone(source.login.uris);
      }
    }
    if (source.collectionIds?.length) {
      const importedIds = source.collectionIds.map((id) =>
        id ? (collectionIdMap.get(id) ?? id) : id,
      );
      if (target.collectionIds === undefined) target.collectionIds = importedIds;
    }
    const currentPassword = target.login?.password;
    for (const field of match.conflicts) {
      if (incomingChoice(match, field) === "incoming") {
        if (field === "name") target.name = source.name;
        else if (field === "type") target.type = source.type;
        else if (field === "folder") {
          target.folderId = source.folderId
            ? (folderIdMap.get(source.folderId) ?? source.folderId)
            : source.folderId;
        } else if (field === "favorite") target.favorite = source.favorite;
        else if (field === "collections") {
          target.collectionIds = source.collectionIds?.map((id) =>
            id ? (collectionIdMap.get(id) ?? id) : id,
          );
        } else if (field === "notes") target.notes = source.notes;
        else if (field === "custom fields") target.fields = structuredClone(source.fields);
        else if (field === "card") target.card = structuredClone(source.card);
        else if (field === "identity") target.identity = structuredClone(source.identity);
        else if (field === "password history") {
          target.passwordHistory = structuredClone(source.passwordHistory);
        } else if (field === "secure note type") {
          target.secureNote = structuredClone(source.secureNote);
        } else if (field === "TOTP") {
          target.login ??= {};
          target.login.totp = source.login?.totp;
        } else if (field === "passkeys") {
          target.login ??= {};
          target.login.fido = structuredClone(source.login?.fido);
          target.login.fido2Credentials = structuredClone(source.login?.fido2Credentials);
        } else if (field === "URIs") {
          target.login ??= {};
          target.login.uris = structuredClone(source.login?.uris);
        } else if (field === "username" || field === "password") {
          target.login ??= {};
          target.login[field] = source.login?.[field];
        }
      }
    }
    if (match.conflicts.includes("password")) {
      // Whichever side lost may still be the working password somewhere: keep it in history.
      const keptCurrent = target.login?.password === currentPassword;
      const losing = keptCurrent ? source.login?.password : currentPassword;
      const losingDate = keptCurrent
        ? (source.revisionDate ?? source.lastModified ?? null)
        : (target.revisionDate ?? target.lastModified ?? null);
      if (losing && !target.passwordHistory?.some((entry) => entry.password === losing)) {
        target.passwordHistory = [
          { password: losing, lastUsedDate: losingDate },
          ...(target.passwordHistory ?? []),
        ];
      }
    }
  }
  const items = preview.additions.filter(
    (_, index) => !selectedCandidateIndices.has(preview.additionIndices[index]),
  );
  const usedItemIds = new Set(merged.items.flatMap((item) => (item.id ? [item.id] : [])));

  for (const item of items) {
    if (item.id && usedItemIds.has(item.id)) {
      const base = `migration-${item.id}`;
      let nextId = base;
      let suffix = 2;
      while (usedItemIds.has(nextId)) nextId = `${base}-${suffix++}`;
      item.id = nextId;
    }
    if (item.id) usedItemIds.add(item.id);
    if (item.folderId) item.folderId = folderIdMap.get(item.folderId) ?? item.folderId;
    if (item.collectionIds) {
      item.collectionIds = item.collectionIds.map((id) =>
        id ? (collectionIdMap.get(id) ?? id) : id,
      );
    }
  }
  merged.items = [...merged.items, ...items];
  return merged;
}

/** Create an audit record without item names, IDs, usernames, URLs, notes, or credential values. */
export function buildVaultMigrationDecisionReport(
  preview: VaultMigrationPreview,
  options: VaultMigrationOptions = {},
): VaultMigrationDecisionReport {
  const mergedCandidates = resolveSelectedCandidateIndices(preview, options.mergeCandidateIndices);
  const candidateIncomingIndices = new Set(
    preview.candidates.map((candidate) => candidate.incomingIndex),
  );
  const choiceFor = (match: VaultMigrationMatch) =>
    Object.fromEntries(
      match.conflicts.map((field) => [
        field,
        options.fieldChoices?.[match.incomingIndex]?.[field] ??
          options.defaultPreference ??
          "current",
      ]),
    );
  const decisions: VaultMigrationDecisionReport["decisions"] = [
    ...preview.matches.map((match) => ({
      incomingIndex: match.incomingIndex,
      existingIndex: match.currentIndex,
      action: "matched" as const,
      confidence: match.confidence,
      matchReasons: match.reasons,
      conflictingFields: match.conflicts,
      ...(match.conflicts.length ? { fieldChoices: choiceFor(match) } : {}),
    })),
    ...preview.candidates.map((candidate) => ({
      incomingIndex: candidate.incomingIndex,
      existingIndex: candidate.currentIndex,
      action: mergedCandidates.has(candidate.incomingIndex)
        ? ("merged-candidate" as const)
        : ("candidate-added" as const),
      confidence: candidate.confidence,
      matchReasons: candidate.reasons,
      conflictingFields: candidate.conflicts,
      ...(candidate.conflicts.length && mergedCandidates.has(candidate.incomingIndex)
        ? { fieldChoices: choiceFor(candidate) }
        : {}),
    })),
    ...preview.additionIndices
      .filter((index) => !candidateIncomingIndices.has(index))
      .map((incomingIndex) => ({ incomingIndex, action: "added" as const })),
  ].sort((left, right) => left.incomingIndex - right.incomingIndex);
  const candidatesMerged = preview.candidates.filter((candidate) =>
    mergedCandidates.has(candidate.incomingIndex),
  );
  return {
    schemaVersion: 1,
    summary: {
      incomingItems: preview.incomingCount,
      highConfidenceMatches: preview.matches.length,
      reviewCandidates: preview.candidates.length,
      candidatesMerged: candidatesMerged.length,
      itemsAdded: preview.additions.length - candidatesMerged.length,
      conflicts:
        preview.matches.reduce((sum, match) => sum + match.conflicts.length, 0) +
        candidatesMerged.reduce((sum, match) => sum + match.conflicts.length, 0),
    },
    decisions,
  };
}

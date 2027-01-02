import type { RowSelectionState } from "@tanstack/angular-table";

import type { ExplorerRow } from "../../core/vault.models";

/** Tracks selections across row changes, including positional keys for items without IDs. */
export class ExplorerSelection {
  private previousRows: ExplorerRow[] = [];
  private readonly snapshots = new Map<string, string>();

  clearSnapshots(): void {
    this.snapshots.clear();
  }

  /** Returns a replacement selection only when a selected row is no longer valid. */
  reconcile(rows: ExplorerRow[], selection: RowSelectionState): RowSelectionState | null {
    const previous = new Map(this.previousRows.map((row) => [row.key, row]));
    const current = new Map(rows.map((row) => [row.key, row]));
    const next = { ...selection };
    let changed = false;
    for (const [key, selected] of Object.entries(selection)) {
      if (!selected) {
        this.snapshots.delete(key);
        continue;
      }
      if (!this.snapshots.has(key)) {
        const source = previous.get(key) ?? current.get(key);
        if (source && (!source.item.id || source.key.startsWith("index:"))) {
          this.snapshots.set(key, JSON.stringify(source.item));
        }
      }
      const snapshot = this.snapshots.get(key);
      const row = current.get(key);
      // A removed row must not regain its selection if it later reappears.
      if (!row || (snapshot !== undefined && JSON.stringify(row.item) !== snapshot)) {
        delete next[key];
        this.snapshots.delete(key);
        changed = true;
      }
    }
    for (const key of this.snapshots.keys()) {
      if (!selection[key]) this.snapshots.delete(key);
    }
    this.previousRows = rows;
    return changed ? next : null;
  }
}

/** Resolve selected table keys to the current vault indices. */
export function selectedExplorerIndices(
  rows: ExplorerRow[],
  selection: RowSelectionState,
): number[] {
  const keyToIndex = new Map(rows.map((row) => [row.key, row.index]));
  const indices: number[] = [];
  for (const [key, selected] of Object.entries(selection)) {
    if (selected && keyToIndex.has(key)) indices.push(keyToIndex.get(key)!);
  }
  return indices;
}

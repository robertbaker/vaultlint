import type { ExplorerRow } from "../../core/vault.models";
import { ExplorerSelection, selectedExplorerIndices } from "./explorer-selection";

function row(key: string, index: number, id?: string): ExplorerRow {
  return {
    key,
    index,
    item: { id, name: key },
    name: key,
    folderName: "",
    username: "",
    password: "",
    uris: [],
    itemType: 1,
    isMobileApp: false,
    isWeak: false,
    isReused: false,
    isDup: false,
    isBreached: false,
    hasFido: false,
    isFavorite: false,
  };
}

describe("explorer selection", () => {
  it("drops positional selection when the item changes", () => {
    const tracker = new ExplorerSelection();
    const initial = row("index:0", 0);
    tracker.reconcile([initial], {});
    tracker.reconcile([initial], { "index:0": true });
    const replacement = { ...initial, item: { name: "replacement" } };
    expect(tracker.reconcile([replacement], { "index:0": true })).toEqual({});
  });

  it.each(["duplicate", "index:1"])(
    "drops a positional selection when a different item with ID %s moves into its row",
    (id) => {
      const tracker = new ExplorerSelection();
      const initial = row("index:1", 1, id);
      const selection = { "index:1": true } as const;
      tracker.reconcile([initial], selection);
      const replacement = { ...initial, item: { id, name: "replacement" } };
      expect(tracker.reconcile([replacement], selection)).toEqual({});
    },
  );

  it("keeps ID-backed selection across edits and resolves current indices", () => {
    const tracker = new ExplorerSelection();
    const initial = row("a", 2, "a");
    tracker.reconcile([initial], { a: true });
    const edited = { ...initial, index: 0, item: { id: "a", name: "edited" } };
    expect(tracker.reconcile([edited], { a: true })).toBeNull();
    expect(selectedExplorerIndices([edited], { a: true, missing: true })).toEqual([0]);
  });

  it("drops removed selections before a filtered row can reappear", () => {
    const tracker = new ExplorerSelection();
    const initial = row("a", 0, "a");
    tracker.reconcile([initial], { a: true });
    expect(tracker.reconcile([], { a: true })).toEqual({});
    expect(tracker.reconcile([initial], {})).toBeNull();
  });
});

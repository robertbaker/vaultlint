import { TestBed } from "@angular/core/testing";
import type { VaultItem } from "@vaultlint/vault-schema";
import { describe, expect, it } from "vitest";

import type { DuplicateGroup } from "../../core/vault.models";
import { DuplicatesPanelComponent } from "./duplicates-panel.component";

function entry(index: number, extra: Partial<VaultItem>) {
  const item: VaultItem = {
    id: String(index),
    name: "Gamma",
    login: { username: "g", password: "x", uris: [] },
    ...extra,
  };
  return { item, index };
}

describe("DuplicatesPanelComponent", () => {
  it("shows the revision date of entries that only carry revisionDate", () => {
    // Merging picks the newest entry from lastModified ?? revisionDate, so the panel must show the
    // same date instead of "no date" for Bitwarden exports.
    const group: DuplicateGroup = {
      key: "gamma",
      name: "Gamma",
      items: [
        entry(0, { revisionDate: "2020-01-01T00:00:00.000Z" }),
        entry(1, { revisionDate: "2024-01-01T00:00:00.000Z" }),
        entry(2, {}),
      ],
      uris: [],
      conflicts: {
        hasDifferentUsernames: false,
        hasDifferentPasswords: false,
        hasDifferentSubdomains: false,
        hasConflictingSecondFactors: false,
        distinctUsernames: [],
        distinctHostnames: [],
      },
    };
    TestBed.configureTestingModule({ imports: [DuplicatesPanelComponent] });
    const fixture = TestBed.createComponent(DuplicatesPanelComponent);
    fixture.componentRef.setInput("groups", [group]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const text = root.textContent ?? "";
    const datetimes = [...root.querySelectorAll("time")].map((el) => el.getAttribute("datetime"));
    expect(datetimes).toContain("2020-01-01T00:00:00.000Z");
    expect(datetimes).toContain("2024-01-01T00:00:00.000Z");
    expect(text.match(/no date/g)).toHaveLength(1);
  });

  it("hides revealed passwords once the groups change, so shifted indices never unmask another item", () => {
    const conflicts = {
      hasDifferentUsernames: false,
      hasDifferentPasswords: false,
      hasDifferentSubdomains: false,
      hasConflictingSecondFactors: false,
      distinctUsernames: [],
      distinctHostnames: [],
    };
    const first: DuplicateGroup = {
      key: "a",
      name: "A",
      items: [entry(0, { login: { password: "first-secret" } }), entry(1, {})],
      uris: [],
      conflicts,
    };
    TestBed.configureTestingModule({ imports: [DuplicatesPanelComponent] });
    const fixture = TestBed.createComponent(DuplicatesPanelComponent);
    fixture.componentRef.setInput("groups", [first]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>("button[aria-label^='Show password']")!.click();
    fixture.detectChanges();
    expect(root.textContent).toContain("first-secret");

    // After a merge, a different item now sits at vault index 0.
    const shifted: DuplicateGroup = {
      key: "b",
      name: "B",
      items: [entry(0, { login: { password: "other-secret" } }), entry(1, {})],
      uris: [],
      conflicts,
    };
    fixture.componentRef.setInput("groups", [shifted]);
    fixture.detectChanges();
    expect(root.textContent).not.toContain("other-secret");
  });
});

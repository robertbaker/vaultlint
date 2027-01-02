import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";

import type { LintFinding } from "@vaultlint/vault-ops";

import { createFindingFingerprinter } from "../src/sarifIdentity";

function finding(itemIndex: number, itemId?: string): LintFinding {
  return {
    ruleId: "weak-password",
    severity: "warning",
    category: "security",
    message: "Weak password",
    itemIndex,
    itemId,
    itemName: "Example",
    fixable: false,
  };
}

describe("SARIF finding identities", () => {
  test("keeps the first duplicate ID compatible with an earlier unique ID", () => {
    const single = createFindingFingerprinter({ items: [{ id: "same", name: "Example" }] });
    const duplicate = createFindingFingerprinter({
      items: [
        { id: "same", name: "Example" },
        { id: "same", name: "Example" },
      ],
    });
    const expected = createHash("sha256")
      .update("vaultlint/v1\0weak-password\0id:same")
      .digest("hex");
    expect(single(finding(0, "same"))).toBe(expected);
    expect(duplicate(finding(0, "same"))).toBe(expected);
    expect(duplicate(finding(1, "same"))).not.toBe(expected);
  });

  test("distinguishes identical items without IDs by occurrence", () => {
    const fingerprint = createFindingFingerprinter({
      items: [{ name: "Example" }, { name: "Example" }],
    });
    expect(fingerprint(finding(0))).not.toBe(fingerprint(finding(1)));
    expect(fingerprint(finding(1))).toBe(fingerprint(finding(1)));
  });
});

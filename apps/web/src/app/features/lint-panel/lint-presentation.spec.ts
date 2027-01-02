import { lintVault, type LintFinding } from "@vaultlint/vault-ops";

import { groupLintFindings, lintStatus } from "./lint-presentation";

function finding(overrides: Partial<LintFinding>): LintFinding {
  return {
    ruleId: "weak-password",
    severity: "hint",
    category: "security",
    message: "Example",
    itemIndex: 0,
    itemName: "Example",
    fixable: false,
    ...overrides,
  };
}

describe("lint presentation", () => {
  it("groups findings by rule and prioritizes severity and safe fixes", () => {
    const groups = groupLintFindings([
      finding({ ruleId: "missing-uri", severity: "warning" }),
      finding({ severity: "hint", fixable: "unsafe" }),
      finding({ severity: "error", fixable: "safe" }),
      finding({ severity: "warning", fixable: "unsafe" }),
    ]);
    expect(groups.map((group) => group.ruleId)).toEqual(["weak-password", "missing-uri"]);
    expect(groups[0]).toMatchObject({ severity: "error", fixable: "safe" });
    expect(groups[0].findings).toHaveLength(3);
  });

  it("summarizes the highest severity and fix count", () => {
    const result = lintVault({ items: [] });
    expect(lintStatus(result).title).toBe("All checks passed");
    result.counts = { ...result.counts, total: 2, error: 1, warning: 1, fixableSafe: 1 };
    expect(lintStatus(result)).toMatchObject({
      tone: "danger",
      detail: "2 findings, 1 can be fixed automatically.",
    });
  });
});

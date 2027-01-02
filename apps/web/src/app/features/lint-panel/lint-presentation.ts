import {
  LINT_RULE_MAP,
  type ActiveLintSeverity,
  type LintFinding,
  type LintFixMode,
  type LintResult,
  type LintRuleId,
} from "@vaultlint/vault-ops";

export interface GroupedLintRule {
  ruleId: LintRuleId;
  title: string;
  description: string;
  severity: ActiveLintSeverity;
  fixable: LintFixMode;
  findings: LintFinding[];
}

const SEVERITY_RANK: Record<ActiveLintSeverity, number> = { error: 0, warning: 1, hint: 2 };

export function groupLintFindings(findings: LintFinding[]): GroupedLintRule[] {
  const groups = new Map<LintRuleId, GroupedLintRule>();
  for (const finding of findings) {
    const existing = groups.get(finding.ruleId);
    if (existing) {
      existing.findings.push(finding);
      if (SEVERITY_RANK[finding.severity] < SEVERITY_RANK[existing.severity]) {
        existing.severity = finding.severity;
      }
      if (finding.fixable === "safe") existing.fixable = "safe";
      else if (finding.fixable === "unsafe" && !existing.fixable) existing.fixable = "unsafe";
    } else {
      const meta = LINT_RULE_MAP.get(finding.ruleId);
      groups.set(finding.ruleId, {
        ruleId: finding.ruleId,
        title: meta?.title ?? finding.ruleId,
        description: meta?.description ?? "",
        severity: finding.severity,
        fixable: finding.fixable,
        findings: [finding],
      });
    }
  }
  return [...groups.values()].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      b.findings.length - a.findings.length,
  );
}

export function lintStatus(result: LintResult | null): {
  tone: "success" | "warning" | "danger";
  icon: string;
  title: string;
  detail: string;
} {
  const counts = result?.counts;
  if (!counts || counts.total === 0) {
    return {
      tone: "success",
      icon: "matCheckCircleRound",
      title: "All checks passed",
      detail: "No findings under the current ruleset.",
    };
  }
  const fixable = counts.fixableSafe + counts.fixableUnsafe;
  const detail = `${counts.total} ${counts.total === 1 ? "finding" : "findings"}${
    fixable > 0 ? `, ${fixable} can be fixed automatically` : ""
  }.`;
  if (counts.error > 0) {
    return { tone: "danger", icon: "matErrorRound", title: "Needs attention", detail };
  }
  if (counts.warning > 0) {
    return { tone: "warning", icon: "matWarningRound", title: "Worth a review", detail };
  }
  return { tone: "success", icon: "matCheckCircleRound", title: "Looking good", detail };
}

import type { AuditLogEntry, ReusedPasswordGroup, WeakItemInfo } from "./vault.models";

export interface MarkdownAuditReport {
  generatedAt: string;
  totalItems: number;
  passwordHealthScore: number;
  duplicateGroups: number;
  weakItems: WeakItemInfo[];
  reusedGroups: ReusedPasswordGroup[];
  invalidUriCount: number;
  fidoCount: number;
  auditLog: AuditLogEntry[];
}

/** Render the report without including password values. */
export function renderMarkdownAuditReport(report: MarkdownAuditReport): string {
  const lines = [
    "# vaultlint Audit Report",
    "",
    `- **Generated:** ${report.generatedAt}`,
    `- **Total Items:** ${report.totalItems}`,
    `- **Password Health Score:** ${report.passwordHealthScore}%`,
    `- **Duplicate Groups:** ${report.duplicateGroups}`,
    `- **Weak Passwords:** ${report.weakItems.length}`,
    `- **Reused Password Groups:** ${report.reusedGroups.length}`,
    `- **Invalid / Malformed URIs:** ${report.invalidUriCount}`,
    `- **FIDO2 Keys:** ${report.fidoCount}`,
    "",
  ];

  if (report.weakItems.length > 0) {
    lines.push("## Weak Passwords (masked)", "");
    for (const weak of report.weakItems.slice(0, 50)) {
      lines.push(
        `- **${weak.item.name || "Unnamed"}** (${weak.item.login?.username || "no username"}) — ${weak.reasons.join(", ")}`,
      );
    }
    lines.push("");
  }

  if (report.reusedGroups.length > 0) {
    lines.push("## Reused Passwords", "");
    report.reusedGroups.forEach((group, index) => {
      const names = group.items.map((entry) => entry.item.name || "Unnamed").join(", ");
      lines.push(`- **Group ${index + 1}** (${group.items.length} items): ${names}`);
    });
    lines.push("");
  }

  if (report.auditLog.length > 0) {
    lines.push("## Session Activity Log", "");
    for (const entry of report.auditLog) {
      lines.push(`- \`${entry.timestamp}\` — ${entry.action}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

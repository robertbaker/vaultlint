import { renderMarkdownAuditReport, type MarkdownAuditReport } from "./audit-report";

describe("Markdown audit reports", () => {
  const report: MarkdownAuditReport = {
    generatedAt: "2026-12-30T00:00:00.000Z",
    totalItems: 2,
    passwordHealthScore: 50,
    duplicateGroups: 0,
    weakItems: [],
    reusedGroups: [],
    invalidUriCount: 0,
    fidoCount: 0,
    auditLog: [],
  };

  it("omits empty sections", () => {
    const markdown = renderMarkdownAuditReport(report);
    expect(markdown).toContain("**Total Items:** 2");
    expect(markdown).not.toContain("## ");
  });

  it("includes findings without exposing password values and limits weak entries", () => {
    const item = { name: "Example", login: { username: "user", password: "secret-value" } };
    const markdown = renderMarkdownAuditReport({
      ...report,
      weakItems: Array.from({ length: 51 }, (_, index) => ({ item, index, reasons: ["short"] })),
      reusedGroups: [
        {
          items: [
            { item, index: 0 },
            { item, index: 1 },
          ],
        },
      ],
      auditLog: [{ id: 1, timestamp: "now", action: "Opened vault" }],
    });
    expect(markdown).toContain("**Weak Passwords:** 51");
    expect(markdown.match(/\*\*Example\*\* \(user\)/g)).toHaveLength(50);
    expect(markdown).toContain("## Reused Passwords");
    expect(markdown).toContain("Opened vault");
    expect(markdown).not.toContain("secret-value");
  });
});

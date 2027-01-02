import { afterEach, beforeEach, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { getLintExitCode, runVaultEnhancement } from "../src/vaultManager";

let dir: string;
let input: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "vaultlint-sarif-"));
  input = path.join(dir, "vault.json");
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

test("dry-run SARIF uses the item order after the previewed fixes", async () => {
  await Bun.write(
    input,
    JSON.stringify({
      encrypted: false,
      items: [
        { type: 2, name: "Repeated note" },
        { type: 2, name: "Repeated note" },
        { type: 1, name: "Login without an ID", login: {} },
      ],
    }),
  );

  const options = { input, fix: true, fixUnsafe: true, quiet: true };
  const baseline = path.join(dir, "baseline.sarif");
  const saved = await runVaultEnhancement({ ...options, sarif: baseline });
  const preview = await runVaultEnhancement({
    ...options,
    dryRun: true,
    sarif: path.join(dir, "preview.sarif"),
    sarifBaseline: baseline,
    failOnNew: true,
  });

  expect(saved.sarifNewWarningCount).toBe(1);
  expect(preview.sarifNewFindingCount).toBe(0);
  expect(getLintExitCode({ failOnNew: true }, preview)).toBe(0);
});

test("a saved JSON summary includes the computed SARIF counts", async () => {
  await Bun.write(
    input,
    JSON.stringify({
      encrypted: false,
      items: [{ type: 1, name: "Login without a password", login: {} }],
    }),
  );
  const exportReport = path.join(dir, "summary.json");
  const report = await runVaultEnhancement({
    input,
    exportReport,
    sarif: path.join(dir, "results.sarif"),
    quiet: true,
  });

  expect(report.sarifNewWarningCount).toBe(1);
  expect(await Bun.file(exportReport).json()).toMatchObject({
    sarifNewFindingCount: report.sarifNewFindingCount,
    sarifNewErrorCount: report.sarifNewErrorCount,
    sarifNewWarningCount: report.sarifNewWarningCount,
  });
});

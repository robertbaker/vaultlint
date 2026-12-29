import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { nodeCommandRunner } from "../src/vendorCli/runner";

function makeSlowShim(dir: string): { env: { PATH: string }; pidFile: string } {
  const pidFile = path.join(dir, "child.pid");
  const script = path.join(dir, "slow.ts");
  fs.writeFileSync(
    script,
    `await Bun.write(${JSON.stringify(pidFile)}, String(process.pid)); await Bun.sleep(60000);`,
  );
  fs.writeFileSync(
    path.join(dir, "slowvendor.cmd"),
    `@echo off\r\n"${process.execPath}" "${script}"\r\n`,
  );
  return { env: { PATH: `${dir};${process.env["PATH"] ?? ""}` }, pidFile };
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ESRCH") return false;
    throw error;
  }
}

async function expectChildStopped(pidFile: string): Promise<void> {
  const pid = Number(fs.readFileSync(pidFile, "utf8"));
  expect(pid).toBeGreaterThan(0);
  try {
    const deadline = Date.now() + 3000;
    while (isRunning(pid) && Date.now() < deadline) await Bun.sleep(50);
    expect(isRunning(pid)).toBe(false);
  } finally {
    if (isRunning(pid)) process.kill(pid);
  }
}

test.skipIf(process.platform !== "win32")(
  "timeout kills the whole process tree of a .cmd shim, not just cmd.exe",
  async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vl-tree-"));
    try {
      const { env, pidFile } = makeSlowShim(dir);
      await expect(
        nodeCommandRunner.run("slowvendor", [], { timeoutMs: 2500, env }),
      ).rejects.toThrow(/timed out/);
      await expectChildStopped(pidFile);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
  20_000,
);

test.skipIf(process.platform !== "win32")(
  "exiting the process while a vendor CLI is running kills its process tree",
  async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vl-exit-"));
    try {
      const { env, pidFile } = makeSlowShim(dir);
      const runnerPath = path.resolve(import.meta.dir, "../src/vendorCli/runner");
      fs.writeFileSync(
        path.join(dir, "host.ts"),
        `import { nodeCommandRunner } from ${JSON.stringify(runnerPath)};
void nodeCommandRunner.run("slowvendor", [], { env: ${JSON.stringify(env)} }).catch(() => {});
const ready = Bun.file(${JSON.stringify(pidFile)});
const deadline = Date.now() + 5000;
while (Date.now() < deadline) {
  if ((await ready.text().catch(() => "")).length) process.exit(0);
  await Bun.sleep(25);
}
process.exit(1);`,
      );
      const host = spawnSync(process.execPath, [path.join(dir, "host.ts")], {
        timeout: 15_000,
      });
      expect(host.status).toBe(0);
      await expectChildStopped(pidFile);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
  30_000,
);
